export const modules = Object.fromEntries(
  ["devices", "logic", "outputs", "triggers", "platforms", "widgets"].map(
    (k) => [k, Object.create(null)],
  ),
);
export const peripherals = modules.devices;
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
export const hints = { event: "选择事件大类与具体事件，从执行端口启动蓝图。" };
export const events = {},
  eventGroups = {},
  outputs = {};
export const groupFor = (key) =>
  Object.keys(eventGroups).find((g) => eventGroups[g].includes(key)) ||
  "直播消息";
export function platformFor(event, selected) {
  const t = modules.triggers[event];
  return t?.source === "live" ? selected || t.platform || "bili" : "";
}
export function supports(platform, event) {
  const t = modules.triggers[event],
    p = modules.platforms[platform];
  if (t?.source !== "live") return !!t && !platform;
  return (
    !!p &&
    (!t.platform || t.platform === platform) &&
    (!p.liveEvents || p.liveEvents.includes(event))
  );
}
export function sourceChoices() {
  return Object.fromEntries([
    ...Object.values(modules.platforms).map((p) => [p.id, p.label]),
    ["", "本地与外设"],
  ]);
}
export function groupsFor(platform) {
  return Object.fromEntries(
    Object.entries(eventGroups)
      .map(([g, list]) => [g, list.filter((k) => supports(platform, k))])
      .filter(([, list]) => list.length),
  );
}
export function eventPorts(key, platform) {
  const id = platformFor(key, platform);
  const fields =
    modules.platforms[id]?.eventFields?.[key] || outputs[key] || [];
  return [
    "next",
    ...new Set([...fields, ...(id ? ["platform", "platformName"] : [])]),
  ];
}
export function sourceMatches(d, e) {
  const t = modules.triggers[d.event];
  if (!t) return false;
  if (t.source === "live")
    return (
      !!e.platform &&
      e.platform === platformFor(d.event, d.platform) &&
      supports(e.platform, d.event)
    );
  return !e.platform && (!t.family || t.family === e.family);
}
export function normalizeEvent(e) {
  if (!e.platform) return e;
  const platformName = modules.platforms[e.platform]?.label;
  if (!platformName) throw Error("直播平台未加载");
  return { ...e, platformName };
}
export function rememberEvent(state, e) {
  state.last = e;
  if (e.platform) (state.streams ??= {})[e.platform] = e;
}
export const portNames = {
  platform: "平台编号",
  platformName: "直播平台",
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
};
export function install(category, p) {
  const { id, label, fields = {}, ports = [] } = p;
  modules[category][id] = p;
  if (category === "triggers") {
    events[id] = label;
    (eventGroups[p.group || "扩展事件"] ??= []).push(id);
    outputs[id] = ports;
    Object.assign(portNames, p.portNames);
  } else if (["logic", "outputs"].includes(category)) {
    spec[id] = [label, category === "logic" ? 1 : 2, p.defaults || {}, ports];
    hints[id] = p.hint || label;
  }
}
export const flowPorts = ["next", "yes", "no", "body"];
export const isPure = (k) => spec[k]?.[3].includes("out");
export function hasSocket(type, d, k) {
  const plugin =
    type === "device"
      ? peripherals[d.family]
      : modules.logic[type] || modules.outputs[type];
  const field = plugin?.fields?.[k];
  return type !== "event" && (field ? !!field.socket : sockets.includes(k));
}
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
export function obsoleteDevice(type, d) {
  return (
    type === "device" &&
    d.family === "dg" &&
    d.dgVersion !== 2 &&
    !["急停", "归零", "清除"].includes(d.action)
  );
}
export function inputFields(type, d) {
  if (type === "device")
    return [
      "family",
      "action",
      ...(peripherals[d.family]?.actions[d.action] || []),
    ];
  if (type === "scroll")
    return [
      "listId",
      "destination",
      ...(d.destination === "像素"
        ? ["pixels"]
        : d.destination === "列表项 ID"
          ? ["itemId"]
          : []),
      "speed",
    ];
  if (type === "fn" && d.func === "random") return ["func"];
  if (type === "event")
    return ["event", ...(modules.triggers[d.event]?.fields || [])];
  return Object.keys(spec[type]?.[2] || {});
}
export function outputFields(type, d) {
  if (type === "event") return eventPorts(d.event, d.platform);
  if (type === "device" && d.action === "急停") return [];
  return spec[type]?.[3] || [];
}
export function migrate(config) {
  const used = new Set();
  for (const f of config.flows) {
    if (typeof f.flowId !== "string" || !f.flowId || used.has(f.flowId))
      f.flowId = crypto.randomUUID();
    used.add(f.flowId);
    for (const n of f.nodes) {
      if (
        n.type === "event" &&
        modules.triggers[n.data.event]?.source === "live"
      )
        n.data.platform = platformFor(n.data.event, n.data.platform);
      if (isManual(n)) {
        n.data.buttonId ||= crypto.randomUUID();
        n.data.buttonName ??= f.name;
      }
      if (n.type === "dg" || n.type === "stop") {
        const stop = n.type === "stop";
        n.type = "device";
        n.data = {
          ...spec.device?.[2],
          ...n.data,
          family: "dg",
          dgVersion: 1,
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
        !modules.triggers[src.data.event] ||
        eventPorts(src.data.event, src.data.platform).includes(
          l.sourceHandle,
        ) ||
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
        (dst.type === "device" && !peripherals[dst.data.family]) ||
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
    : hasSocket(dst.type, dst.data, l.targetHandle) &&
        dst.type !== "event" &&
        inputFields(dst.type, dst.data).includes(l.targetHandle);
}
export function example() {
  const nodes = [
    ["event", 30, 80, { event: "chat", platform: "bili" }],
    ["math", 310, 360, { op: "包含", b: '"排队"' }],
    ["branch", 600, 80, {}],
    ["push", 890, 50, {}],
    ["add", 1190, 50, { name: "total" }],
  ].map(([type, x, y, d], i) => ({
    type,
    id: String(i),
    position: { x, y },
    data: { ...spec[type]?.[2], ...d },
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
let defaultFlows;
export const initial = {
  get flows() {
    return (defaultFlows ??= [example()]);
  },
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
