import test from "node:test";
import assert from "node:assert/strict";
import {
  clock,
  historyState,
  historyChange,
  copyGraph,
  pasteGraph,
} from "../editor.js";
import { validate } from "../engine.js";
import { initial } from "../public/schema.js";
test("时钟支持中文格式、日期、补零和午夜", () => {
  const d = new Date(2026, 0, 7, 0, 5, 9);
  assert.equal(clock(undefined, d), "00:05:09");
  assert.equal(clock("时：分：秒", d), "00：05：09");
  assert.equal(
    clock("YYYY年MM月DD日 HH时mm分ss秒", d),
    "2026年01月07日 00时05分09秒",
  );
  assert.equal(clock("上午 hh:mm:ss 星期", d), "上午 12:05:09 星期三");
});
test("蓝图复制只保留内部连线并重新分配编号", () => {
  const c = structuredClone(initial),
    f = c.flows[0];
  f.nodes[0].selected = f.nodes[1].selected = true;
  const clip = copyGraph(f);
  assert.equal(clip.edges.length, 1);
  Object.assign(f, pasteGraph(f, clip, 36));
  assert.equal(f.edges.at(-1).target, f.nodes.at(-1).id);
  assert.equal(f.edges.at(-1).source, f.nodes.at(-2).id);
  validate(c);
});
test("一次拖动合并为一步，两张画布分别撤销，选择变化不清空重做", () => {
  let state = historyState(initial);
  const run = (tab, patch, group, action) =>
    (state = historyChange(state, { tab, patch, group, action }));
  run(0, { ...initial, flows: [] });
  for (const width of [800, 900, 1000])
    run(1, (c) => ({ ...c, width }), "drag");
  run(1, null, null, "undo");
  assert.equal(state.c.width, initial.width);
  assert.deepEqual(state.c.flows, []);
  run(0, null, null, "undo");
  run(0, (c) => ({ ...c }), "meta");
  run(1, null, null, "redo");
  assert.equal(state.c.width, 1000);
  assert.equal(state.c.flows, initial.flows);
});
