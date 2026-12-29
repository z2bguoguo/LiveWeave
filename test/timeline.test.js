import test from "node:test";
import assert from "node:assert/strict";
import { engine, empty, validate } from "../engine.js";
import { spec, initial, modules, inputFields } from "../public/schema.js";
import { controller, targetOffset } from "../plugins/widgets/list/index.js";
import { sample } from "../plugins/logic/curve/sample.js";
function graph(types, edges) {
  const nodes = types.map(([type, data], id) => ({
    id: String(id),
    type,
    position: { x: id * 300, y: 0 },
    data: { ...spec[type][2], ...data },
  }));
  const flow = {
    nodes,
    edges: edges.map(([a, b, sourceHandle = "next", targetHandle = "in"]) => ({
      source: String(a),
      target: String(b),
      sourceHandle,
      targetHandle,
    })),
  };
  validate({ ...initial, flows: [flow] });
  return flow;
}
async function run(
  flow,
  state = empty(),
  out = () => {},
  signal = new AbortController().signal,
  sim = true,
) {
  await engine(state, out, null, sim)(flow, flow.nodes[0], {}, signal);
  return state;
}
test("无行数上限、循环体、循环变量和完成端口", async () => {
  const flow = graph(
    [
      ["loop", { iterations: "805", counter: "i" }],
      ["push", { template: "{{local.i}}" }],
      ["set", { name: "rounds" }],
    ],
    [
      [0, 1, "body"],
      [0, 2],
      [0, 2, "iteration", "value"],
    ],
  );
  const s = await run(flow);
  assert.equal(s.lists.queue.length, 805);
  assert.equal(new Set(s.lists.queue.map((r) => r.id)).size, 805);
  assert.equal(s.lists.queue.at(-1).text, "804");
  assert.equal(s.v.rounds, 805);
  flow.nodes[1].data.limit = "501";
  assert.equal((await run(flow)).lists.queue.length, 501);
});
test("每轮重新计算判断连线、嵌套循环和循环体分支", async () => {
  const flow = graph(
    [
      ["loop", { counter: "i", start: "6", step: "-2" }],
      ["math", { op: ">", b: "0" }],
      ["loop", { counter: "j", iterations: "2" }],
      ["branch", { condition: "local.j==1" }],
      ["add", { name: "sum" }],
    ],
    [
      [0, 1, "counterValue", "a"],
      [1, 0, "out", "condition"],
      [0, 2, "body"],
      [2, 3, "body"],
      [3, 4, "yes"],
      [0, 4, "counterValue", "value"],
    ],
  );
  assert.equal((await run(flow)).v.sum, 12);
  flow.edges.push({
    source: "4",
    target: "0",
    sourceHandle: "next",
    targetHandle: "in",
  });
  await assert.rejects(run(flow), /执行线循环/);
});
test("曲线按时间采样，传递各帧数值，末帧和完成各执行一次", async () => {
  const points = [
    [0, -10],
    [750, 20],
  ];
  assert.equal(sample(points, 375, "保持"), -10);
  assert.equal(sample(points, 375, "平滑"), 5);
  const flow = graph(
    [
      ["curve", { points, fps: "2" }],
      ["push", { template: "{{local.曲线时间}}" }],
      ["add", { name: "done" }],
    ],
    [
      [0, 1, "body"],
      [0, 1, "curveValue", "template"],
      [0, 2],
    ],
  );
  const state = await run(flow);
  assert.deepEqual(
    state.lists.queue.map((r) => [r.text, r.曲线时间]),
    [
      ["-10", 0],
      ["10", 500],
      ["20", 750],
    ],
  );
  assert.equal(state.v.done, 1);
  const abort = new AbortController();
  const pending = run(flow, empty(), () => {}, abort.signal, false);
  setTimeout(() => abort.abort(), 10);
  await assert.rejects(pending, { name: "AbortError" });
  assert.throws(
    () =>
      graph(
        [
          [
            "curve",
            {
              points: [
                [0, 1],
                [0, 2],
              ],
            },
          ],
        ],
        [],
      ),
    /曲线/,
  );
});
test("滚动命令可读取新行 ID，切换模式只显示有关参数", async () => {
  const flow = graph(
    [
      ["push", { itemId: "首条" }],
      ["scroll", { destination: "列表项 ID", listId: "queue" }],
    ],
    [
      [0, 1],
      [0, 1, "rowId", "itemId"],
    ],
  );
  const events = [];
  const state = await run(flow, empty(), (...args) => events.push(args));
  assert.deepEqual(events, [
    [
      "scroll",
      { id: "queue", target: "列表项 ID", position: "首条", speed: 0 },
    ],
  ]);
  await assert.rejects(run(flow, state), /重复/);
  assert.deepEqual(inputFields("scroll", { destination: "底部" }), [
    "listId",
    "destination",
    "speed",
  ]);
  assert.ok(inputFields("scroll", { destination: "像素" }).includes("pixels"));
});
test("两种自动模式并行启用时依序到底、到顶、停留并返回，手动命令抢占", () => {
  const el = {
    scrollHeight: 300,
    clientHeight: 100,
    scrollTop: 45,
    children: [{ dataset: { rowId: "编号" }, offsetTop: 90 }],
  };
  const jobs = new Map();
  let i = 0;
  function add(fn) {
    jobs.set(++i, fn);
    return i;
  }
  const remove = (k) => jobs.delete(k);
  const clock = {
    requestAnimationFrame: add,
    cancelAnimationFrame: remove,
    setTimeout: add,
    clearTimeout: remove,
    setInterval: add,
    clearInterval: remove,
  };
  function tick(t) {
    const [k, fn] = jobs.entries().next().value;
    jobs.delete(k);
    fn(t);
  }
  const api = controller(
    el,
    {
      id: "q",
      followMode: "列表变化时",
      browseMode: "列表变化时",
      browseSpeed: 100,
    },
    clock,
  );
  api.changed();
  tick(0);
  assert.equal(el.scrollTop, 200);
  tick(0);
  tick(1000);
  assert.equal(el.scrollTop, 100);
  tick(2000);
  assert.equal(el.scrollTop, 0);
  tick();
  tick(3000);
  tick(5000);
  assert.equal(el.scrollTop, 200);
  api.changed();
  api.command({ id: "q", target: "列表项 ID", position: "编号" });
  tick(5100);
  assert.equal(el.scrollTop, 90);
  assert.equal(targetOffset(el, "像素", 999), 200);
  assert.equal(targetOffset(el, "列表项 ID", "不存在"), null);
  api.dispose();
  assert.equal(jobs.size, 0);
});
test("单次计时、重复触发和每日时间校验", (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "Date"], now: 1000 });
  for (const [timerMode, count] of [
    ["仅一次", 1],
    ["重复", 3],
  ]) {
    const log = [];
    const stop = modules.triggers.timer.bind({
      d: { timerMode, ms: "500" },
      expr: Number,
      state: {},
      emit: (v) => log.push(v),
    });
    for (let i = 0; i < 3; i++) t.mock.timers.tick(500);
    stop();
    assert.equal(log.length, count);
  }
  assert.throws(
    () => graph([["event", { event: "daily", atTime: "25:00" }]], []),
    /定点时间/,
  );
});
test("列表变化延迟从最后一次变化计算，固定间隔独立触发，销毁后停止", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const el = {
    scrollHeight: 300,
    clientHeight: 100,
    scrollTop: 50,
    children: [],
  };
  const clock = {
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    requestAnimationFrame: (fn) => setTimeout(() => fn(0), 1),
    cancelAnimationFrame: clearTimeout,
  };
  const api = controller(
    el,
    {
      followMode: "变化后延迟",
      followDelay: 200,
      browseMode: "固定间隔",
      browseInterval: 1000,
      browsePause: 200,
    },
    clock,
  );
  api.changed();
  t.mock.timers.tick(100);
  api.changed();
  t.mock.timers.tick(150);
  assert.equal(el.scrollTop, 50);
  t.mock.timers.tick(50);
  t.mock.timers.tick(1);
  assert.equal(el.scrollTop, 200);
  el.scrollTop = 0;
  t.mock.timers.tick(699);
  t.mock.timers.tick(1);
  api.dispose();
  t.mock.timers.tick(2000);
  assert.equal(el.scrollTop, 0);
});
test("每天在本地指定时间执行并支持解除绑定", (t) => {
  t.mock.timers.enable({
    apis: ["Date", "setTimeout"],
    now: new Date(2026, 0, 16, 10, 29, 59).getTime(),
  });
  let count = 0;
  const stop = modules.triggers.daily.bind({
    d: { atTime: "10:30" },
    emit: () => count++,
  });
  t.mock.timers.tick(999);
  assert.equal(count, 0);
  t.mock.timers.tick(1);
  assert.equal(count, 1);
  t.mock.timers.tick(86400000);
  assert.equal(count, 2);
  stop();
  t.mock.timers.tick(86400000);
  assert.equal(count, 2);
});
