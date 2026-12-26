export const peripherals = {
  dg: {
    label: "DG-LAB",
    group: "DG-LAB 设备",
    events: ["device", "feedback", "strength"],
    actions: {
      波形: ["channel", "wave", "ms"],
      增加: ["channel", "value", "ms"],
      减少: ["channel", "value", "ms"],
      设置: ["channel", "value", "ms"],
      临时: ["channel", "value", "ms"],
      清除: ["channel"],
      归零: ["channel"],
      急停: [],
    },
  },
};
export const operatorNames = {
  "+": "加法",
  "-": "减法",
  "*": "乘法",
  "/": "除法",
  "%": "取余数",
  "**": "乘方",
  "==": "等于",
  "!=": "不等于",
  ">": "大于",
  ">=": "大于或等于",
  "<": "小于",
  "<=": "小于或等于",
  "&&": "同时满足",
  "||": "满足任一条件",
  包含: "包含文本",
  开头: "以此开头",
  结尾: "以此结尾",
  min: "取较小值",
  max: "取较大值",
  拼接: "拼接文本",
};
export const functionNames = {
  round: "四舍五入",
  abs: "绝对值",
  floor: "向下取整",
  ceil: "向上取整",
  sqrt: "平方根",
  len: "获取长度",
  lower: "转小写",
  upper: "转大写",
  num: "转为数值",
  str: "转为文本",
  not: "逻辑取反",
  random: "随机小数",
};
export const hints = {
  event:
    "选择事件大类和具体事件。收到事件时，从执行端口启动蓝图，蓝色端口提供对应数据。",
  field: "选择事件字段或变量，将读取的值送到结果端口。",
  get: "按名称读取全局变量，未设置时返回零。",
  length: "统计指定列表当前有多少行，输出数字。",
  literal: "输入常量或组合变量与运算。结果可连接到多个数据输入。",
  math: "选择中文运算方式，按左值和右值的顺序计算，比较结果为真或假。",
  fn: "对输入值应用所选函数。随机小数无需输入，范围为零到一，不含一。",
  choose: "根据条件返回两个输入值中的一个，不改变执行顺序。",
  branch: "根据条件成立与否，分别走“是”或“否”的执行线。",
  gate: "同名冷却共享计时。冷却结束走“是”，否则走“否”。",
  chance: "按百分比随机分支，例如输入 25 代表四分之一概率走“是”。",
  delay: "暂停当前执行，单位毫秒，最多等待 60 秒，其他蓝图不受影响。",
  set: "把数值、文本或图片地址写入全局变量，重启后保留。",
  add: "将输入数值加到全局变量，负数会扣减。",
  local: "变量只在本次执行中有效，列表入队时会一同保存。",
  push: "把内容和当前用户信息加入列表尾部，超出最大行数时移除最早记录。",
  shift: "选择列表后移除首行、尾行，反转顺序或清空。",
  show: "条件为真时显示指定组件，为假时隐藏。",
  label: "按组件名称覆盖文字或图片来源，展示页同步刷新。",
  log: "将内容写入运行台和本地日志，请勿输出登录凭据。",
  device:
    "选择外设与操作。普通控制需要先在外设页授权；急停会归零并锁定当前设备，结束这条执行线。",
};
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
  feedback: "DG-LAB 按键",
  strength: "DG-LAB 通道状态",
  device: "DG-LAB 设备变化",
  timer: "定时器",
  key: "快捷键",
  manual: "手动按钮",
  raw: "原始命令",
  any: "全部直播事件",
};

export const eventGroups = {
  直播消息: ["chat", "sc", "scDelete"],
  礼物与大航海: ["gift", "guard"],
  观众互动: ["enter", "follow", "like", "share"],
  直播状态: ["live", "end", "popularity"],
  ...Object.fromEntries(
    Object.values(peripherals).map((d) => [d.group, d.events]),
  ),
  本地控制: ["key", "timer", "manual"],
  通用事件: ["raw", "any"],
};
export const groupFor = (key) =>
  Object.keys(eventGroups).find((g) => eventGroups[g].includes(key)) ||
  "直播消息";
const viewer = ["user", "uid", "avatar"];
const outputs = {
  chat: [...viewer, "text", "medal", "guardLevel"],
  sc: [...viewer, "text", "price", "messageId", "duration"],
  scDelete: ["ids"],
  gift: [...viewer, "gift", "giftImage", "count", "price", "giftId"],
  guard: [...viewer, "guardLevel", "count", "price"],
  enter: viewer,
  follow: viewer,
  share: viewer,
  like: [...viewer, "count"],
  live: ["room", "time"],
  end: ["room", "time"],
  popularity: ["value"],
  device: ["cmd", "text", "connected", "deviceCount"],
  feedback: ["value"],
  strength: ["a", "b", "maxA", "maxB", "power"],
  key: ["key"],
  timer: ["time", "interval"],
  manual: ["value"],
  raw: ["cmd", "raw"],
  any: ["type", "cmd", "raw"],
};
export const eventPorts = (key) => ["next", ...(outputs[key] || [])];
export const portNames = {
  avatar: "用户头像",
  giftImage: "礼物图片",
  giftId: "礼物编号",
  medal: "勋章等级",
  guardLevel: "大航海等级",
  messageId: "留言编号",
  duration: "持续秒数",
  ids: "撤回编号列表",
  room: "房间号",
  time: "时间戳",
  key: "快捷键",
  interval: "间隔毫秒",
  a: "A 通道强度",
  b: "B 通道强度",
  maxA: "A 通道上限",
  maxB: "B 通道上限",
  power: "电量",
  connected: "连接状态",
  deviceCount: "设备数",
};
export const legacyPorts = [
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
];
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
    ["next", ...new Set([...legacyPorts, ...Object.values(outputs).flat()])],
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
  device: [
    "设备",
    2,
    {
      family: "dg",
      action: "波形",
      channel: "A",
      value: "0",
      ms: "1000",
      wave: "BUBBLE",
    },
    ["next"],
  ],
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
export function inputFields(type, d) {
  if (type === "device")
    return [
      "family",
      "action",
      ...(peripherals[d.family]?.actions[d.action] || []),
    ];
  if (type === "fn" && d.func === "random") return ["func"];
  if (type === "event")
    return [
      "event",
      ...({
        manual: ["buttonName"],
        timer: ["ms"],
        key: ["scope", "key"],
        raw: ["cmd"],
      }[d.event] || []),
    ];
  return Object.keys(spec[type][2]);
}
export function outputFields(type, d) {
  if (type === "event") return eventPorts(d.event);
  if (type === "device" && d.action === "急停") return [];
  return spec[type][3];
}
export function migrate(config) {
  const used = new Set();
  for (const f of config.flows) {
    if (typeof f.flowId !== "string" || !f.flowId || used.has(f.flowId))
      f.flowId = crypto.randomUUID();
    used.add(f.flowId);
    for (const n of f.nodes) {
      if (isManual(n)) {
        n.data.buttonId ||= crypto.randomUUID();
        n.data.buttonName ??= f.name;
      }
      if (n.type === "dg" || n.type === "stop") {
        const stop = n.type === "stop";
        n.type = "device";
        n.data = {
          ...spec.device[2],
          ...n.data,
          family: "dg",
          ...(stop ? { action: "急停" } : {}),
        };
      }
      if (n.type === "event" && n.data.event === "key" && !n.data.scope)
        n.data.scope = "global";
    }
    const extra = new Map();
    for (const l of f.edges) {
      const src = f.nodes.find((n) => n.id === l.source);
      if (
        src?.type !== "event" ||
        eventPorts(src.data.event).includes(l.sourceHandle) ||
        !legacyPorts.includes(l.sourceHandle)
      )
        continue;
      const path = "e." + l.sourceHandle;
      if (!extra.has(path)) {
        let id = "field-" + l.id;
        while (f.nodes.some((n) => n.id === id)) id += "_";
        extra.set(path, id);
        f.nodes.push({
          id,
          type: "field",
          data: { path },
          position: { x: src.position.x, y: src.position.y - 150 * extra.size },
        });
      }
      l.source = extra.get(path);
      l.sourceHandle = "out";
    }
    f.edges = f.edges.filter((l) => {
      const dst = f.nodes.find((n) => n.id === l.target);
      return (
        !dst ||
        !["fn", "device"].includes(dst.type) ||
        l.targetHandle === "in" ||
        inputFields(dst.type, dst.data).includes(l.targetHandle)
      );
    });
  }
  return config;
}
export function validEdge(nodes, l) {
  const src = nodes.find((n) => n.id === l.source),
    dst = nodes.find((n) => n.id === l.target);
  if (
    !src ||
    !dst ||
    src === dst ||
    !outputFields(src.type, src.data).includes(l.sourceHandle)
  )
    return false;

  return flowPorts.includes(l.sourceHandle)
    ? l.targetHandle === "in" && dst.type !== "event" && !isPure(dst.type)
    : sockets.includes(l.targetHandle) &&
        dst.type !== "event" &&
        inputFields(dst.type, dst.data).includes(l.targetHandle);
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
// Reverse traversal also covers branches, delays and cyclic graphs.
export function emergencySources(flow) {
  const parents = new Map(),
    seen = new Set();
  for (const edge of flow.edges)
    if (edge.targetHandle === "in") {
      if (!parents.has(edge.target)) parents.set(edge.target, []);
      parents.get(edge.target).push(edge.source);
    }
  for (const n of flow.nodes)
    if (n.type === "device" && n.data.action === "急停") seen.add(n.id);
  for (const id of seen)
    for (const prev of parents.get(id) || []) seen.add(prev);
  return seen;
}

export const isManual = (n) => n.type === "event" && n.data.event === "manual";
export function manualButtons(config) {
  return config.flows.flatMap((f) =>
    f.nodes.filter(isManual).map((n) => ({
      id: n.data.buttonId,
      name: n.data.buttonName?.trim() || f.name,
      flow: f.name,
      enabled: f.enabled,
      node: n,
    })),
  );
}
