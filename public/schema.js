export const events = {
  chat: "弹幕",
  gift: "礼物",
  guard: "上舰",
  sc: "醒目留言",
  scDelete: "撤回留言",
  like: "点赞",
  enter: "进入房间",
  follow: "关注",
  share: "分享",
  live: "开播",
  end: "下播",
  popularity: "人气",
  feedback: "设备按键",
  strength: "通道状态",
  device: "设备变化",
  timer: "定时器",
  key: "快捷键",
  manual: "手动按钮",
  raw: "原始命令",
  any: "全部直播事件",
};
export const ops = [
  "+",
  "-",
  "*",
  "/",
  "%",
  "**",
  "==",
  "!=",
  ">",
  ">=",
  "<",
  "<=",
  "&&",
  "||",
  "包含",
  "开头",
  "结尾",
  "min",
  "max",
  "拼接",
];
export const spec = {
  event: [
    "事件触发器",
    0,
    {},
    [
      "next",
      "user",
      "uid",
      "text",
      "gift",
      "count",
      "price",
      "value",
      "type",
      "cmd",
      "raw",
    ],
  ],
  field: ["读取字段", 1, { path: "e.raw.data" }, ["out"]],
  get: ["读取变量", 1, { name: "score" }, ["out"]],
  length: ["列表长度", 1, { name: "queue" }, ["out"]],
  literal: ["常量 / 表达式", 1, { value: "1" }, ["out"]],
  math: ["运算 / 比较", 1, { a: "0", op: "+", b: "1" }, ["out"]],
  fn: ["函数", 1, { func: "round", value: "0" }, ["out"]],
  choose: ["选择值", 1, { condition: "true", a: "1", b: "0" }, ["out"]],
  branch: ["条件分支", 1, { condition: "e.count > 0" }, ["yes", "no"]],
  gate: ["冷却限制", 1, { name: "global", ms: "1000" }, ["yes", "no"]],
  chance: ["随机分支", 1, { percent: "50" }, ["yes", "no"]],
  delay: ["延时", 1, { ms: "500" }, ["next"]],
  set: ["写入变量", 2, { name: "score", value: "1" }, ["next"]],
  add: ["累加变量", 2, { name: "score", value: "1" }, ["next"]],
  local: ["本次局部变量", 2, { name: "temp", value: "1" }, ["next"]],
  push: [
    "列表入队",
    2,
    { name: "queue", template: "{{e.user}}  ·  {{e.text}}", limit: "10" },
    ["next"],
  ],
  shift: ["列表操作", 2, { name: "queue", method: "移除首行" }, ["next"]],
  show: ["组件显隐", 2, { name: "title", condition: "true" }, ["next"]],
  label: [
    "更新组件内容",
    2,
    { name: "title", template: "{{e.user}}" },
    ["next"],
  ],
  log: ["输出日志", 2, { template: "{{e.user}}  {{e.text}}" }, ["next"]],
  dg: [
    "DG-LAB 控制",
    2,
    { action: "波形", channel: "A", value: "0", ms: "1000", wave: "BUBBLE" },
    ["next"],
  ],
  stop: ["急停并锁定", 2, {}, []],
};
export const flowPorts = ["next", "yes", "no"];
export const isPure = (k) => spec[k][3].includes("out");
export const sockets = [
  "value",
  "a",
  "b",
  "condition",
  "ms",
  "percent",
  "limit",
  "template",
];
export function validEdge(nodes, l) {
  const src = nodes.find((n) => n.id === l.source),
    dst = nodes.find((n) => n.id === l.target);
  if (
    !src ||
    !dst ||
    src === dst ||
    !spec[src.type][3].includes(l.sourceHandle)
  )
    return false;
  return flowPorts.includes(l.sourceHandle)
    ? l.targetHandle === "in" && dst.type !== "event" && !isPure(dst.type)
    : sockets.includes(l.targetHandle) &&
        Object.hasOwn(spec[dst.type][2], l.targetHandle);
}
export function example() {
  const nodes = [
    ["event", 30, 80, { event: "chat" }],
    ["math", 310, 360, { op: "包含", b: '"排队"' }],
    ["branch", 600, 80, {}],
    ["push", 890, 50, {}],
    ["add", 1190, 50, { name: "total" }],
  ].map(([type, x, y, d], i) => ({
    type,
    id: String(i),
    position: { x, y },
    data: { ...spec[type][2], ...d },
  }));
  const edges = [
    [0, "text", 1, "a"],
    [1, "out", 2, "condition"],
    [0, "next", 2, "in"],
    [2, "yes", 3, "in"],
    [3, "next", 4, "in"],
  ].map(([a, sourceHandle, b, targetHandle], i) => ({
    id: "e" + i,
    source: String(a),
    target: String(b),
    sourceHandle,
    targetHandle,
  }));
  return { name: "弹幕排队", enabled: true, nodes, edges };
}
export const widget = {
  id: "title",
  kind: "文本",
  x: 48,
  y: 48,
  w: 470,
  h: 76,
  text: "互动队列     {{v.total || 0}} 人次",
  list: "queue",
  size: 30,
  color: "#ffffff",
  bg: "#161929",
  alpha: 88,
  radius: 18,
  padding: 16,
  font: "Microsoft YaHei",
  weight: 700,
  align: "left",
  max: 100,
  accent: "#34dbc8",
  gap: 10,
  opacity: 100,
  rotate: 0,
};
export const initial = {
  flows: [example()],
  width: 1920,
  height: 1080,
  background: "#000000",
  alpha: 0,
  widgets: [
    widget,
    {
      ...widget,
      id: "queue",
      kind: "列表",
      y: 136,
      h: 420,
      size: 24,
      weight: 500,
      text: "{{index}}    {{row.text}}",
      alpha: 72,
    },
  ],
};
