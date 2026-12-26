import { validEdge, isManual } from "./public/schema.js";
export const kinds = [
  "文本",
  "富文本",
  "图片",
  "列表",
  "进度条",
  "时钟",
  "矩形",
  "手动按钮",
];
export const clockPresets = [
  "时:分:秒",
  "时：分：秒",
  "时:分",
  "HH时mm分ss秒",
  "YYYY-MM-DD HH:mm:ss",
  "YYYY年MM月DD日 星期",
  "上午 hh:mm:ss",
];
export function clock(format, date = new Date()) {
  const two = (n) => String(n).padStart(2, "0"),
    h = date.getHours();
  const values = {
    YYYY: date.getFullYear(),
    MM: two(date.getMonth() + 1),
    DD: two(date.getDate()),
    星期: "星期" + "日一二三四五六"[date.getDay()],
    上午: h < 12 ? "上午" : "下午",
    hh: two(h % 12 || 12),
    HH: two(h),
    mm: two(date.getMinutes()),
    ss: two(date.getSeconds()),
  };
  const chinese = !/HH|hh|mm|ss/.test(format);
  return (format ?? clockPresets[0]).replace(
    /YYYY|MM|DD|星期|上午|HH|hh|mm|ss|时|分|秒/g,
    (t) =>
      values[t] ?? (chinese ? values[{ 时: "HH", 分: "mm", 秒: "ss" }[t]] : t),
  );
}
export function historyState(c) {
  return {
    c,
    stacks: [
      { past: [], future: [] },
      { past: [], future: [] },
    ],
  };
}
function snapshot(c, tab) {
  const { flows, ...design } = c;
  return tab === 0 ? { flows } : design;
}
export function historyChange(state, { tab, patch, action, group }) {
  const { c, stacks } = state;
  if (action === "reset") return historyState(patch);
  const { past, future } = stacks[tab];
  function result(next, prev, redo, key) {
    const copy = stacks.slice();
    copy[tab] = { past: prev, future: redo };
    return { c: next, stacks: copy, group: key };
  }
  if (action === "undo" || action === "redo") {
    const undo = action === "undo",
      items = undo ? past : future;
    if (!items.length) return state;
    const entry = snapshot(c, tab);
    return result(
      { ...c, ...items.at(-1) },
      undo ? past.slice(0, -1) : [...past, entry],
      undo ? [...future, entry] : future.slice(0, -1),
    );
  }
  const next = typeof patch === "function" ? patch(c) : patch;
  if (group === "meta" || next === c) return { ...state, c: next };
  return result(
    next,
    group && group === state.group
      ? past
      : [...past.slice(-79), snapshot(c, tab)],
    [],
    group,
  );
}
export function copyGraph(flow, nodes = flow.nodes.filter((n) => n.selected)) {
  const ids = new Set(nodes.map((n) => n.id));
  return {
    nodes,
    origin: flow.flowId ?? flow,
    edges: flow.edges.filter((e) => ids.has(e.source) && ids.has(e.target)),
    inputs: flow.edges.filter(
      (e) => ids.has(e.target) && !ids.has(e.source) && e.targetHandle !== "in",
    ),
  };
}
export function pasteGraph(flow, clip, step) {
  const fresh = () => crypto.randomUUID();
  const ids = new Map(clip.nodes.map((n) => [n.id, fresh()]));
  const nodes = clip.nodes.map((n) => {
    const data = structuredClone(n.data);
    if (data.buttonId) data.buttonId = fresh();
    if (isManual(n) && !clip.cut)
      data.buttonName = (data.buttonName || "按钮") + " 副本";
    return {
      id: ids.get(n.id),
      data,
      type: n.type,
      position: { x: n.position.x + (clip.dx ?? step), y: n.position.y + step },
      selected: true,
    };
  });
  const edges = clip.edges.map((e) => ({
    ...e,
    id: fresh(),
    source: ids.get(e.source),
    target: ids.get(e.target),
    selected: false,
  }));
  // External data outputs can fan out. Never take an execution output from the original.
  if (clip.origin === (flow.flowId ?? flow)) {
    const all = [...flow.nodes, ...nodes];
    for (const input of clip.inputs) {
      const edge = {
        ...input,
        id: fresh(),
        target: ids.get(input.target),
        selected: false,
      };
      if (validEdge(all, edge)) edges.push(edge);
    }
  }
  const clear = (n) => (n.selected ? { ...n, selected: false } : n);
  return {
    nodes: [...flow.nodes.map(clear), ...nodes],
    edges: [...flow.edges.map(clear), ...edges],
  };
}
