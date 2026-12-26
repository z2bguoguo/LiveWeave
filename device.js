import { WebSocketServer } from "ws";
import { randomUUID } from "node:crypto";
import { COYOTE_WAVEFORMS } from "dglab-kit";
export const waves = Object.fromEntries(
  Object.entries(COYOTE_WAVEFORMS).map(([key, v]) => [key, v.label.cn]),
);
export function device(server, emit, log) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 65536 });
  let token = randomUUID(),
    selected,
    until = 0,
    cap = 0;
  const peers = new Map(),
    levels = [0, 0],
    timers = [null, null],
    pulseTimers = [null, null],
    last = [0, 0];
  function send(p, m) {
    if (p?.ws.readyState === 1) p.ws.send(JSON.stringify(m));
  }
  function rpc(p, m, data) {
    send(p, {
      type: "message",
      data: { t: "req", reqId: randomUUID(), m, data },
    });
  }
  function v3(p, message, type = "msg") {
    send(p, { type, clientId: p.token, targetId: p.id, message });
  }
  function clear(c, zero = true) {
    if (zero) clearTimeout(timers[c]);
    clearInterval(pulseTimers[c]);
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
    until = 0;
    clear(0);
    clear(1);
    selected = null;
    cap = 0;
  }
  function status() {
    const slots = [];
    for (const p of peers.values())
      for (const [s, d] of p.slots)
        slots.push({
          id: p.id + "/" + s,
          name: "V" + p.v + " · " + (d.name || s) + " · " + p.id.slice(0, 5),
          props: d.props,
        });
    return { slots, until, cap, levels: [...levels], target: selected?.id };
  }
  function arm(id, max) {
    stop();
    if (!Number.isInteger(max) || max < 1 || max > 100)
      throw Error("上限须为 1–100 的整数");
    const p = peers.get(id.split("/")[0]),
      s = id.slice(id.indexOf("/") + 1);
    if (!p?.slots.has(s)) throw Error("请先配对并选择设备");
    selected = { p, s, id };
    cap = max;
    until = Date.now() + 300000;
    clear(0);
    clear(1);
  }
  function command({ channel, action, value, ms, wave }) {
    if (!selected || Date.now() >= until) throw Error("设备未授权或授权已过期");
    const { p, s } = selected,
      c = channel === "B" ? 1 : 0;
    if (!["A", "B"].includes(channel)) throw Error("无效通道");
    if (action === "清除" || action === "归零")
      return clear(c, action === "归零");
    if (
      !Number.isFinite(value) ||
      !Number.isFinite(ms) ||
      ms < 100 ||
      ms > 10000
    )
      throw Error("数值无效，持续时间限 100–10000 ms");
    const pulse = action === "波形";
    if (!pulse && Date.now() - last[c] < 500) throw Error("强度指令过快");
    const d = Math.floor(ms),
      frames = COYOTE_WAVEFORMS[wave]?.raw;
    if (pulse) {
      if (!frames?.length) throw Error("未知波形");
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
          if (selected?.p !== p || Date.now() >= until)
            return clearInterval(pulseTimers[c]);
          v3(p, "pulse-" + channel + ":" + JSON.stringify(v.splice(0, 10)));
          if (!v.length) clearInterval(pulseTimers[c]);
        };
        pulseTimers[c] = setInterval(next, 1000);
        next();
      }
      return;
    }
    if (!["设置", "增加", "减少", "临时"].includes(action))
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
    last[c] = Date.now();
    clearTimeout(timers[c]);
    if (p.ble) {
      levels[c] = target;
    } else if (p.v === 4) {
      // Start from zero and use a bounded temporary task, including for relative adjustments.
      clear(c);
      if (target) rpc(p, "device.op", { s, c, t: 4, v: target, d, im: true });
    } else v3(p, "strength-" + (c + 1) + "+2+" + target);
    levels[c] = target;
    timers[c] = setTimeout(() => clear(c), d);
  }
  function tick(p, force = false) {
    const at = Date.now();
    if (!force && p.sent) {
      if (at - p.sent > 500) p.ws.terminate();
      return;
    }
    p.sent = at;
    const frames = p.pulses.map((q) =>
      Array.from(
        Buffer.from(
          q?.v[Math.floor((at - q.start) / 100)] || "0A0A0A0A00000000",
          "hex",
        ),
      ),
    );
    send(p, { levels, frames, at });
  }
  setInterval(() => {
    if (selected?.p.ble) tick(selected.p);
  }, 100).unref();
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
      if (m.type === "break") return p.ws.close();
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
    const x = m.data;
    if (m.type !== "message" || !x) return;
    if (x.error) {
      log("设备响应 " + String(x.error).slice(0, 80));
      if (selected?.p === p) stop();
      return;
    }
    if (x.ev === "custom.action")
      return emit({ type: "feedback", value: x.action, raw: x });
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
      });
    }
    if (selected?.p === p && !p.slots.has(selected.s)) stop();
    if (x.ev || x.result?.devices)
      emit({
        type: x.ev === "slots.patch" ? "strength" : "device",
        raw: x,
        cmd: x.ev,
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
    )
      return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => {
      const p = {
        ble,
        pulses: [null, null],
        id: randomUUID(),
        slots: new Map(),
        ws,
        v,
        token,
        alive: true,
      };
      peers.set(p.id, p);
      ws.on("error", () => ws.terminate());
      ws.on("pong", () => (p.alive = true));
      ws.on("close", () => {
        if (selected?.p === p) stop();
        peers.delete(p.id);
        emit({ type: "device", text: "连接关闭" });
      });
      ws.on("message", (buf) => {
        try {
          receive(p, JSON.parse(buf));
        } catch {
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
      } else
        send(p, {
          type: "bind",
          clientId: p.id,
          targetId: "",
          message: "targetId",
        });
    });
  });
  setInterval(() => {
    if (until && Date.now() >= until) stop();
  }, 250).unref();
  setInterval(() => {
    for (const p of peers.values()) {
      if (!p.alive) {
        p.ws.terminate();
        continue;
      }
      p.alive = false;
      p.ws.ping();
      if (!p.ble && p.v === 3) v3(p, "200", "heartbeat");
    }
  }, 15000).unref();
  return {
    status,
    command,
    arm,
    stop,
    rotate() {
      stop();
      for (const p of peers.values()) p.ws.close();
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
