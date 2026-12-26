const fields = {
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
export function inventory(config, state) {
  const all = {
    v: new Set(Object.keys(state.v)),
    local: new Set(),
    lists: new Set(Object.keys(state.lists)),
    widget: new Set(config.widgets.map((w) => w.id)),
  };
  for (const f of config.flows)
    for (const n of f.nodes) {
      const k = targets[n.type],
        name = n.data.name;
      if (k && typeof name === "string" && name && !name.includes("{{"))
        all[k].add(name);
    }
  for (const w of config.widgets)
    if (w.kind === "列表" && w.list) all.lists.add(w.list);
  return { ...all, last: state.last };
}
const devices = {
  "device.levels[0]": "通道 A 目标",
  "device.levels[1]": "通道 B 目标",
  "device.cap": "授权上限",
  "device.until": "授权截止时间",
  "device.slots.length": "设备数量",
  now: "当前时间戳",
  index: "序号",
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
  const s = path.trim().replace(/\s*\|\|\s*0$/, "");
  if (Object.hasOwn(devices, s)) return devices[s];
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
  if (rows)
    add("当前行", [
      item("index"),
      ...[...new Set([...Object.keys(row), ...all.local])].map((k) =>
        item(keyPath("row", k)),
      ),
    ]);
  add(
    display ? "最近事件" : "事件",
    Object.keys(fields).map((k) => item("e." + k)),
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
  add(
    "设备与时间",
    Object.keys(devices)
      .filter((k) => k !== "index")
      .map(item),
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
const refs =
  /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|(?<![\p{L}\p{N}_$])(?:(?:e|v|local|row|lists|device)(?:\.[\p{L}_$][\p{L}\p{N}_$]*|\[(?:\d+|"(?:[^"\\]|\\.)*")\])+|(?:now|index)\b)/gu;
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
    result.push({ raw, label: formatLabel(path), kind: "value" });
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
