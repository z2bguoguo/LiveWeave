import {
  modules,
  eventPorts,
  supports,
  operatorNames,
  functionNames,
  portNames,
} from "./public/schema.js";
const fields = {
  ...portNames,
  user: "用户名",
  uid: "用户编号",
  text: "弹幕内容",
  gift: "礼物名称",
  count: "数量",
  price: "价格",
  type: "事件类型",
  cmd: "原始命令",
  value: "事件数值",
  key: "快捷键",
  a: "通道 A 强度",
  b: "通道 B 强度",
  maxA: "通道 A 上限",
  maxB: "通道 B 上限",
  raw: "原始数据",
  "raw.data": "原始事件数据",
  "raw.data.fans_medal_level": "粉丝勋章等级",
  "raw.data.guard_level": "大航海等级",
};
const row = {
  id: "列表项 ID",
  platform: "平台编号",
  platformName: "直播平台",
  avatar: "用户头像",
  giftImage: "礼物图片",
  text: "内容",
  user: "用户名",
  uid: "用户编号",
  price: "价格",
  count: "数量",
  gift: "礼物名称",
  time: "入队时间",
};
const prefix = { v: "全局", local: "局部", lists: "列表", row: "本行" };
const names = {
  total: "累计人次",
  queue: "队列",
  title: "标题",
  score: "积分",
  temp: "临时值",
};
const label = (k) =>
  Object.hasOwn(names, k) ? names[k] : String(k).replaceAll(".", " › ");
const keyPath = (scope, k) =>
  /^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(k)
    ? scope + "." + k
    : scope + "[" + JSON.stringify(k) + "]";
export const targets = {
  get: "v",
  set: "v",
  add: "v",
  local: "local",
  length: "lists",
  push: "lists",
  shift: "lists",
  show: "widget",
  label: "widget",
};
export function inventory(config, state, images = []) {
  const all = {
    v: new Set(Object.keys(state.v)),
    local: new Set(),
    lists: new Set(Object.keys(state.lists)),
    widget: new Set(config.widgets.map((w) => w.id)),
  };
  for (const f of config.flows)
    for (const n of f.nodes) {
      if (n.type === "loop" && n.data.counter)
        all.local.add(n.data.counter.trim());
      if (n.type === "curve")
        for (const key of ["曲线值", "曲线时间", "曲线帧"]) all.local.add(key);
      const k = targets[n.type],
        name = n.data.name;
      if (k && typeof name === "string" && name && !name.includes("{{"))
        all[k].add(name);
    }
  for (const w of config.widgets)
    if (w.kind === "列表" && w.list) all.lists.add(w.list);
  return { ...all, last: state.last, images };
}
const dgFields = [
  "a",
  "b",
  "maxA",
  "maxB",
  "power",
  "connected",
  "deviceCount",
  "feedback",
];
fields.feedback = "设备按键编号";
const devices = {
  "device.levels[0]": "通道 A 目标",
  "device.levels[1]": "通道 B 目标",
  "device.cap": "授权上限",
  "device.until": "授权截止时间（本次连接有效时为空）",
  "device.armed": "已授权",
  "device.bleSession": "蓝牙会话已授权",
  "device.slots.length": "设备数量",
};
const rawLabels = {
  room_id: "房间号",
  uname: "用户名",
  gift_id: "礼物编号",
  gift_name: "礼物名称",
  gift_num: "礼物数量",
  msg: "消息",
  timestamp: "时间戳",
  fans_medal_level: "粉丝勋章等级",
  guard_level: "大航海等级",
  open_id: "用户标识",
  uid: "用户编号",
  price: "价格",
  num: "数量",
};
export function variableLabel(path) {
  if (/^image_[0-9a-f]{64}$/.test(path)) return "上传图片";
  const s = path.trim().replace(/\s*\|\|\s*0$/, "");
  if (s === "now") return "当前时间戳";
  if (s === "index") return "序号";
  const [, id, prop] = s.split(".");
  if (s.startsWith("streams."))
    return (
      (modules.platforms[id]?.label || id) +
      " · " +
      (fields[prop] || portNames[prop] || prop)
    );
  if (s.startsWith("devices.") && modules.devices[id]?.variables?.[prop])
    return (
      modules.devices[id].label + " · " + modules.devices[id].variables[prop]
    );
  if (
    s.startsWith("e.") &&
    !dgFields.includes(id) &&
    portNames[id] &&
    !fields[id]
  )
    return portNames[id];
  const alias = s.replace(/^devices\.dg\./, "device.");
  if (Object.hasOwn(devices, alias)) return "DG-LAB · " + devices[alias];
  if (s.startsWith("e.") && dgFields.includes(s.slice(2)))
    return "DG-LAB · " + fields[s.slice(2)];
  if (Object.hasOwn(symbols, s)) return symbols[s];
  if (s.startsWith("e.") && Object.hasOwn(fields, s.slice(2)))
    return fields[s.slice(2)];
  if (s.startsWith("e.raw.data."))
    return (
      "原始 · " +
      (Object.hasOwn(rawLabels, s.slice(11))
        ? rawLabels[s.slice(11)]
        : label(s.slice(11)))
    );
  const m = s.match(
    /^(v|local|lists|row)(?:\.([^.[\s]+)|\["((?:[^"\\]|\\.)*)"\])(\.length)?$/u,
  );
  if (m) {
    let key = m[2] ?? m[3];
    if (m[3] != null)
      try {
        key = JSON.parse('"' + key + '"');
      } catch {}
    return (
      prefix[m[1]] +
      " · " +
      (m[1] === "row" && Object.hasOwn(row, key) ? row[key] : label(key)) +
      (m[4] ? "长度" : "")
    );
  }
  return s.replace(/^e\./, "事件 · ").replaceAll(".", " › ");
}
export function choices(all, { target, rows, display, mode }) {
  const groups = [];
  function add(name, items) {
    if (items.length) groups.push({ name, items });
  }
  const item = (path) => ({ label: variableLabel(path), path });
  if (target) {
    add(
      { v: "变量名", local: "局部名", lists: "列表名", widget: "组件名" }[
        target
      ],
      [...all[target]].map((key) => ({ label: label(key), name: key })),
    );
    if (mode === "reference") return groups;
  }
  add("图片", [
    item("e.avatar"),
    item("e.giftImage"),
    ...(rows ? [item("row.avatar"), item("row.giftImage")] : []),
    ...(all.images || []).map((im) => ({
      label: im.name,
      path: "image_" + im.id,
      src: "/media/" + im.id,
    })),
  ]);
  if (rows)
    add("当前行", [
      item("index"),
      ...[...new Set([...Object.keys(row), ...all.local])].map((k) =>
        item(keyPath("row", k)),
      ),
    ]);
  add(
    display ? "最近事件" : "事件",
    Object.keys(fields)
      .filter((k) => !dgFields.includes(k))
      .map((k) => item("e." + k)),
  );
  add(
    "全局变量",
    [...all.v].map((k) => item(keyPath("v", k))),
  );
  if (!display)
    add(
      "局部变量",
      [...all.local].map((k) => item(keyPath("local", k))),
    );
  add(
    "列表长度",
    [...all.lists].map((k) => item(keyPath("lists", k) + ".length")),
  );
  for (const p of Object.values(modules.platforms)) {
    const keys = Object.keys(modules.triggers)
      .filter((k) => supports(p.id, k))
      .flatMap((k) => eventPorts(k, p.id))
      .filter((k) => k !== "next");
    add(
      p.label + " · 最近事件",
      [...new Set(keys)].map((k) => item("streams." + p.id + "." + k)),
    );
  }
  add("DG-LAB 设备", [
    ...Object.keys(devices).map((k) =>
      item(k.replace("device.", "devices.dg.")),
    ),
    ...dgFields.map((k) => item("e." + k)),
  ]);
  for (const p of Object.values(modules.devices))
    if (p.variables)
      add(
        p.label,
        Object.keys(p.variables).map((k) => item("devices." + p.id + "." + k)),
      );
  for (const p of Object.values(modules.triggers))
    if (p.portNames)
      add(
        p.group + " · " + p.label,
        Object.keys(p.portNames).map((k) => item("e." + k)),
      );
  add("时间", [item("now")]);
  if (mode === "expression")
    add(
      "运算与判断",
      Object.keys(binaryNames).map((k) => ({ ...item(k), operator: true })),
    );
  const raw = all.last?.raw?.data;
  if (raw && typeof raw === "object")
    add(
      "原始字段",
      Object.keys(raw)
        .filter(
          (k) => /^\w+$/.test(k) && !Object.hasOwn(fields, "raw.data." + k),
        )
        .slice(0, 100)
        .map((k) => item("e.raw.data." + k)),
    );
  return groups;
}
// Preserve the on-disk representation so older blueprints still run unchanged.
const binaryNames = Object.fromEntries(
  Object.entries(operatorNames).filter(([k]) => /^[^a-z一-龥]/.test(k)),
);
const symbols = {
  ...operatorNames,
  ...functionNames,
  true: "真",
  false: "假",
  "===": "严格等于",
  "!==": "严格不等于",
  "!": "逻辑取反",
  "?": "成立时取",
  ":": "否则取",
  clamp: "限制范围",
  split: "拆分文本",
  contains: "包含文本",
  starts: "以此开头",
  ends: "以此结尾",
};
const refs =
  /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|(?<![\p{L}\p{N}_$])(?:(?:e|v|local|row|lists|device|devices|streams)(?:\.[\p{L}_$][\p{L}\p{N}_$]*|\[(?:\d+|"(?:[^"\\]|\\.)*")\])+|(?:now|index|image_[0-9a-f]{64})\b)|\b(?:true|false)\b|\b[a-z]+(?=\()|===|!==|==|!=|>=|<=|&&|\|\||\*\*|[+*/%><!?:-]/gu;
export function parts(value, mode) {
  const text = String(value ?? "");
  const result = [];
  if (!text) return result;
  if (mode === "reference" || (mode === "name" && !text.includes("{{")))
    return [{ raw: text, label: label(text), kind: "name" }];
  let start = 0;
  for (const match of text.matchAll(
    mode === "expression" ? refs : /{{(.*?)}}/g,
  )) {
    const raw = match[0];
    if (/^["']/.test(raw)) continue;
    if (start < match.index) result.push(text.slice(start, match.index));
    const path = match[1] ?? raw;
    result.push({
      raw,
      label: formatLabel(path),
      kind: Object.hasOwn(symbols, path) ? "operator" : "value",
    });
    start = match.index + raw.length;
  }
  if (start < text.length) result.push(text.slice(start));
  return result;
}
function formatLabel(path) {
  const s = path.trim();
  if (/\|\|\s*0$/.test(s) && !/[()]/.test(s)) return variableLabel(s);
  return s
    .replace(refs, (k) => (/^["']/.test(k) ? k : variableLabel(k)))
    .replaceAll(".", " › ");
}
