import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { WebSocket } from "ws";
import { device } from "../plugins/devices/dg/index.js";
import { createJournal } from "../journal.js";
function setup(t, options) {
  const dir = mkdtempSync(join(tmpdir(), "studio-"));
  const j = createJournal({ dir, ...options });
  t.after(() => {
    j.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return {
    dir,
    j,
    read: () => {
      j.flush();
      return readFileSync(join(dir, j.status().file), "utf8")
        .trim()
        .split("\n")
        .map((x) => JSON.parse(x));
    },
  };
}
test("operation and debug levels, async correlation, redaction and rotation", async (t) => {
  const { dir, j, read } = setup(t, { limit: 500, keep: 3 });
  j.trace("hidden");
  j.info("visible", {
    cookie: "private",
    token: "secret",
    message: "SESSDATA=example",
  });
  const rows = read();
  assert.equal(rows.length, 1);
  assert.doesNotMatch(JSON.stringify(rows), /private|secret|example/);
  j.setDebug(true);
  await j.scope({ run: 12 }, async () => {
    await wait(2);
    j.trace("test.node");
  });
  assert.equal(read().at(-1).run, 12);
  for (let i = 0; i < 6; i++) {
    j.info("rotate", { s: "a".repeat(600) });
    j.flush();
  }
  assert.equal(readdirSync(dir).length, 3);
});
test("V4 answers app ping, emits heartbeat, preserves session and logs peer close", async (t) => {
  const { j, read } = setup(t, { debug: true });
  const server = createServer();
  const dg = device(
    server,
    () => {},
    () => {},
    j,
    { heartbeatMs: 40, timeoutMs: 1500 },
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const target = new URL(dg.url("127.0.0.1", 4)).searchParams.get("url");
  const ws = new WebSocket(target);
  t.after(() => {
    ws.terminate();
    server.close();
  });
  let heartbeats = 0,
    pongs = 0;
  ws.on("message", (buf) => {
    const m = JSON.parse(buf);
    if (m.type === "pong" && Number.isFinite(m.ts)) pongs++;
    if (m.type === "heartbeat") heartbeats++;
    if (m.type === "controller_attached")
      ws.send(
        JSON.stringify({
          type: "message",
          data: {
            t: "ev",
            ev: "devices.snapshot",
            devices: [
              {
                slotId: "A",
                type: "COYOTE_030",
                slotState: { hasDevice: false },
              },
            ],
          },
        }),
      );
    if (m.data?.m)
      ws.send(
        JSON.stringify({
          type: "message",
          data: {
            t: "resp",
            reqId: m.data.reqId,
            result:
              m.data.m === "ping" ? Date.now() : { devices: [{ slotId: "A" }] },
          },
        }),
      );
  });
  await once(ws, "open");
  for (let i = 0; i < 6; i++) {
    ws.send(JSON.stringify({ type: "ping" }));
    await wait(45);
  }
  for (let n = 0; n < 20 && pongs !== 6; n++) await wait(15);
  assert.equal(pongs, 6);
  assert.ok(heartbeats >= 2);
  assert.ok(dg.status().links[0].replies >= 2);
  assert.ok(dg.status().links[0].pongs >= 2);
  assert.equal(dg.status().slots.length, 1);
  ws.close(1000, "test_close");
  await once(ws, "close");
  for (let i = 0; i < 25 && dg.status().slots.length; i++) await wait(10);
  const rows = read();
  assert.ok(
    rows.some(
      (r) => r.fields.rpcMs >= 0 && r.fields.operation === "devices.get",
    ),
  );
  const end = rows.find((row) => row.event === "dg.close").fields;
  assert.equal(end.reason, "test_close");
  assert.equal(end.appPings, 6);
  assert.equal(end.code, 1000);
  assert.ok(
    !JSON.stringify(rows).includes(new URL(target).searchParams.get("tid")),
  );
});
