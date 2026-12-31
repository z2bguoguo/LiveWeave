import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { setTimeout as wait } from "node:timers/promises";
import { WebSocket } from "ws";
import plugin from "../plugins/devices/dg/index.js";

const op = {
  channel: "A",
  action: "强度与波形",
  value: 3,
  ms: 200,
  wave: "BUBBLE",
};
async function phone(t) {
  const server = createServer();
  const dg = plugin.create({ server, emit() {}, log() {}, halt() {}, ips: [] });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const ws = new WebSocket(
    new URL(dg.url("127.0.0.1", 4)).searchParams.get("url"),
  );
  t.after(() => {
    dg.stop();
    ws.terminate();
    server.close();
  });
  const state = {
    reads: 0,
    writes: 0,
    waves: 0,
    zeros: 0,
    stale: 0,
    failZeros: 0,
  };
  let level = 0;
  ws.on("message", (raw) => {
    const x = JSON.parse(raw).data;
    if (x?.t !== "req") return;
    const d = x.data;
    let result = {};
    if (x.m === "devices.get") {
      if (level) state.reads++;
      result = {
        devices: [
          {
            slotId: "slot",
            props: {
              intensityA: level && state.reads > state.stale ? level : 0,
            },
          },
        ],
      };
    } else if (x.m === "device.op") {
      result = { type: d.t, slotId: d.s, channel: d.c, reason: "completed" };
      if (d.t === 3) {
        level += d.v;
        state.writes++;
      }
      if (d.t === 0) state.waves++;
      if (d.t === 7) {
        state.zeros++;
        if (state.failZeros > 0) {
          state.failZeros--;
          result.reason = "cleared";
        } else level = 0;
      }
    }
    ws.send(
      JSON.stringify({
        type: "message",
        data: { t: "resp", reqId: x.reqId, result },
      }),
    );
  });
  async function until(fn) {
    for (let i = 0; i < 100 && !fn(); i++) await wait(10);
    assert.ok(fn());
  }
  await until(() => dg.status().slots.length);
  dg.arm(dg.status().slots[0].id, 5);
  await until(() => state.zeros === 2);
  return { state, dg, until };
}
test("V4 手机连续两次返回旧值，只复查状态，不重复增加强度", async (t) => {
  const { state, dg, until } = await phone(t);
  state.stale = 2;
  await dg.execute(op);
  await until(() => state.waves === 1);
  assert.equal(state.reads, 3);
  assert.equal(state.writes, 1);
  assert.deepEqual(dg.status().resend, []);
});
test("V4 归零被清除后重试，核实归零后仅允许手动重发一次", async (t) => {
  const { state, dg, until } = await phone(t);
  state.stale = 4;
  state.failZeros = 1;
  await assert.rejects(dg.execute(op), /手动重发/);
  assert.equal(state.writes, 1);
  assert.equal(state.zeros, 4);
  assert.equal(state.waves, 0);
  const [{ id }] = dg.status().resend;
  const send = dg.routes["/devices/dg/resend"];
  const job = send({ id });
  assert.throws(() => send({ id }), /失效/);
  await job;
  await until(() => state.waves === 1);
  assert.equal(state.writes, 2);
  assert.deepEqual(dg.status().resend, []);
});
test("V4 无法确认归零时锁定并禁止重发", async (t) => {
  const { state, dg } = await phone(t);
  state.stale = 4;
  state.failZeros = 2;
  await assert.rejects(dg.execute(op), /已锁定/);
  assert.equal(dg.status().armed, false);
  assert.deepEqual(dg.status().resend, []);
  assert.equal(state.waves, 0);
});
test("V4 等待回读期间急停不会补发", async (t) => {
  const { state, dg, until } = await phone(t);
  const job = dg.execute(op);
  await until(() => state.writes === 1);
  await wait(50);
  dg.stop();
  await assert.rejects(job, /已取消/);
  await wait(350);
  assert.equal(state.reads, 0);
  assert.equal(state.waves, 0);
  assert.deepEqual(dg.status().resend, []);
});
