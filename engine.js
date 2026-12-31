import { manualButtons, platformFor, supports } from "./public/schema.js";
import jsep from "jsep";
import {
  spec,
  modules,
  validEdge,
  obsoleteDevice,
  flowPorts,
  inputFields,
  peripherals,
} from "./public/schema.js";
const bad = (k) =>
  ["constructor", "prototype", "__proto__"].includes(String(k));
function read(o, k) {
  return o != null && !bad(k) && Object.hasOwn(o, k) ? o[k] : undefined;
}
export const funcs = {
  min: Math.min,
  max: Math.max,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  abs: Math.abs,
  sqrt: Math.sqrt,
  random: Math.random,
  clamp: (x, a, b) => Math.max(a, Math.min(x, b)),
  len: (x) => x?.length ?? 0,
  num: Number,
  str: String,
  lower: (x) => String(x).toLowerCase(),
  upper: (x) => String(x).toUpperCase(),
  contains: (x, y) => String(x).includes(y),
  starts: (x, y) => String(x).startsWith(y),
  ends: (x, y) => String(x).endsWith(y),
  split: (x, s) => String(x).split(s),
  not: (x) => !x,
};
const binary = {
  "+": (a, b) => a + b,
  "-": (a, b) => a - b,
  "*": (a, b) => a * b,
  "/": (a, b) => a / b,
  "%": (a, b) => a % b,
  "**": (a, b) => a ** b,
  "==": (a, b) => a == b,
  "!=": (a, b) => a != b,
  "===": (a, b) => a === b,
  "!==": (a, b) => a !== b,
  ">": (a, b) => a > b,
  "<": (a, b) => a < b,
  ">=": (a, b) => a >= b,
  "<=": (a, b) => a <= b,
  "&&": (a, b) => a && b,
  "||": (a, b) => a || b,
  包含: funcs.contains,
  开头: funcs.starts,
  结尾: funcs.ends,
  min: Math.min,
  max: Math.max,
  拼接: (a, b) => String(a) + b,
};
function check(x) {
  if (
    (typeof x === "number" && !Number.isFinite(x)) ||
    (typeof x === "string" && x.length > 8192)
  )
    throw Error("无效数值或文本过长");
  return x;
}
function call(map, k, ...args) {
  const f = read(map, k);
  if (!f) throw Error("未知操作 " + k);
  return check(f(...args));
}
export function expr(s, ctx) {
  if (typeof s !== "string") return s;
  if (s.length > 1024) throw Error("表达式过长");
  function calc(n) {
    switch (n.type) {
      case "Literal":
        return n.value;
      case "Identifier":
        if (/^image_[0-9a-f]{64}$/.test(n.name))
          return "/media/" + n.name.slice(6);
        return read(ctx, n.name);
      case "MemberExpression":
        return read(
          calc(n.object),
          n.computed ? calc(n.property) : n.property.name,
        );
      case "ConditionalExpression":
        return calc(n.test) ? calc(n.consequent) : calc(n.alternate);
      case "UnaryExpression":
        return call(
          { "!": funcs.not, "-": (x) => -x, "+": Number },
          n.operator,
          calc(n.argument),
        );
      case "BinaryExpression": {
        const a = calc(n.left);
        if ((n.operator === "&&" && !a) || (n.operator === "||" && a)) return a;
        return call(binary, n.operator, a, calc(n.right));
      }
      case "CallExpression":
        if (n.callee.type === "Identifier")
          return call(funcs, n.callee.name, ...n.arguments.map(calc));
    }
    throw Error("不支持的表达式");
  }
  return calc(jsep(s));
}
export function render(s, c) {
  return check(
    String(s).replace(/{{(.*?)}}/g, (_, x) => String(expr(x, c) ?? "")),
  );
}
export function validate(c) {
  if (
    !Array.isArray(c.flows) ||
    !c.flows.length ||
    !Array.isArray(c.widgets) ||
    c.flows.length > 100 ||
    c.widgets.length > 200 ||
    ![c.width, c.height].every((x) => Number.isInteger(x) && x > 0 && x <= 8192)
  )
    throw Error("画布或配置无效");
  if (
    new Set(c.widgets.map((w) => w.id)).size !== c.widgets.length ||
    c.widgets.some((w) => !w.id || bad(w.id) || w.w <= 0 || w.h <= 0)
  )
    throw Error("组件名称重复或尺寸无效");
  const buttons = manualButtons(c);
  if (
    buttons.some(
      (b) => typeof b.id !== "string" || !b.id || b.id.length > 128,
    ) ||
    new Set(buttons.map((b) => b.id)).size !== buttons.length
  )
    throw Error("手动按钮标识缺失或重复，请重新创建按钮");
  for (const f of c.flows) {
    if (
      f.nodes.length > 250 ||
      new Set(f.nodes.map((n) => n.id)).size !== f.nodes.length
    )
      throw Error("节点数量或编号无效");
    const used = new Set();
    for (const n of f.nodes) {
      if (
        !Object.hasOwn(spec, n.type) ||
        !Number.isFinite(n.position.x) ||
        !Number.isFinite(n.position.y)
      )
        throw Error("节点无效");
      if (
        n.type === "event" &&
        !supports(platformFor(n.data.event, n.data.platform), n.data.event)
      )
        throw Error("事件或所属直播平台未加载，请重新选择");
      if (n.type === "event")
        modules.triggers[n.data.event]?.validate?.(n.data);
      else modules.logic[n.type]?.validate?.(n.data);
      if (
        n.type === "device" &&
        (!Object.hasOwn(peripherals, n.data.family) ||
          !Object.hasOwn(peripherals[n.data.family].actions, n.data.action))
      )
        throw Error("设备或操作无效");
      if (
        n.type === "event" &&
        n.data.event === "key" &&
        (!/^(Ctrl\+)?(Alt\+)?(Shift\+)?(F(?:[1-9]|1[0-2])|[A-Z0-9])$/.test(
          n.data.key,
        ) ||
          (!n.data.key.includes("+") && !n.data.key.startsWith("F")))
      )
        throw Error("快捷键需要组合键或 F1–F12");
    }
    for (const l of f.edges) {
      const key = JSON.stringify(
        flowPorts.includes(l.sourceHandle)
          ? [l.source, l.sourceHandle]
          : [l.target, l.targetHandle],
      );
      if (!validEdge(f.nodes, l) || used.has(key))
        throw Error("端口不匹配或重复连接");
      used.add(key);
    }
  }
}
export const empty = () => ({
  v: {},
  lists: {},
  visible: {},
  labels: {},
  last: {},
  streams: {},
  device: {},
  devices: { dg: {} },
});
export function engine(state, output, journal, simulation = false) {
  const gates = new Map();
  return async function run(f, start, e, signal) {
    const c = { e, ...state, local: {}, now: Date.now() },
      nodes = new Map(f.nodes.map((n) => [n.id, n]));
    const values = new Map();
    let steps = 0,
      iterations = 0;
    let cache = new Map(),
      stack = new Set();
    function input(n, k) {
      const value = resolveInput(n, k);
      journal?.trace("node.input", {
        id: n.id,
        kind: n.type,
        port: k,
        value:
          typeof value === "string"
            ? { length: value.length }
            : typeof value === "object"
              ? typeof value
              : value,
      });
      return value;
    }
    function resolveInput(n, k) {
      const l = f.edges.find((l) => l.target === n.id && l.targetHandle === k);
      if (!l)
        return k === "template" ? render(n.data[k], c) : expr(n.data[k], c);
      const src = nodes.get(l.source);
      if (src.type === "event") return read(e, l.sourceHandle);
      if (!spec[src.type][3].includes("out"))
        return read(values.get(src.id), l.sourceHandle);
      if (stack.has(src.id)) throw Error("数据连线循环");
      if (cache.has(src.id)) return cache.get(src.id);
      stack.add(src.id);
      const d = src.data,
        get = (k) => input(src, k),
        name = render(d.name, c);
      const x = modules.logic[src.type].run({
        d,
        get,
        read,
        call,
        check,
        c,
        e,
        name,
        expr,
        binary,
        funcs,
      });
      journal?.trace("node.calculate", {
        id: src.id,
        kind: src.type,
        operator: d.op || d.func,
      });
      cache.set(src.id, x);
      stack.delete(src.id);
      return x;
    }
    return walk(start, new Set());
    async function walk(current, seen) {
      while (current && !signal.aborted) {
        if (++steps > (simulation ? 20000 : 1000000))
          throw Error("单次蓝图执行步数超限，请缩短循环或曲线");
        if (seen.has(current.id)) throw Error("执行线循环");
        seen.add(current.id);
        cache.clear();
        const n = current,
          d = n.data,
          get = (k) => input(n, k),
          name = render(d.name ?? "", c);
        if (
          bad(name) ||
          name.length > 128 ||
          (name &&
            !Object.hasOwn(state.v, name) &&
            Object.keys(state.v).length >= 2000) ||
          (n.type === "push" &&
            !Object.hasOwn(state.lists, name) &&
            Object.keys(state.lists).length >= 100)
        )
          throw Error("名称无效");
        const started = performance.now();
        journal?.trace("node.begin", { node: n.id, kind: n.type });
        if (spec[n.type][1] === 2)
          journal?.info("node.action", { id: n.id, kind: n.type });
        let port = "next";
        const branch = (b) => (port = b ? "yes" : "no");
        if (obsoleteDevice(n.type, d)) {
          journal?.info("node.obsolete", { id: n.id, family: d.family });
          output("log", "已跳过旧版 DG-LAB 节点，请新建并重新接线");
        } else if (n.type !== "event") {
          const plugin = modules.logic[n.type] || modules.outputs[n.type];
          const readInput = (key, field = plugin.fields?.[key]) => {
            if (
              f.edges.some((l) => l.target === n.id && l.targetHandle === key)
            )
              return get(key);
            if (field?.type === "template")
              return render(d[key] ?? field.default ?? "", c);
            if (
              field?.type === "number" ||
              field?.type === "expression" ||
              ["value", "ms"].includes(key)
            )
              return get(key);
            return d[key] ?? field?.default;
          };
          if (simulation && plugin.local) {
            output("simulation", plugin.label);
          } else {
            const bodyEdge = f.edges.find(
              (l) => l.source === n.id && l.sourceHandle === "body",
            );
            const publish = (data) => {
              values.set(n.id, data);
              cache.clear();
            };
            const body = async () => {
              if (++iterations > (simulation ? 10000 : 500000))
                throw Error("循环或曲线总次数超限");
              if (iterations % 100 === 0)
                await new Promise((resolve) => setImmediate(resolve));
              c.now = Date.now();
              if (bodyEdge)
                await walk(nodes.get(bodyEdge.target), new Set(seen));
              cache.clear();
            };
            const result = plugin.run({
              publish,
              body,
              simulation,
              n,
              d,
              c,
              e,
              get,
              name,
              read,
              check,
              call,
              expr,
              render,
              output,
              signal,
              branch,
              gates,
              peripherals,
              inputFields,
              readInput,
            });
            const next = result?.then ? await result : result;
            if (next === false) return;
            if (typeof next === "string") port = next;
          }
        }
        const edge = f.edges.find(
          (l) => l.source === n.id && l.sourceHandle === port,
        );
        journal?.trace("node.end", {
          node: n.id,
          kind: n.type,
          port,
          next: edge?.target,
          ms: +(performance.now() - started).toFixed(3),
        });
        current = nodes.get(edge?.target);
      }
    }
  };
}
