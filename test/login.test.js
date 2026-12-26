import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { loginSession } from "../login.js";
const valid = [
  { domain: ".bilibili.com", name: "SESSDATA", value: "mock-login" },
  { domain: ".bilibili.com", name: "DedeUserID", value: "123" },
  { domain: ".bilibili.com", name: "bili_jct", value: "ignored" },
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
  items = valid.slice(0, 1);
  assert.equal((await login.poll(ticket.id)).phase, "waiting");
  items = valid;
  assert.deepEqual(await login.poll(ticket.id), { phase: "success" });
  assert.equal(browser.closed, true);
  assert.deepEqual(login.status(), { loggedIn: true });
  assert.equal(login.credentials(), "SESSDATA=mock-login; DedeUserID=123");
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
