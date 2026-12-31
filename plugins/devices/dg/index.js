import QRCode from "qrcode";
import { WebSocketServer } from "ws";
import { randomUUID } from "node:crypto";
import { COYOTE_WAVEFORMS } from "dglab-kit";
export const waves = Object.fromEntries(
  Object.entries(COYOTE_WAVEFORMS).map(([key, v]) => [
    key,
    { label: v.label.cn, frames: v.raw.length },
  ]),
);
export function device(
  server,
  emit,
  log,
  journal,
  { heartbeatMs = 2000, timeoutMs = 30000 } = {},
) {
  function report(p, level, event, fields = {}) {
    journal?.[level]("dg." + event, {
      peer: p.id.slice(0, 8),
      protocol: p.ble ? "BLE" + p.v : "V" + p.v,
      ...fields,
    });
  }
  function frame(p, dir, m, bytes) {
    const x = m?.data,
      op = x?.m || x?.ev;
    let rpcMs;
    if (x?.t === "req" && dir === "send") {
      if (p.requests.size >= 128)
        p.requests.delete(p.requests.keys().next().value);
      p.requests.set(x.reqId, { at: performance.now(), op });
    }
    const match = x?.t === "resp" && p.requests.get(x.reqId);
    if (match) {
      rpcMs = +(performance.now() - match.at).toFixed(2);
      if (match.op === "ping" && !x.error) {
        p.replies++;
        p.latency = rpcMs;
      }
      p.requests.delete(x.reqId);
    }
    report(p, "trace", "ws." + dir, {
      bytes,
      type: m?.type ?? (p.ble ? "ble" : "unknown"),
      operation: op || match?.op,
      reqId: x?.reqId,
      rpcMs,
      error: x?.error,
      reason: x?.result?.reason,
      taskType: x?.result?.type,
      kind: x?.t,
      action: x?.action,
      devices: (x?.result?.devices || x?.devices || x?.slots)?.map?.((d) => ({
        type: d.type,
        hasDevice: d.slotState?.hasDevice,
        state: d.props?.connectState,
        power: d.props?.power,
        a: d.props?.intensityA,
        b: d.props?.intensityB,
      })),
      command:
        x?.m === "device.op"
          ? {
              t: x.data?.t,
              c: x.data?.c,
              d: x.data?.d,
              v: Array.isArray(x.data?.v) ? x.data.v.length : x.data?.v,
            }
          : undefined,
      v3:
        p.v === 3 && !p.ble
          ? String(m.message).split(":")[0].slice(0, 60)
          : undefined,
      levels: m?.levels,
      ack: m?.ack,
    });
    return match?.op;
  }
  function terminate(p, cause) {
    p.cause = cause;
    report(p, "fail", "terminate", { cause });
    p.ws.terminate();
  }

  const wss = new WebSocketServer({ noServer: true, maxPayload: 65536 });
  let token = randomUUID(),
    selected,
    cap = 0;
  const peers = new Map(),
    levels = [0, 0],
    timers = [null, null],
    holds = [null, null],
    pulseTimers = [null, null],
    pending = [null, null],
    retries = [null, null],
    last = [-Infinity, -Infinity];
  function send(p, m) {
    if (p?.ws.readyState !== 1) return;
    const payload = JSON.stringify(m);
    p.tx++;
    frame(p, "send", m, Buffer.byteLength(payload));
    p.ws.send(payload, (err) => {
      if (err)
        report(p, "fail", "write.error", {
          code: err.code,
          message: err.message,
        });
    });
  }
  function rpc(p, m, data) {
    const reqId = randomUUID();
    send(p, {
      type: "message",
      data: { t: "req", reqId, m, data },
    });
    return reqId;
  }
  function v3(p, message, type = "msg") {
    send(p, { type, clientId: p.token, targetId: p.id, message });
  }
  function cancelChannel(c) {
    retries[c] = null;
    const queued = pending[c];
    pending[c] = null;
    if (queued) queued.reject(Error("DG-LAB 操作已取消"));
    if (holds[c]) clearInterval(holds[c].timer);
    holds[c] = null;
    clearInterval(pulseTimers[c]);
    clearTimeout(timers[c]);
  }
  // Read the base level after clearing temporary tasks. Adjust once, never
  // repeat a relative adjustment during waveform renewal.
  async function prepareCombined(c, target, start, op, retrying) {
    const owner = selected,
      { p, s } = owner;
    const item = {};
    pending[c] = item;
    const channel = op.channel;
    const timeoutError = Error("DG-LAB 手机确认超时");
    const waitFor = (delay, method, data) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => (method ? reject(timeoutError) : resolve()),
          delay,
        );
        item.reject = (error) => {
          clearTimeout(timer);
          reject(error);
        };
        item.resolve = (result) => {
          clearTimeout(timer);
          resolve(result);
        };
        item.reqId = method ? rpc(p, method, data) : null;
      });
    const request = (method, data) => waitFor(2000, method, data);
    const checkLevel = (snapshot) => {
      const slot = snapshot?.devices?.find((x) => x.slotId === s);
      const level = slot?.props?.[c ? "intensityB" : "intensityA"];
      const state = slot?.slotState?.[c ? "channelB" : "channelA"];
      if (
        !Number.isInteger(level) ||
        level < 0 ||
        level > cap ||
        slot.slotState?.hasDevice === false ||
        state?.isMuted ||
        state?.comfortLimit?.overheat ||
        (slot.props.connectState && slot.props.connectState !== "connected") ||
        target > state?.intensityMax
      )
        throw Error("DG-LAB 无法确认通道状态、静音或超过限制，已取消输出");
      return level;
    };
    let canRetry = false;
    const valid = () =>
      pending[c] === item && selected === owner && p.ws.readyState === 1;
    try {
      await request("device.op.clear", { s, c });
      if (!valid()) throw Error("DG-LAB 操作已取消");
      const snapshot = await request("devices.get");
      if (!valid()) throw Error("DG-LAB 操作已取消");
      const level = checkLevel(snapshot);
      if (retrying && level !== 0) throw Error("DG-LAB 重发前通道未归零");
      const delta = target - level;
      if (delta) {
        const ack = await request("device.op", {
          s,
          c,
          t: 3,
          v: delta,
          im: true,
        });
        if (!valid()) throw Error("DG-LAB 操作已取消");
        if (
          ack?.type !== 3 ||
          ack?.reason !== "completed" ||
          ack?.slotId !== s ||
          ack?.channel !== c
        )
          throw Error("DG-LAB 强度调整未完成，已取消波形");
      }
      if (delta) {
        // A completed adjustment can precede publication of the new level.
        // Only resend reads. An ACK is never permission to replay a delta.
        const started = performance.now();
        const delays = [300, 400, 500, 800];
        let confirmed = false;
        for (const [i, delay] of delays.entries()) {
          await waitFor(delay);
          if (!valid()) throw Error("DG-LAB 操作已取消");
          let actual;
          try {
            const latest = await waitFor(800, "devices.get");
            if (!valid()) throw Error("DG-LAB 操作已取消");
            actual = checkLevel(latest);
          } catch (e) {
            if (e !== timeoutError) throw e;
          }
          report(p, "info", "channel.readback", {
            channel,
            attempt: i + 1,
            elapsed: Math.round(performance.now() - started),
            target,
            actual: actual ?? null,
          });
          if (actual === target) {
            confirmed = true;
            break;
          }
          if (actual !== undefined && actual > Math.max(level, target))
            throw Error("DG-LAB 通道强度超出预期");
        }
        if (!confirmed) {
          canRetry = true;
          throw Error("DG-LAB 复查后仍未确认目标强度");
        }
      }
      report(p, "info", "channel.confirmed", {
        channel: c ? "B" : "A",
        level,
        delta,
        target,
      });
      start();
      pending[c] = null;
    } catch (e) {
      if (!valid()) throw e;
      item.restoring = true;
      // Clear and reset must be serialized. A late clear can cancel a reset.
      try {
        await request("device.op.clear", { s, c });
        if (!valid()) throw e;
        let reset = false;
        for (let attempt = 1; attempt <= 2; attempt++) {
          const result = await request("device.op", {
            s,
            c,
            t: 7,
            v: 0,
            im: true,
          });
          if (!valid()) throw e;
          report(p, "info", "channel.reset", {
            channel,
            attempt,
            reason: result?.reason,
          });
          if (
            result?.type === 7 &&
            result.reason === "completed" &&
            result.slotId === s &&
            result.channel === c
          ) {
            await waitFor(500);
            if (!valid()) throw e;
            const zero = await request("devices.get");
            if (!valid()) throw e;
            if (checkLevel(zero) === 0) {
              reset = true;
              break;
            }
          }
        }
        if (!reset) throw Error("未确认归零");
      } catch (resetError) {
        if (pending[c] === item) {
          stop();
          log("DG-LAB 未确认归零，已锁定，请在设备端确认停止");
          throw Error("DG-LAB 未确认归零，已锁定，请在设备端确认停止");
        }
        throw resetError;
      }
      pending[c] = null;
      if (canRetry && !retrying) {
        retries[c] = {
          id: randomUUID(),
          op,
          owner,
          expires: performance.now() + 30000,
        };
        throw Error(e.message + "，已确认归零，30 秒内可在外设页手动重发一次");
      }
      throw Error(e.message + "，已确认归零");
    }
  }
  function resend(id) {
    const c = retries.findIndex((x) => x && x.id === id);
    const entry = retries[c];
    if (
      !entry ||
      entry.owner !== selected ||
      performance.now() >= entry.expires
    )
      throw Error("重发已失效，请重新触发蓝图");
    retries[c] = null;
    report(selected.p, "info", "channel.resend", { channel: entry.op.channel });
    return command(entry.op, true);
  }
  function clear(c, zero = true) {
    retries[c] = null;
    if (selected)
      report(selected.p, "info", "channel.clear", {
        channel: c ? "B" : "A",
        zero,
      });
    if (holds[c] || pending[c]) zero = true;
    if (zero) cancelChannel(c);
    else clearInterval(pulseTimers[c]);
    if (!selected) return;
    const { p, s } = selected;
    if (p.ble) {
      p.pulses[c] = null;
      if (zero) levels[c] = 0;
      tick(p, true);
    } else if (p.v === 4) {
      rpc(p, "device.op.clear", { s, c });
      if (zero) rpc(p, "device.op", { s, c, t: 7, v: 0, im: true });
    } else {
      v3(p, "clear-" + (c + 1));
      if (zero) v3(p, "strength-" + (c + 1) + "+2+0");
    }
    if (zero) levels[c] = 0;
  }
  function stop() {
    if (selected) report(selected.p, "info", "locked");
    clear(0);
    clear(1);
    selected = null;
    cap = 0;
  }
  let lastClose = null;
  function status() {
    const slots = [];
    for (const p of peers.values())
      for (const [s, d] of p.slots)
        slots.push({
          id: p.id + "/" + s,
          name: "V" + p.v + " · " + (d.name || s) + " · " + p.id.slice(0, 5),
          ble: !!p.ble,
          props: d.props,
          hasDevice: d.slotState?.hasDevice,
        });
    return {
      slots,
      until: selected ? null : 0, // Legacy variable: connected sessions have no deadline.
      armed: !!selected,
      bleSession: !!selected?.p.ble,
      cap,
      levels: [...levels],
      holding: holds.map(Boolean),
      resend: retries
        .filter(
          (x) => x && x.owner === selected && performance.now() < x.expires,
        )
        .map(({ id, op }) => ({ id, ...op })),
      target: selected?.id,
      lastClose,
      links: Array.from(peers.values(), (p) => ({
        protocol: p.ble ? "BLE" : "V" + p.v,
        ref: p.id.slice(0, 8),
        opened: p.opened,
        rx: p.rx,
        tx: p.tx,
        appPings: p.appPings,
        probes: p.probes,
        replies: p.replies,
        pongs: p.pongs,
        latency: p.latency,
      })),
    };
  }
  function arm(id, max) {
    stop();
    if (!Number.isInteger(max) || max < 1 || max > 100)
      throw Error("上限须为 1–100 的整数");
    const p = peers.get(id.split("/")[0]),
      s = id.slice(id.indexOf("/") + 1);
    if (
      !p?.slots.has(s) ||
      p.ws.readyState !== 1 ||
      p.slots.get(s).slotState?.hasDevice === false
    )
      throw Error("请先配对并选择设备");
    selected = { p, s, id };
    cap = max;
    report(p, "info", "armed", {
      cap,
      session: true,
    });
    clear(0);
    clear(1);
  }
  function command({ channel, action, value, ms, wave }, retrying = false) {
    journal?.info("dg.command", {
      channel,
      action,
      value,
      ms,
      wave,
      armed: !!selected,
    });
    if (!selected)
      throw Error(
        status().slots.length
          ? "DG-LAB 已连接但未授权，请到「外设 → DG-LAB」选择设备并授权"
          : "DG-LAB 暂无可选设备，请到「外设 → DG-LAB」连接并授权",
      );
    const { p, s } = selected,
      c = channel === "B" ? 1 : 0;
    if (!["A", "B"].includes(channel)) throw Error("无效通道");
    if (action === "清除" || action === "归零")
      return clear(c, action === "归零");
    if (
      !Number.isFinite(value) ||
      !Number.isFinite(ms) ||
      (ms !== -1 && (ms < 100 || ms > 10000))
    )
      throw Error("数值无效，持续时间须为 -1 或 100–10000 毫秒");
    if (pending[c]?.restoring)
      throw Error("DG-LAB 正在确认归零，本次操作未发送");
    const pulse = action === "波形";
    const combined = action === "强度与波形";
    const remaining = Math.ceil(500 - (performance.now() - last[c]));
    if (!pulse && remaining > 0)
      throw Error(
        "DG-LAB " +
          channel +
          " 通道强度指令间隔至少 500 毫秒，本次未发送，还需等待 " +
          remaining +
          " 毫秒",
      );
    const d = Math.floor(ms),
      frames = COYOTE_WAVEFORMS[wave]?.raw;
    if ((pulse || combined) && !frames?.length) throw Error("未知波形");
    function sendWave() {
      const v = Array.from(
        { length: Math.ceil(d / 100) },
        (_, i) => frames[i % frames.length],
      );
      if (p.ble) {
        p.pulses[c] = { v, start: Date.now() };
        return;
      }
      if (p.v === 4) rpc(p, "device.op", { s, c, t: 0, v, d, im: true });
      else {
        v3(p, "clear-" + (c + 1));
        clearInterval(pulseTimers[c]);
        const next = () => {
          if (selected?.p !== p) return clearInterval(pulseTimers[c]);
          v3(p, "pulse-" + channel + ":" + JSON.stringify(v.splice(0, 10)));
          if (!v.length) clearInterval(pulseTimers[c]);
        };
        pulseTimers[c] = setInterval(next, 1000);
        next();
      }
    }
    if (
      !pulse &&
      !combined &&
      !["设置", "增加", "减少", "临时"].includes(action)
    )
      throw Error("未知操作");
    const n = Math.max(0, Math.floor(value)),
      target = Math.min(
        cap,
        Math.max(
          0,
          action === "增加"
            ? levels[c] + n
            : action === "减少"
              ? levels[c] - n
              : n,
        ),
      );
    // Compute relative changes before retiring the previous owner. No
    // renewal may survive a later command on the same channel.
    retries[c] = null;
    if (!pulse) last[c] = performance.now();
    const baseWave = combined && !p.ble && p.v === 4;
    if (baseWave) {
      cancelChannel(c);
      if (!target) return clear(c);
      levels[c] = 0;
      return prepareCombined(
        c,
        target,
        begin,
        { channel, action, value: target, ms: d, wave },
        retrying,
      );
    }
    if (holds[c] || pending[c] || d === -1) clear(c);
    begin();
    function begin() {
      if (d === -1) {
        if (!pulse && !target) return;
        const owner = selected;
        const task = { at: performance.now(), offset: 0 };
        holds[c] = task;
        const waveform = pulse || combined;
        const intensity = pulse ? 0 : target;
        levels[c] = intensity;
        report(p, "info", "channel.hold", {
          channel,
          target: intensity,
          waveform,
        });
        // Never send an infinite remote task. Use overlapping short leases
        // and rotate the frame offset so long waveforms do not restart.
        const renew = () => {
          if (holds[c] !== task || selected !== owner) return;
          const now = performance.now();
          if (
            p.ws.readyState !== 1 ||
            now - task.at >= 2000 ||
            !p.slots.has(s) ||
            p.slots.get(s).slotState?.hasDevice === false ||
            Date.now() - p.lastRx >= timeoutMs
          )
            return stop();
          task.at = now;
          if (p.ble) return;
          if (p.v === 4 && intensity && !baseWave)
            rpc(p, "device.op", {
              s,
              c,
              t: 4,
              v: intensity,
              d: 2000,
              im: true,
            });
          if (!waveform) return;
          const v = Array.from(
            { length: p.v === 4 ? 20 : 10 },
            (_, i) => frames[(task.offset + i) % frames.length],
          );
          task.offset = (task.offset + 10) % frames.length;
          if (p.v === 4)
            rpc(p, "device.op", { s, c, t: 0, v, d: 2000, im: true });
          else v3(p, "pulse-" + channel + ":" + JSON.stringify(v));
        };
        if (p.ble && waveform)
          p.pulses[c] = { v: frames, start: Date.now(), loop: true };
        if (!p.ble && p.v === 3 && intensity)
          v3(p, "strength-" + (c + 1) + "+2+" + intensity);
        task.timer = setInterval(renew, 1000).unref();
        renew();
        return;
      }
      if (pulse) return sendWave();
      clearTimeout(timers[c]);
      if (p.ble || baseWave) {
        levels[c] = target;
      } else if (p.v === 4) {
        // Start from zero and use a bounded temporary task, including for relative adjustments.
        clear(c);
        if (target) rpc(p, "device.op", { s, c, t: 4, v: target, d, im: true });
      } else v3(p, "strength-" + (c + 1) + "+2+" + target);
      levels[c] = target;
      report(p, "info", "channel.target", { channel, target, ms: d });
      timers[c] = setTimeout(() => clear(c), d);
      if (combined && target > 0) sendWave();
    }
  }
  function tick(p, force = false) {
    const at = Date.now();
    if (!force && p.sent) {
      if (at - p.sent > 500) terminate(p, "ble_ack_timeout");
      return;
    }
    p.sent = at;
    const frames = p.pulses.map((q) =>
      Array.from(
        Buffer.from(
          q?.v[
            Math.floor((at - q.start) / 100) % (q.loop ? q.v.length : Infinity)
          ] || "0A0A0A0A00000000",
          "hex",
        ),
      ),
    );
    send(p, { levels, frames, at });
  }
  const bleClock = setInterval(() => {
    if (selected?.p.ble) tick(selected.p);
  }, 100).unref();
  function slotValues(slot) {
    const { props = {}, slotState = {} } = slot || {};
    return {
      a: props.intensityA,
      b: props.intensityB,
      power: props.power,
      maxA: slotState.channelA?.intensityMax,
      maxB: slotState.channelB?.intensityMax,
    };
  }
  function receive(p, m) {
    if (p.ble) {
      if (m.ack) {
        if (m.ack === p.sent) p.sent = 0;
        return;
      }
      if (![m.a, m.b].every(Number.isFinite)) return;
      p.slots.get("BLE").props = m;
      if (selected?.p === p && Math.max(m.a, m.b) > cap) stop();
      emit({ type: "strength", ...m, value: m.a });
      return;
    }
    if (p.v === 3) {
      if (m.type === "bind" && m.clientId === p.token && m.targetId === p.id) {
        p.slots.set("AB", { name: "双通道" });
        v3(p, "200", "bind");
        emit({ type: "device", text: "已绑定" });
        return;
      }
      if (!p.slots.size) return;
      if (m.type === "break") {
        p.cause = "app_break";
        return p.ws.close(1000);
      }
      const match = /^strength-(\d+)\+(\d+)\+(\d+)\+(\d+)$/.exec(m.message);
      if (match) {
        const [, a, b, maxA, maxB] = match.map(Number);
        p.slots.get("AB").props = { a, b, maxA, maxB };
        emit({ type: "strength", value: a, a, b, maxA, maxB, raw: m });
      }
      if (/^feedback-\d+$/.test(m.message))
        emit({ type: "feedback", value: +m.message.slice(9), raw: m });
      return;
    }
    if (m.type === "ping") {
      p.appPings++;
      send(p, { type: "pong", ts: Date.now() });
      return;
    }
    if (m.type === "pong" || m.type === "heartbeat") return;
    const x = m.data;
    if (m.type !== "message" || !x) return;
    if (x.t === "req" && x.m === "ping") {
      send(p, {
        type: "message",
        data: { t: "resp", reqId: x.reqId, result: Date.now() },
      });
      return;
    }
    if (x.error) {
      report(p, "fail", "rpc.error", { request: x.reqId, reason: x.error });
      log("设备响应 " + String(x.error).slice(0, 80));
      if (selected?.p === p) stop();
      return;
    }
    if (x.t === "resp" && p === selected?.p) {
      const task = pending.find(
        (item) => item?.reqId && item.reqId === x.reqId,
      );
      if (task) {
        task.resolve(x.result);
        return;
      }
    }
    if (x.ev === "custom.action")
      return emit({ type: "feedback", value: x.action, raw: x });
    if (selected?.p === p && x.ev === "slots.patch") {
      const props = x.slots?.find((slot) => slot.slotId === selected.s)?.props;
      if (
        (retries[0] && props?.intensityA > 0) ||
        (retries[1] && props?.intensityB > 0)
      ) {
        stop();
        log("DG-LAB 归零后收到非零上报，已锁定，请在设备端确认停止");
      }
    }
    if (x.ev === "devices.snapshot" || x.result?.devices) p.slots.clear();
    for (const s of x.removed || []) p.slots.delete(s);
    for (const d of x.devices ||
      x.result?.devices ||
      x.added ||
      x.slots ||
      []) {
      if (typeof d.slotId !== "string") continue;
      const prev = p.slots.get(d.slotId);
      p.slots.set(d.slotId, {
        ...prev,
        ...d,
        props: { ...prev?.props, ...d.props },
        slotState: { ...prev?.slotState, ...d.slotState },
      });
    }
    if (
      selected?.p === p &&
      (!p.slots.has(selected.s) ||
        p.slots.get(selected.s).slotState?.hasDevice === false)
    )
      stop();
    if (selected?.p === p && x.ev === "slots.patch") {
      const props = p.slots.get(selected.s)?.props;
      if (props?.intensityA > cap || props?.intensityB > cap) {
        stop();
        log("DG-LAB 上报强度超过授权上限，已锁定");
      }
    }
    if (x.ev || x.result?.devices)
      emit({
        type: x.ev === "slots.patch" ? "strength" : "device",
        ...(x.ev === "slots.patch"
          ? slotValues(p.slots.get(x.slots?.[0]?.slotId))
          : {}),
        raw: x,
        cmd: x.ev || "devices.get",
        value: x.slots?.[0]?.props?.intensityA,
      });
  }
  server.on("upgrade", (req, socket, head) => {
    const ble =
      /^\/ble[23]$/.test(req.url) &&
      req.socket.remoteAddress === "127.0.0.1" &&
      ["http://127.0.0.1:", "http://localhost:"].some(
        (h) => req.headers.origin === h + server.address().port,
      );
    const v = ble
      ? Number(req.url.at(-1))
      : req.url === "/" + token
        ? 3
        : req.url === "/v4?tid=" + token
          ? 4
          : 0;
    if (
      !v ||
      peers.size >= 8 ||
      (!ble && req.headers.origin?.startsWith("http"))
    ) {
      journal?.info("dg.upgrade.rejected", {
        protocol: v,
        capacity: peers.size,
      });
      return socket.destroy();
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      const p = {
        ble,
        pulses: [null, null],
        id: randomUUID(),
        slots: new Map(),
        ws,
        v,
        token,
        opened: Date.now(),
        lastRx: Date.now(),
        lastPong: 0,
        rx: 0,
        tx: 0,
        appPings: 0,
        probes: 0,
        replies: 0,
        pongs: 0,
        requests: new Map(),
      };
      peers.set(p.id, p);
      report(p, "info", "open", { connections: peers.size });
      ws.on("error", (err) => {
        report(p, "fail", "ws.error", { message: err.message, code: err.code });
        terminate(p, "transport_error");
      });
      ws.on("ping", () => {
        p.lastRx = Date.now();
        report(p, "trace", "transport.ping");
      });
      ws.on("pong", () => {
        p.lastRx = p.lastPong = Date.now();
        p.pongs++;
        report(p, "trace", "transport.pong");
      });
      ws.on("close", (code, buf) => {
        const ms = Date.now() - p.opened;
        const reason = buf
          .toString()
          .replaceAll(p.token, "[hidden]")
          .slice(0, 110);
        clearInterval(p.keepAlive);
        lastClose = {
          at: Date.now(),
          code,
          reason: p.cause || reason || "对端或网络断开",
          ms,
          rx: p.rx,
          tx: p.tx,
          probes: p.probes,
          replies: p.replies,
          pongs: p.pongs,
        };
        report(p, "info", "close", {
          probes: p.probes,
          replies: p.replies,
          pongs: p.pongs,
          code,
          reason,
          cause: p.cause || "remote_or_network",
          durationMs: ms,
          rx: p.rx,
          tx: p.tx,
          appPings: p.appPings,
          idleMs: Date.now() - p.lastRx,
          lastPongMs: p.lastPong ? Date.now() - p.lastPong : null,
          pending: p.requests.size,
        });
        if (selected?.p === p) stop();
        peers.delete(p.id);
        emit({
          type: "device",
          text:
            "连接关闭 · " +
            code +
            " · " +
            (ms / 1000).toFixed(1) +
            " 秒 · " +
            (p.cause || reason || "对端或网络断开"),
        });
      });
      ws.on("message", (buf) => {
        p.lastRx = Date.now();
        p.rx++;

        try {
          const m = JSON.parse(buf);
          const method = frame(p, "receive", m, buf.length);
          if (method === "ping") {
            if (m.data.error) {
              p.noProbe = true;
              report(p, "info", "probe.unsupported", { error: m.data.error });
            }
            return;
          }
          receive(p, m);
        } catch (err) {
          p.cause = "invalid_frame";
          report(p, "fail", "receive.error", {
            error: err.name,
            bytes: buf.length,
          });
          ws.close(1003);
        }
      });
      if (ble) {
        p.slots.set("BLE", { name: "蓝牙直连" });
        emit({ type: "device", text: "蓝牙已配对" });
        return;
      }
      if (v === 4) {
        send(p, { type: "hello", clientId: p.id });
        send(p, { type: "controller_attached", clientId: token });
        rpc(p, "devices.get");
        // Independent of incoming traffic: app buttons and snapshot updates must not defer probes.
        const keepAlive = () => {
          if (ws.readyState !== 1) return;
          send(p, { type: "heartbeat" });
          if (!p.noProbe) {
            p.probes++;
            rpc(p, "ping");
          }
          report(p, "trace", "transport.ping_sent");
          ws.ping();
        };
        keepAlive();
        p.keepAlive = setInterval(keepAlive, heartbeatMs).unref();
      } else
        send(p, {
          type: "bind",
          clientId: p.id,
          targetId: "",
          message: "targetId",
        });
    });
  });
  const beat = setInterval(() => {
    const now = Date.now();
    for (const p of peers.values()) {
      if (p.ws.readyState !== 1) continue;
      if (now - p.lastRx >= timeoutMs) {
        terminate(p, "peer_timeout");
        continue;
      }
      if (!p.ble && p.v === 4) continue;
      if (now - (p.lastProbe || p.opened) >= 15000) {
        p.lastProbe = now;
        report(p, "trace", "transport.ping_sent");
        p.ws.ping();
        if (!p.ble && p.v === 3) v3(p, "200", "heartbeat");
      }
    }
  }, heartbeatMs).unref();
  server.once("close", () => {
    clearInterval(beat);
    clearInterval(bleClock);
  });
  return {
    status,
    command,
    resend,
    arm,
    stop,
    resetOutputs({ saving = false } = {}) {
      if (!selected) return;
      const { p, s } = selected;
      if (
        !p.ble &&
        (!saving ||
          peers.get(p.id) !== p ||
          p.ws.readyState !== 1 ||
          !p.slots.has(s) ||
          p.slots.get(s).slotState?.hasDevice === false)
      )
        return stop();
      clear(0);
      clear(1);
    },
    rotate() {
      if (!selected?.p.ble) stop();
      for (const p of peers.values()) {
        if (p.ble) continue;
        p.cause = "pairing_rotated";
        p.ws.close(1000, "pairing_rotated");
      }
      token = randomUUID();
    },
    url(ip, v) {
      const base = "ws://" + ip + ":" + server.address().port;
      return v === 4
        ? "https://dungeon-lab.cn/s/?v=1&action=socket&url=" +
            encodeURIComponent(base + "/v4?tid=" + token)
        : "https://www.dungeon-lab.com/app-download.php#DGLAB-SOCKET#" +
            encodeURIComponent(base + "/" + token);
    },
  };
}
export default {
  id: "dg",
  label: "DG-LAB",
  order: 0,
  actions: {
    波形: ["channel", "wave", "ms"],
    强度与波形: ["channel", "value", "wave", "ms"],
    增加: ["channel", "value", "ms"],
    减少: ["channel", "value", "ms"],
    设置: ["channel", "value", "ms"],
    临时: ["channel", "value", "ms"],
    清除: ["channel"],
    归零: ["channel"],
    急停: [],
  },
  defaults: {
    dgVersion: 2,
    action: "波形",
    channel: "A",
    wave: "BUBBLE",
    ms: "1000",
    value: "0",
  },
  create({ server, emit, log, journal, halt, ips }) {
    const dg = device(server, emit, log, journal);
    const stop = () => {
      dg.stop();
      log("DG-LAB 已急停并锁定");
    };
    return {
      ...dg,
      waves,
      routes: {
        "/arm": (b) => {
          halt();
          dg.arm(b.id, b.cap);
          log(
            dg.status().bleSession
              ? "DG-LAB 蓝牙已授权，本次连接内有效"
              : "DG-LAB 扫码设备已授权，本次连接内有效",
          );
        },
        "/halt": stop,
        "/devices/dg/stop": stop,
        "/devices/dg/resend": (b) => dg.resend(b.id),
        "/rotate": () => {
          halt(true);
          dg.rotate();
        },
        "/qr": async (b) => {
          if (!ips.includes(b.ip)) throw Error("无效网卡");
          return {
            qr: await QRCode.toDataURL(dg.url(b.ip, b.v), {
              width: 300,
              margin: 2,
            }),
          };
        },
      },
      execute(op) {
        if (op.action === "急停") return stop();
        return dg.command({ value: 0, ms: 1000, ...op });
      },
    };
  },
};
