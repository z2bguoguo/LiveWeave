import test from "node:test";
import assert from "node:assert/strict";
import {
  modules,
  install,
  groupsFor,
  initial,
  migrate,
  sourceMatches,
  eventPorts,
  normalizeEvent,
  rememberEvent,
} from "../public/schema.js";
import { expr, engine, empty, validate } from "../engine.js";
import { choices, inventory } from "../variables.js";
install("platforms", {
  id: "demo",
  label: "示例直播",
  liveEvents: ["chat", "any", "raw"],
  eventFields: { chat: ["user", "text"] },
});
test("按平台显示可用事件和端口，旧版蓝图只接收 B 站事件", () => {
  const config = structuredClone(initial);
  const d = config.flows[0].nodes[0].data;
  delete d.platform;
  migrate(config);
  validate(config);
  assert.equal(d.platform, "bili");
  assert.deepEqual(groupsFor("demo")["直播消息"], ["chat"]);
  assert.deepEqual(eventPorts("chat", "demo"), [
    "next",
    "user",
    "text",
    "platform",
    "platformName",
  ]);
  for (const event of ["chat", "any", "raw"]) {
    const e = { platform: "demo", type: "chat" };
    assert.equal(sourceMatches({ event, platform: "demo" }, e), true);
    assert.equal(sourceMatches({ event }, e), false);
    assert.equal(
      sourceMatches({ event, platform: "demo" }, { type: "manual" }),
      false,
    );
  }
  assert.equal(
    sourceMatches({ event: "key" }, { type: "key", platform: "demo" }),
    false,
  );
  assert.equal(sourceMatches({ event: "manual" }, { type: "manual" }), true);
  d.platform = "missing";
  assert.throws(() => validate(config), /平台/);
});
test("多平台事件在蓝图、列表、展示变量中保持来源", async () => {
  const state = empty(),
    f = structuredClone(initial.flows[0]);
  const first = normalizeEvent({
    type: "chat",
    platform: "bili",
    text: "排队",
    user: "小明",
  });
  rememberEvent(state, first);
  await engine(state, () => {})(
    f,
    f.nodes[0],
    first,
    new AbortController().signal,
  );
  rememberEvent(
    state,
    normalizeEvent({ type: "chat", platform: "demo", text: "测试" }),
  );
  assert.equal(state.lists.queue[0].platformName, modules.platforms.bili.label);
  assert.equal(state.lists.queue[0].platform, "bili");
  assert.equal(expr("streams.bili.user", state), "小明");
  assert.equal(expr("streams.demo.text", state), "测试");
  assert.ok(
    choices(inventory(initial, state), { display: true }).some((g) =>
      g.items.some(
        (v) =>
          v.path === "streams.demo.user" && v.label === "示例直播 · 用户名",
      ),
    ),
  );
});
