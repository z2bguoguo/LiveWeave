import { test } from "node:test";
import assert from "node:assert/strict";
import { inventory, choices, parts } from "../variables.js";
import { initial } from "../public/schema.js";
import { empty, expr, render } from "../engine.js";

test("old expressions and templates become atom labels without changing stored data", () => {
  for (const [mode, value] of [
    ["expression", 'e.count + v.total * len("e.text")'],
    ["template", "{{index}} {{row.user}} 得到 {{v.total || 0}} 分"],
    ["template", "普通文本 e.text"],
    ["expression", "local.结果 ? device.levels[0] : 0"],
  ]) {
    const tokens = parts(value, mode);
    assert.equal(
      tokens.map((t) => (typeof t === "string" ? t : t.raw)).join(""),
      value,
    );
    assert.ok(
      tokens.every(
        (t) =>
          typeof t === "string" || !/(?:e|v|local|device|row)\./.test(t.label),
      ),
    );
  }
  assert.equal(
    parts('e.count + len("e.text")', "expression").filter(
      (t) => t.kind === "value",
    ).length,
    1,
  );
  assert.equal(parts("{{row.text}}", "template")[0].label, "本行 · 内容");
  assert.equal(parts("queue", "name")[0].label, "队列");
});
test("variable choices resolve to current global, local, row and device values", () => {
  const c = structuredClone(initial);
  c.flows[0].nodes.push({ type: "local", data: { name: "积分" } });
  const state = empty();
  state.v["累计 分数"] = 8;
  state.v["得分"] = 2;
  state.lists.queue = [{}];
  const all = inventory(c, state);
  const groups = choices(all, { rows: true, mode: "template" });
  const path = (label) =>
    groups.flatMap((g) => g.items).find((x) => x.label === label).path;
  const ctx = {
    ...state,
    e: { user: "小雨" },
    row: { 积分: 10 },
    local: { 积分: 1 },
    devices: { dg: { levels: [4, 0] } },
  };
  for (const [label, expected] of [
    ["全局 · 累计 分数", 8],
    ["全局 · 得分", 2],
    ["局部 · 积分", 1],
    ["本行 · 积分", 10],
    ["DG-LAB · 通道 A 目标", 4],
    ["列表 · 队列长度", 1],
  ]) {
    const ref = path(label);
    assert.equal(expr(ref, ctx), expected);
    assert.equal(render("{{" + ref + "}}", ctx), String(expected));
  }
  assert.equal(
    choices(all, { mode: "reference", target: "lists" })[0].items[0].name,
    "queue",
  );
});
