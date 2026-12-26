import { manualButtons } from "./public/schema.js";
import jsep from "jsep";
import {
  spec,
  validEdge,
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
  device: {},
  devices: { dg: {} },
});
export function engine(state, output, journal) {
  const gates = new Map();
  return async function run(f, start, e, signal) {
    const c = { e, ...state, local: {}, now: Date.now() },
      nodes = new Map(f.nodes.map((n) => [n.id, n]));
    let current = start,
      cache = new Map(),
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
      if (stack.has(src.id)) throw Error("数据连线循环");
      if (cache.has(src.id)) return cache.get(src.id);
      stack.add(src.id);
      const d = src.data,
        get = (k) => input(src, k),
        name = render(d.name, c);
      let x;
      switch (src.type) {
        case "get":
          x = read(c.v, name) ?? 0;
          break;
        case "length":
          x = read(c.lists, name)?.length ?? 0;
          break;
        case "field":
          x = expr(d.path, c);
          break;
        case "literal":
          x = get("value");
          break;
        case "math":
          x = call(binary, d.op, get("a"), get("b"));
          break;
        case "choose":
          x = get("condition") ? get("a") : get("b");
          break;
        case "fn":
          x =
            d.func === "random"
              ? Math.random()
              : call(funcs, d.func, get("value"));
          break;
        default:
          throw Error("无效数据源");
      }
      journal?.trace("node.calculate", {
        id: src.id,
        kind: src.type,
        operator: d.op || d.func,
      });
      cache.set(src.id, x);
      stack.delete(src.id);
      return x;
    }
    const seen = new Set();
    while (current && !signal.aborted) {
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
      switch (n.type) {
        case "branch":
          branch(get("condition"));
          break;
        case "chance":
          branch(Math.random() * 100 < get("percent"));
          break;
        case "gate": {
          const pass = Date.now() >= (gates.get(name) || 0);
          if (pass) {
            if (gates.size >= 4096) gates.delete(gates.keys().next().value);
            gates.set(name, Date.now() + check(Number(get("ms"))));
          }
          branch(pass);
          break;
        }
        case "delay":
          await output(
            "delay",
            Math.min(60000, Math.max(0, check(+get("ms")))),
            signal,
          );
          break;
        case "add":
        case "local":
        case "set": {
          const target = n.type === "local" ? c.local : c.v;
          const v =
            n.type === "add"
              ? check(Number(read(target, name) ?? 0) + Number(get("value")))
              : get("value");
          if (!["string", "number", "boolean"].includes(typeof v))
            throw Error("变量需为文本、数字或布尔值");
          target[name] = check(v);
          break;
        }
        case "push": {
          const list = read(c.lists, name) || [];
          list.push({
            text: check(String(get("template"))),
            user: e.user,
            uid: e.uid,
            avatar: e.avatar,
            giftImage: e.giftImage,
            count: e.count,
            price: e.price,
            gift: e.gift,
            time: c.now,
            ...c.local,
          });
          c.lists[name] = list.slice(
            -Math.max(1, Math.min(500, check(Math.floor(get("limit"))))),
          );
          break;
        }
        case "shift": {
          const a = read(c.lists, name) || [];
          if (d.method === "清空") a.length = 0;
          else if (d.method === "移除尾行") a.pop();
          else if (d.method === "反转") a.reverse();
          else a.shift();
          break;
        }
        case "show":
          c.visible[name] = !!get("condition");
          break;
        case "label":
          c.labels[name] = check(String(get("template")));
          break;
        case "log":
          output("log", String(get("template")));
          break;
        case "device": {
          const op = { family: d.family, action: d.action };
          for (const field of inputFields(n.type, d).slice(2))
            op[field] = ["value", "ms"].includes(field)
              ? Number(get(field))
              : d[field];
          output("device", op);
          if (d.action === "急停") return;
          break;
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
  };
}
