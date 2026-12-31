import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { WebSocket } from "ws";
import { normalize, signed } from "../plugins/platforms/bilibili/index.js";
import { strength2, packet3, wave2 } from "../plugins/devices/dg/ble.js";
import { device } from "../plugins/devices/dg/index.js";
import { engine, expr, render, validate, empty } from "../engine.js";
import { initial, validEdge } from "../public/schema.js";
test("chat -> compare -> conditional enqueue, templates and state", async () => {
  validate(initial);
  const s = empty(),
    f = initial.flows[0],
    run = engine(s, () => {});
  for (const text of ["hello", "我要排队"])
    await run(f, f.nodes[0], { user: "小雨", text }, {});
  assert.equal(s.v.total, 1);
  assert.equal(s.lists.queue[0].text, "小雨  ·  我要排队");
  assert.equal(render('{{v.total > 0 ? upper("ok") : 0}}', s), "OK");
  assert.throws(() => expr("process.exit()", s));
  assert.throws(() => expr("1/0", s));
  assert.equal(expr("v.constructor", s), undefined);
  assert.equal(
    validEdge(f.nodes, { ...f.edges[0], targetHandle: "in" }),
    false,
  );
});
test("delay cancellation blocks output", async () => {
  const s = empty(),
    a = new AbortController(),
    f = {
      nodes: [
        { id: "a", type: "delay", data: { ms: "1" } },
        { id: "b", type: "set", data: { name: "n", value: "55" } },
      ],
      edges: [{ source: "a", sourceHandle: "next", target: "b" }],
    };
  await engine(s, () => a.abort())(f, f.nodes[0], {}, a.signal);
  assert.deepEqual(s.v, {});
});
test("two live formats, 64-bit app IDs and signing headers", () => {
  assert.equal(
    normalize({ cmd: "DANMU_MSG:4", info: [null, "abc", [2, "me"]] }).text,
    "abc",
  );
  assert.equal(
    normalize({ cmd: "LIVE_OPEN_PLATFORM_SEND_GIFT", data: { gift_num: 5 } })
      .count,
    5,
  );
  const r = signed(
    { app_id: JSON.rawJSON("1234567890123456789") },
    { id: "test", secret: "example" },
  );
  assert.equal(r.body, '{"app_id":1234567890123456789}');
  assert.equal(r.headers.Authorization.length, 64);
});
test("BLE byte layout and neutral frames", () => {
  assert.deepEqual([...strength2(10, 20)], [200, 32, 3]);
  const q = [10, 10, 10, 10, 0, 0, 0, 0];
  assert.deepEqual([...packet3([0, 0], [q, q])], [176, 15, 0, 0, ...q, ...q]);
  assert.deepEqual([...wave2(q)], [33, 1, 0]);
});
for (const v of [3, 4])
  test("loopback DG V" + v + " pairing, cap, feedback and stop", async (t) => {
    const server = http.createServer(),
      events = [],
      dg = device(
        server,
        (e) => events.push(e),
        () => {},
      );
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const qr = dg.url("127.0.0.1", v);
    const url =
      v === 4
        ? new URL(qr).searchParams.get("url")
        : decodeURIComponent(qr.split("#").at(-1));
    const ws = new WebSocket(url),
      messages = [];
    t.after(() => {
      dg.stop();
      ws.terminate();
      server.close();
    });
    const base = [0, 0];
    let pause = false;
    ws.on("message", (msg) => {
      const m = JSON.parse(msg);
      messages.push(m);
      if (v !== 4 || pause || m.data?.t !== "req") return;
      const { reqId, m: method, data } = m.data;
      let result;
      if (method === "devices.get")
        result = {
          devices: [
            {
              slotId: "demo",
              props: { intensityA: base[0], intensityB: base[1] },
            },
          ],
        };
      else if (method === "device.op.clear") result = {};
      else if (method === "device.op" && [3, 7].includes(data.t)) {
        if (data.t === 7) base[data.c] = 0;
        else base[data.c] += data.v;
        result = {
          type: data.t,
          slotId: "demo",
          channel: data.c,
          reason: "completed",
        };
      }
      if (result)
        ws.send(
          JSON.stringify({
            type: "message",
            data: { t: "resp", reqId, result },
          }),
        );
    });
    await once(ws, "open");
    async function until(fn) {
      for (let i = 0; i < 100 && !fn(); i++) await wait(10);
      assert.ok(fn());
    }
    await until(() => messages.length > 0);
    const send = (m) => ws.send(JSON.stringify(m));
    if (v === 4)
      send({
        type: "message",
        data: { ev: "devices.snapshot", devices: [{ slotId: "demo" }] },
      });
    else
      send({
        type: "bind",
        clientId: url.split("/").pop(),
        targetId: messages[0].clientId,
      });
    await until(() => dg.status().slots.length);
    send(
      v === 4
        ? { type: "message", data: { ev: "custom.action", action: 2 } }
        : { message: "feedback-2" },
    );
    await until(() =>
      events.some((e) => e.type === "feedback" && e.value === 2),
    );
    const op = { action: "增加", value: 99, ms: 200, channel: "A" };
    assert.throws(() => dg.command(op));
    dg.arm(dg.status().slots[0].id, 5);
    assert.equal(dg.status().until, null);
    dg.command(op);
    assert.deepEqual(dg.status().levels, [5, 0]);
    await until(() =>
      messages.some((m) =>
        v === 4 ? m.data?.data?.v === 5 : m.message === "strength-1+2+5",
      ),
    );
    const { target, cap, until: deadline } = dg.status();
    const save = () => dg.resetOutputs({ saving: true });
    save();
    save();
    assert.deepEqual(dg.status().levels, [0, 0]);
    assert.equal(dg.status().target, target);
    assert.equal(dg.status().cap, cap);
    assert.equal(dg.status().until, deadline);
    dg.command({ ...op, action: "清除" });
    dg.stop();
    save();
    assert.throws(() => dg.command(op), /已连接但未授权/);
    dg.arm(target, cap);
    dg.resetOutputs();
    assert.equal(dg.status().armed, false);
    dg.arm(target, cap);
    t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 86400000 });
    save();
    assert.equal(dg.status().armed, true);
    await wait(520);
    const both = { ...op, action: "强度与波形", wave: "BUBBLE" };
    assert.throws(() => dg.command({ ...both, wave: "unknown" }), /未知波形/);
    assert.deepEqual(dg.status().levels, [0, 0]);
    const mark = messages.length;
    await dg.command(both);
    assert.throws(() => dg.command(both), /500 毫秒/);
    assert.deepEqual(dg.status().levels, [5, 0]);
    await until(() =>
      messages.some((m) =>
        v === 4
          ? m.data?.data?.t === 0 && m.data.data.v.length === 2
          : m.message?.startsWith("pulse-A:"),
      ),
    );
    await until(() => dg.status().levels[0] === 0);
    if (v === 4) {
      const commands = messages
        .slice(mark)
        .map((m) => m.data?.data?.t)
        .filter(Number.isInteger);
      assert.deepEqual(commands.slice(0, 2), [3, 0]);
    }
    t.mock.timers.reset();
    await wait(360);
    const hold = { ...both, ms: -1 };
    assert.throws(() => dg.command({ ...both, ms: -2 }), /持续时间/);
    await Promise.all([
      dg.command(hold),
      dg.command({ ...hold, channel: "B" }),
    ]);
    assert.deepEqual(dg.status().holding, [true, true]);
    assert.deepEqual(dg.status().levels, [5, 5]);
    await wait(1150);
    const renewals = messages.filter((m) =>
      v === 4
        ? m.data?.data?.c === 0 && m.data.data.t === 0 && m.data.data.d === 2000
        : m.message?.startsWith("pulse-A:"),
    );
    assert.ok(renewals.length >= 2);
    dg.command({ ...both, action: "减少", value: 2 });
    assert.deepEqual(dg.status().levels, [3, 5]);
    assert.deepEqual(dg.status().holding, [false, true]);
    await until(() => dg.status().levels[0] === 0);
    assert.deepEqual(dg.status().levels, [0, 5]);
    dg.command({ action: "清除", channel: "B" });
    assert.deepEqual(dg.status().holding, [false, false]);
    assert.deepEqual(dg.status().levels, [0, 0]);
    await dg.command({ ...hold, channel: "B" });
    save();
    assert.deepEqual(dg.status().holding, [false, false]);
    assert.equal(dg.status().armed, true);
    if (v === 4) {
      await wait(510);
      base[0] = cap;
      const checkpoint = messages.length;
      await dg.command(hold);
      await until(() =>
        messages.slice(checkpoint).some((m) => m.data?.data?.t === 0),
      );
      assert.deepEqual(
        messages
          .slice(checkpoint)
          .filter((m) => m.data?.m === "device.op")
          .map((m) => m.data.data.t),
        [0],
      );
      await wait(510);
      pause = true;
      const job = dg.command(hold);
      save();
      await assert.rejects(job, /已取消/);
      assert.equal(dg.status().holding[0], false);
    }
    dg.command({ ...hold, action: "波形" });
    dg.rotate();
    assert.deepEqual(dg.status().holding, [false, false]);
    save();
    assert.equal(dg.status().armed, false);
  });
test("local BLE bridge requires localhost origin, relays both channels and clears on stop", async (t) => {
  const server = http.createServer(),
    dg = device(
      server,
      () => {},
      () => {},
    );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const host = "127.0.0.1:" + server.address().port;
  const forbidden = new WebSocket("ws://" + host + "/ble3", {
    origin: "http://example.invalid",
  });
  await once(forbidden, "error");
  const ws = new WebSocket("ws://" + host + "/ble3", {
    origin: "http://" + host,
  });
  t.after(() => {
    dg.stop();
    ws.terminate();
    server.close();
  });
  const frames = [];
  ws.on("message", (buf) => {
    const m = JSON.parse(buf);
    frames.push(m);
    ws.send(JSON.stringify({ ack: m.at }));
  });
  await once(ws, "open");
  assert.equal(dg.status().slots[0].ble, true);
  dg.arm(dg.status().slots[0].id, 3);
  dg.resetOutputs();
  dg.rotate();
  assert.equal(dg.status().until, null);
  assert.equal(dg.status().bleSession, true);
  assert.equal(dg.status().armed, true);
  const realNow = Date.now;
  try {
    Date.now = () => realNow() + 6 * 3600000;
    dg.command({ channel: "B", action: "归零", value: 0, ms: 100 });
    assert.equal(dg.status().armed, true);
  } finally {
    Date.now = realNow;
  }
  dg.command({ channel: "B", action: "设置", value: 8, ms: 1000 });
  dg.command({
    channel: "B",
    action: "波形",
    value: 0,
    ms: 1000,
    wave: "BUBBLE",
  });
  for (let i = 0; i < 30 && !frames.some((m) => m.levels[1] === 3); i++)
    await wait(15);
  assert.ok(frames.some((m) => m.levels[1] === 3 && m.frames[1].length === 8));
  dg.command({
    channel: "A",
    action: "强度与波形",
    value: 2,
    ms: -1,
    wave: "BUBBLE",
  });
  await wait(450);
  assert.equal(dg.status().holding[0], true);
  assert.equal(frames.at(-1).levels[0], 2);
  dg.stop();
  assert.deepEqual(dg.status().holding, [false, false]);
  for (let i = 0; i < 30 && frames.at(-1)?.levels[1]; i++) await wait(15);
  assert.deepEqual(frames.at(-1).levels, [0, 0]);
  assert.equal(dg.status().armed, false);
  assert.equal(dg.status().slots.length, 1);
  dg.arm(dg.status().slots[0].id, 3);
  ws.close();
  await once(ws, "close");
  for (let i = 0; i < 25 && dg.status().armed; i++) await wait(10);
  assert.equal(dg.status().armed, false);
});
