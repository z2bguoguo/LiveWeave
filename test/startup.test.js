import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as wait } from "node:timers/promises";

test("已有 SQLite 数据时，首个客户端无需预热即可收到完整且未授权的设备状态", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "studio-start-"));
  const saved = {
    v: { total: 16 },
    lists: { queue: [{ text: "待处理" }] },
    visible: { title: false },
    labels: { title: "已有标题" },
  };
  const db = new DatabaseSync(join(dir, "studio.sqlite"));
  db.exec("CREATE TABLE store(k TEXT PRIMARY KEY, body TEXT NOT NULL)");
  db.prepare("INSERT INTO store VALUES('state', ?)").run(JSON.stringify(saved));
  db.close();

  const socket = createServer().listen(0, "127.0.0.1");
  await once(socket, "listening");
  const { port } = socket.address();
  await new Promise((done) => socket.close(done));
  const base = "http://127.0.0.1:" + port;
  const child = spawn(process.execPath, ["server.js"], {
    env: {
      ...process.env,
      DATA_DIR: dir,
      LOG_DIR: dir,
      PORT: String(port),
      APP_ROOT: "",
    },
    stdio: ["ignore", "ignore", "inherit"],
  });
  const closed = once(child, "close");
  t.after(async () => {
    child.kill();
    await closed;
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  });

  const signal = AbortSignal.timeout(15000);
  let response;
  while (!response) {
    signal.throwIfAborted();
    assert.equal(child.exitCode, null, "服务提前退出");
    try {
      response = await fetch(base + "/events", { signal });
    } catch {
      await wait(50);
    }
  }
  assert.equal(response.status, 200);
  let frame = "";
  for await (const chunk of response.body.pipeThrough(
    new TextDecoderStream(),
  )) {
    frame += chunk;
    if (frame.includes("\n\n")) break;
  }
  const { state } = JSON.parse(frame.split("\n\n")[0].slice("data: ".length));
  assert.ok(state.lists.queue[0].id);
  saved.lists.queue[0].id = state.lists.queue[0].id;
  for (const key of Object.keys(saved))
    assert.deepEqual(state[key], saved[key]);
  assert.deepEqual(state.last, {});
  assert.deepEqual(state.streams, {});
  assert.equal(state.devices.dg.bleSession, false);
  assert.deepEqual(state.devices.dg.levels, [0, 0]);
  assert.deepEqual(state.device, state.devices.dg);
  assert.equal((await fetch(base + "/favicon.ico")).status, 204);
});
