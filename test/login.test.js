import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { loginSession } from "../plugins/platforms/bilibili/login.js";
const valid = [
  { domain: ".bilibili.com", name: "SESSDATA", value: "mock-login" },
  { domain: ".bilibili.com", name: "DedeUserID", value: "123" },
  { domain: ".bilibili.com", name: "bili_jct", value: "test-csrf" },
  { domain: ".invalid.test", name: "buvid3", value: "ignored" },
];
function setup(cookies) {
  const page = new EventEmitter(),
    browser = new EventEmitter();
  page.goto = async (url) => {
    assert.equal(new URL(url).origin, "https://passport.bilibili.com");
    assert.equal(new URL(url).pathname, "/login");
  };
  browser.newContext = async () => ({
    newPage: async () => page,
    cookies: (url) => {
      assert.equal(url, "https://api.live.bilibili.com/");
      return cookies();
    },
  });
  browser.close = async () => {
    browser.closed = true;
    browser.emit("disconnected");
  };
  return { page, browser, login: loginSession(async () => browser) };
}
test("官方网页登录仅使用直播会话字段，状态和日志不包含凭据", async () => {
  let items = [];
  const { browser, login } = setup(() => items);
  const ticket = await login.begin();
  assert.deepEqual(Object.keys(ticket), ["id"]);
  await assert.rejects(login.begin());
  assert.equal((await login.poll(ticket.id)).phase, "waiting");
  items = valid.slice(0, 2);
  assert.equal((await login.poll(ticket.id)).phase, "waiting");
  items = valid;
  assert.deepEqual(await login.poll(ticket.id), { phase: "success" });
  assert.equal(browser.closed, true);
  assert.deepEqual(login.status(), { loggedIn: true });
  assert.equal(
    login.credentials(),
    "SESSDATA=mock-login; DedeUserID=123; bili_jct=test-csrf",
  );
  await login.clear();
  assert.equal(login.credentials(), "");
  assert.deepEqual(login.status(), { loggedIn: false });
});
test("关闭独立窗口后不再接收会话", async () => {
  const { page, login } = setup(() => valid);
  const { id } = await login.begin();
  page.emit("close");
  assert.equal((await login.poll(id)).phase, "closed");
  assert.equal(login.credentials(), "");
});
test("取消后忽略延迟返回的登录结果", async () => {
  const { promise, resolve } = Promise.withResolvers();
  const { login } = setup(() => promise);
  const { id } = await login.begin();
  const pending = login.poll(id);
  await login.cancel(id);
  resolve(valid);
  assert.equal((await pending).phase, "closed");
  assert.equal(login.credentials(), "");
});
test("浏览器不可用时提供重试提示，不返回内部路径", async () => {
  const login = loginSession(async () => {
    throw Error("private");
  });
  await assert.rejects(login.begin(), /Edge 或 Chrome/);
  await assert.rejects(login.begin(), /Edge 或 Chrome/);
});

import { web, connector } from "../plugins/platforms/bilibili/index.js";
test("网页登录会话经真实客户端申请网页票据及弹幕地址", async () => {
  const { login } = setup(() => valid);
  const { id } = await login.begin();
  await login.poll(id);
  const stages = [];
  const request = async (input, opts) => {
    const url = new URL(input);
    if (url.pathname.endsWith("/room_init"))
      return Response.json({ code: 0, data: { room_id: 12 } });
    if (url.pathname.endsWith("/GenWebTicket")) {
      assert.equal(url.searchParams.get("csrf"), "test-csrf");
      assert.match(opts.headers.Cookie, /bili_jct=test-csrf/);
      return Response.json({
        code: 0,
        data: {
          nav: {
            img: "https://example.invalid/" + "a".repeat(32) + ".png",
            sub: "https://example.invalid/" + "b".repeat(32) + ".png",
          },
        },
      });
    }
    assert.ok(url.pathname.endsWith("/getDanmuInfo"));
    return Response.json({
      code: 0,
      data: {
        token: "mock",
        host_list: [{ host: "example.invalid", wss_port: 443 }],
      },
    });
  };
  const [room, info] = await web(
    { room: "12", cookie: login.credentials() + "; buvid3=mock", request },
    (v) => stages.push(v),
  );
  assert.equal(room, 12);
  assert.equal(info.uid, 123);
  assert.deepEqual(stages, ["查询直播间", "申请网页票据", "获取弹幕地址"]);
});
test("网页票据校验失败明确显示 -111 并停止重连", async () => {
  const status = [];
  const client = connector(
    () => {},
    (s) => status.push(s),
    {
      info() {},
      fail() {},
      request: async (url) =>
        Response.json(
          url.includes("/room_init")
            ? { code: 0, data: { room_id: 12 } }
            : { code: -111 },
        ),
    },
  );
  await client.start({ mode: "web", room: "12", cookie: "buvid3=mock" });
  const last = status.at(-1);
  await client.stop();
  assert.match(last, /申请网页票据失败（-111）/);
  assert.doesNotMatch(last, /秒后重连/);
});
