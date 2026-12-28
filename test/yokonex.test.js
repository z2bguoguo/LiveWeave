import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { create } from "../plugins/devices/yokonex/index.js";
import { startIM } from "../plugins/devices/yokonex/im.js";
import { empty, engine } from "../engine.js";
import { catalog, widgetFiles } from "../extensions.js";
import { inputFields, eventPorts } from "../public/schema.js";
function setup(overrides = {}) {
  let time = 1000,
    lost;
  const calls = [],
    sent = [],
    logs = [],
    events = [];
  const driver = create(
    { emit: (e) => events.push(e), log: (l) => logs.push(l) },
    {
      now: () => time,
      request: async (path, data) => {
        calls.push({ path, data });
        return { code: 1, data: { appid: "1234", sign: "private-signature" } };
      },
      open: async (credentials, signal, onLost) => {
        lost = onLost;
        assert.deepEqual(credentials, {
          uid: "12345678",
          token: "private-token",
          appid: 1234,
          sign: "private-signature",
        });
        return { send: async (cmd) => sent.push(cmd) };
      },
      ...overrides,
    },
  );
  const route = (name, data) => driver.routes["/yokonex/" + name](data);
  const connect = () =>
    route("connect", { code: "game_12345678 private-token" });
  const arm = (mode = "指令 ID", ids = "welcome,thanks") =>
    route("arm", { mode, ids, session: driver.status().session, interval: 2 });
  return {
    driver,
    route,
    connect,
    arm,
    calls,
    sent,
    logs,
    events,
    advance: () => (time += 3000),
    lost: () => lost(),
  };
}
const op = { action: "指令 ID", commandId: "welcome", family: "yokonex" };
test("役次元面板、蓝图端口及连接状态按外设分类", () => {
  const p = catalog.find((p) => p.id === "yokonex");
  assert.ok(widgetFiles.has(p.panelUrl));
  assert.deepEqual(inputFields("device", op), [
    "family",
    "action",
    "commandId",
  ]);
  assert.deepEqual(inputFields("device", { ...op, action: "急停" }), [
    "family",
    "action",
  ]);
  assert.deepEqual(eventPorts("yokonexStatus"), [
    "next",
    "yokonexOnline",
    "yokonexState",
  ]);
});
test("役次元连接后默认锁定，授权、限频、急停和掉线不泄露凭据", async () => {
  const { driver, connect, arm, calls, sent, logs, events, advance, lost } =
    setup();
  await connect();
  assert.deepEqual(calls[0], {
    path: "user/game_sign",
    data: { connect_code: "12345678 private-token" },
  });
  await assert.rejects(driver.execute(op), /授权/);
  assert.throws(() => arm("指令 ID", "_stop_all"));
  arm();
  const before = driver.status();
  await assert.rejects(driver.execute({ ...op, commandId: "other" }), /授权/);
  await driver.execute(op);
  await assert.rejects(driver.execute(op), /冷却/);
  await driver.execute({ action: "急停" });
  assert.deepEqual(sent, [
    { code: "game_cmd", id: "welcome" },
    { code: "game_cmd", id: "_stop_all" },
  ]);
  assert.equal(driver.status().armed, false);
  advance();
  arm();
  await assert.rejects(driver.execute(op, null, before), /早于/);
  lost();
  assert.equal(driver.status().connected, false);
  assert.equal(driver.status().armed, false);
  assert.deepEqual(
    events.map((e) => e.yokonexOnline),
    [true, false],
  );
  assert.doesNotMatch(
    JSON.stringify([driver.status(), events, logs]),
    /private-|12345678/,
  );
});
test("游戏连接页序号从零开始，模拟不发指令，断开后拒绝旧会话", async () => {
  const { driver, route, connect, arm, sent } = setup();
  await connect();
  arm("游戏序号", "0,1");
  const { session, grant } = driver.status();
  const d = { family: "yokonex", action: "游戏序号", gameIndex: "0" };
  const f = { nodes: [{ type: "device", id: "d", data: d }], edges: [] };
  const state = empty();
  state.devices.yokonex = driver.status();
  const trace = [];
  await engine(state, (kind, value) => trace.push(value), null, true)(
    f,
    f.nodes[0],
    {},
    new AbortController().signal,
  );
  assert.deepEqual(trace, [d]);
  assert.equal(sent.length, 0);
  await engine(state, (kind, value, sig, initial) =>
    driver.execute(value, sig, initial),
  )(f, f.nodes[0], {}, new AbortController().signal);
  assert.deepEqual(sent, [{ code: "game_info", data: 0 }]);
  await driver.disconnect();
  assert.equal(sent[1].id, "_stop_all");
  await connect();
  assert.throws(() => route("manual", { session, grant, id: "0" }));
  await driver.disconnect();
});
test("扫码先注册后展示，轮询复用本次 UUID，扫码凭据只在后台使用", async (t) => {
  const requests = [];
  const { route, driver } = setup({
    request: async (path, data) => {
      requests.push({ path, data });
      if (path === "user/game_sign")
        return { code: 1, data: { appid: 1234, sign: "private-signature" } };
      return {
        code: 1,
        data:
          requests.length === 1
            ? { status: "pending", expires_in: 178, retry_after_ms: 1000 }
            : { status: "connected", uid: "12345678", token: "private-token" },
      };
    },
  });
  t.after(() => driver.disconnect());
  const result = await route("scan", { gameCode: "com.example.demo" });
  assert.match(result.qr, /^data:image\/png;base64,/);
  assert.equal(requests[0].data.game_code, "com.example.demo");
  assert.match(requests[0].data.connect_id, /^[a-f0-9-]{14}4/);
  for (let i = 0; i < 60 && !driver.status().connected; i++) await wait(50);
  assert.equal(driver.status().connected, true);
  assert.deepEqual(requests[1], requests[0]);
  assert.deepEqual(requests[2].data, {
    uid: "12345678",
    token: "private-token",
  });
  assert.equal(driver.status().armed, false);
});
test("取消扫码后，旧的配对响应不可恢复授权", async () => {
  let release;
  const { route, driver } = setup({
    request: () => new Promise((r) => (release = r)),
  });
  const scan = route("scan", { gameCode: "test" });
  await driver.disconnect();
  release({
    code: 1,
    data: { status: "connected", uid: "12345678", token: "private-token" },
  });
  await assert.rejects(scan, /取消/);
  assert.equal(driver.status().connected, false);
});
test("腾讯 IM 使用带前缀的登录名、无前缀的接收方和仅在线 C2C 消息", async () => {
  const chat = new EventEmitter(),
    channel = new EventEmitter(),
    events = [];
  let opts;
  channel.postMessage = (e) => events.push(e);
  Object.assign(chat, {
    setLogLevel() {},
    isReady: () => true,
    login: async (b) => {
      assert.deepEqual(b, { userID: "game_12345678", userSig: "signature" });
      chat.emit("ready");
    },
    createTextMessage: (o) => o,
    sendMessage: async (...args) => {
      opts = args;
      return { code: 0 };
    },
  });
  const sdk = {
    create: () => chat,
    EVENT: {
      SDK_READY: "ready",
      NET_STATE_CHANGE: "net",
      KICKED_OUT: "kick",
      SDK_NOT_READY: "offline",
    },
    TYPES: { CONV_C2C: "C2C", NET_STATE_CONNECTED: "connected" },
  };
  await startIM(
    sdk,
    { uid: "12345678", sign: "signature", appid: 1234, token: "private-token" },
    channel,
  );
  assert.deepEqual(events, [{ type: "ready" }]);
  channel.emit("message", {
    id: 1,
    command: { code: "game_cmd", id: "welcome" },
  });
  await wait(0);
  assert.deepEqual(opts, [
    {
      to: "12345678",
      conversationType: "C2C",
      payload: {
        text: JSON.stringify({
          code: "game_cmd",
          id: "welcome",
          token: "private-token",
        }),
      },
    },
    { onlineUserOnly: true },
  ]);
  assert.equal(events.at(-1).ok, true);
  chat.emit("net", { data: { state: "disconnected" } });
  assert.equal(events.at(-1).type, "lost");
});
