import { releases } from "./release-config.js";
import { CurveEditor } from "./curve.jsx";
import {
  views,
  NoticeLayer,
  PluginPanel,
  Resolution,
  SoundLibrary,
  effects,
} from "./studio.jsx";
import {
  modules,
  install,
  sourceChoices,
  groupsFor,
  platformFor,
} from "./public/schema.js";
import {
  clock,
  clockPresets,
  historyState,
  historyChange,
  copyGraph,
  pasteGraph,
} from "./editor.js";
import { fieldHelp, optionHelp } from "./help.js";
import { RichContent } from "./rich.jsx";
import { VariableInput, NodeMenu, Inventory, Floating } from "./picker.jsx";
import { inventory, targets } from "./variables.js";
import React, {
  useState as use,
  useEffect as effect,
  useRef as ref,
  useContext,
  createContext,
} from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import {
  ReactFlow,
  useUpdateNodeInternals,
  Controls,
  Background,
  Handle,
  Position,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  MarkerType,
} from "@xyflow/react";
import {
  Workflow,
  PanelsTopLeft,
  Radio,
  Activity,
  Plus,
  Save,
  Square,
  Play,
  Trash2,
  Copy,
  Download,
  Upload,
  Search,
  ChevronRight,
  Layers,
  Keyboard,
  FlaskConical,
  X,
  Maximize2,
  AudioLines,
  Settings2,
} from "lucide-react";
import "@xyflow/react/dist/style.css";
import "./theme.css";
import {
  spec,
  isManual,
  manualButtons,
  events,
  groupFor,
  eventPorts,
  portNames,
  emergencySources,
  inputFields,
  obsoleteDevice,
  outputFields,
  migrate,
  peripherals,
  hints,
  operatorNames,
  functionNames,
  widget,
  example,
  validEdge,
  flowPorts,
  hasSocket,
  isPure,
} from "./public/schema.js";
import { render, empty, validate } from "./engine.js";
import { createPanel as createDg } from "./plugins/devices/dg/panel.jsx";
import { createPanel as createBili } from "./plugins/platforms/bilibili/panel.jsx";
const $ = (id) => document.getElementById(id),
  uid = () => crypto.randomUUID(),
  ctx = createContext(null);
const json = (x) => JSON.stringify(x, null, 2);
const api = async (path, b = {}) => {
  const res = await fetch("/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(b),
  });
  const d = await res.json();
  if (!res.ok) throw Error(d.error || "请求失败");
  return d;
};
let toastTimer;
function toast(s) {
  const el = $("toast");
  if (!el) return;
  el.textContent = s;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 3800);
}
window.addEventListener("unhandledrejection", (e) => toast(e.reason.message));
const titles = {
  next: "执行",
  yes: "是",
  no: "否",
  user: "用户名",
  uid: "用户 ID",
  text: "文本",
  gift: "礼物名",
  price: "价格",
  count: "数量",
  value: "数值",
  type: "事件类型",
  cmd: "命令",
  raw: "原始数据",
  out: "结果",
  a: "左值",
  family: "外设",
  scope: "响应范围",
  b: "右值",
  condition: "条件",
  ms: "毫秒",
  name: "名称",
  action: "操作",
  channel: "通道",
  wave: "波形",
  func: "函数",
  method: "操作",
  template: "模板",
  limit: "行数限额",
  percent: "概率 %",
  op: "运算符",
  path: "字段路径",
  event: "具体事件",
  buttonName: "按钮名称",
  key: "快捷键",
};
const categories = ["事件触发器", "逻辑与运算", "执行输出"],
  colors = ["#ff846e", "#aa95ff", "#3dd5c5"],
  dataColor = "#78bafa";
const entries = (o) =>
  Array.isArray(o) ? o.map((k) => [k, k]) : Object.entries(o);
function Input({ value, on, options, ...rest }) {
  const p = {
    value: value ?? "",
    onChange: (e) =>
      on(rest.type === "number" ? +e.target.value : e.target.value),
    ...rest,
  };
  return options ? (
    <select {...p}>
      {entries(options).map(([k, v]) => (
        <option value={k} key={k}>
          {v}
        </option>
      ))}
    </select>
  ) : (
    <input {...p} />
  );
}
const field = (
  obj,
  set,
  k,
  label,
  options,
  type = typeof obj[k] === "number" ? "number" : "text",
) => (
  <label key={k}>
    {label}
    <Input
      value={obj[k]}
      on={(v) => set({ ...obj, [k]: v })}
      options={options}
      type={type}
    />
  </label>
);
function combo(e) {
  const k = e.code.replace(/^(Key|Digit)/, "");
  if (!/^(F[1-9]|F1[0-2]|[A-Z0-9])$/.test(k)) return;
  return [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", k]
    .filter(Boolean)
    .join("+");
}
function NodeSelect({ field, options, value, on, label }) {
  const anchor = ref(null),
    [open, toggle] = use(false),
    [hover, highlight] = use(null);
  const rows = entries(options).map(([id, v]) => ({
    id,
    name: v.label || v,
    help: optionHelp(field, id, v) || v.hint || v.label || v,
  }));
  const selected = rows.find((r) => r.id === value) || rows[0];
  const current = rows.find((r) => r.id === hover) || selected;
  const close = () => {
    toggle(false);
    highlight(null);
  };
  function show() {
    toggle(true);
    highlight(selected?.id);
  }
  function choose(id) {
    close();
    anchor.current?.focus({ preventScroll: true });
    on(id);
  }
  function keydown(e) {
    if (!["ArrowUp", "ArrowDown", "Escape", "Enter", " "].includes(e.key))
      return;
    e.stopPropagation();
    e.preventDefault();
    if (e.key === "Escape") return close();
    if (!open) return show();
    if (!current) return;
    if (e.key === "Enter" || e.key === " ") return choose(current.id);
    const idx = rows.indexOf(current);
    const next =
      rows[(idx + (e.key === "ArrowUp" ? -1 : 1) + rows.length) % rows.length];
    highlight(next.id);
    document
      .getElementById("node-option-" + next.id)
      ?.scrollIntoView({ block: "nearest" });
  }
  return (
    <>
      <button
        ref={anchor}
        className="nodeSelect nodrag nowheel nopan"
        role="combobox"
        aria-expanded={open}
        aria-label={label}
        aria-controls={open ? "node-options" : undefined}
        title={selected?.help}
        onKeyDown={keydown}
        onClick={() => (open ? close() : show())}
      >
        <span>{selected?.name}</span>⌄
      </button>
      {open && (
        <Floating kind="optionPanel" anchor={anchor} close={close}>
          <div role="listbox" id="node-options" aria-label={label}>
            {rows.map((r) => (
              <button
                type="button"
                role="option"
                id={"node-option-" + r.id}
                aria-selected={r.id === value}
                title={r.help}
                key={r.id}
                className={current === r ? "active" : ""}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => highlight(r.id)}
                onFocus={() => highlight(r.id)}
                onClick={() => choose(r.id)}
              >
                {r.name}
                {r.id === value && " ✓"}
              </button>
            ))}
          </div>
          <div role="tooltip">
            <b>{current?.name}</b>
            <div>{current?.help}</div>
          </div>
        </Floating>
      )}
    </>
  );
}
function Block({ id, type, data: d }) {
  const { edit, waves, flow, changeEvent } = useContext(ctx),
    [title, cat, fields, basePorts] = spec[type];
  const refreshHandles = useUpdateNodeInternals();
  const outputs = outputFields(type, d);
  const obsolete = obsoleteDevice(type, d);
  const group = groupFor(d.event);
  const platform = platformFor(d.event, d.platform),
    groups = groupsFor(platform);
  const sources = sourceChoices();
  if (platform && !sources[platform])
    sources[platform] = "未加载 · " + platform;
  const pageOnly =
    type === "event" && d.event === "key" && emergencySources(flow).has(id);
  const keys = inputFields(type, d).filter((k) => !pageOnly || k !== "scope");
  effect(() => {
    refreshHandles(id);
  }, [id, keys.join(","), outputs.join(","), refreshHandles]);
  const { sounds = [], widgets = [] } = useContext(Inventory);
  const plugin =
    type === "device"
      ? peripherals[d.family]
      : modules.outputs[type] || modules.logic[type];
  const fieldsFor =
    type === "event"
      ? modules.triggers[d.event]?.parameters || {}
      : plugin?.fields || {};
  const options = {
    event: Object.fromEntries((groups[group] || []).map((k) => [k, events[k]])),
    op: operatorNames,
    func: functionNames,
    family: Object.fromEntries(
      Object.entries(peripherals).map(([id, p]) => [id, p.label]),
    ),
    scope: { page: "仅管理页", global: "系统全局" },
    method: ["移除首行", "移除尾行", "反转", "清空"],
    action: Object.keys(peripherals[d.family]?.actions || {}),
    channel: ["A", "B"],
    wave: waves,
    soundId: {
      "": "请选择音效",
      ...Object.fromEntries(sounds.map((v) => [v.id, v.name])),
    },
    listId: {
      "": "请选择列表",
      ...Object.fromEntries(
        widgets.filter((v) => v.kind === "列表").map((v) => [v.id, v.id]),
      ),
    },
    noticeId: {
      "": "请选择弹窗",
      ...Object.fromEntries(
        widgets.filter((v) => v.kind === "通知弹窗").map((v) => [v.id, v.id]),
      ),
    },
    ...Object.fromEntries(
      Object.entries(fieldsFor)
        .filter(([k, f]) => f.options)
        .map(([k, f]) => [k, f.options]),
    ),
  };
  const port = (k, right = true) => {
    const exec = flowPorts.includes(k) || k === "in";
    return (
      <Handle
        title={fieldHelp(type, d, k, right)}
        id={k}
        type={right ? "source" : "target"}
        position={right ? Position.Right : Position.Left}
        className={exec ? "exec" : ""}
      />
    );
  };
  return (
    <div
      className="block"
      title={hints[type]}
      style={{
        "--tone": colors[cat],
        width: ["curve", "loop", "scroll", "push"].includes(type)
          ? 286
          : undefined,
      }}
    >
      <strong
        title={type === "event" ? optionHelp("event", d.event) : hints[type]}
      >
        {type !== "event" && !isPure(type) && port("in", false)}
        <i />
        {obsolete
          ? "DG-LAB · 已失效"
          : type === "event"
            ? events[d.event]
            : title}
        <small
          title={
            [
              "接收事件并启动执行线。",
              "处理输入数据或控制执行方向。",
              "按执行线顺序修改状态或发出指令。",
            ][cat]
          }
        >
          {["事件", "逻辑", "执行"][cat]}
        </small>
      </strong>
      {type === "event" && (
        <>
          <section title="指定直播平台。本地控制和外设单独分组，其他平台的同名事件不会触发。">
            事件来源
            <NodeSelect
              field="platform"
              label="事件来源"
              value={platform}
              options={sources}
              on={(v) => {
                const choices = Object.values(groupsFor(v)).flat();
                if (choices.length)
                  changeEvent(
                    id,
                    choices.includes(d.event) ? d.event : choices[0],
                    v,
                  );
              }}
            />
          </section>
          <section title={fieldHelp(type, d, "group")}>
            事件大类
            <NodeSelect
              field="group"
              label="事件大类"
              className="nodrag nowheel"
              value={group}
              on={(v) => changeEvent(id, groups[v][0], platform)}
              options={Object.keys(groups)}
            />
          </section>
        </>
      )}
      {obsolete && (
        <section style={{ color: "#ffb591" }}>
          旧节点已停用，请新建设备节点并重新接线。
        </section>
      )}
      {type === "device" &&
        d.family === "dg" &&
        !obsolete &&
        keys.includes("ms") && (
          <section title={fieldHelp(type, d, "ms")}>
            持续时间填 -1 可保持到同通道被接管
          </section>
        )}
      {pageOnly && (
        <section title="此快捷键的执行路径包含急停，不注册到 Windows 全局。">
          急停仅在管理页响应
        </section>
      )}
      {keys.map((k) => {
        const field = fieldsFor[k],
          caption = field?.label || titles[k] || k;
        if (obsolete)
          return (
            <section key={k}>
              {hasSocket(type, d, k) && port(k, false)}
              {caption}　{String(d[k] ?? "")}
            </section>
          );
        if (field?.type === "curve")
          return (
            <CurveEditor
              key={k}
              points={d.points}
              mode={d.interpolation}
              on={(points) => edit(id, { points })}
            />
          );
        const linked = flow.edges.some(
          (e) => e.target === id && e.targetHandle === k,
        );
        return (
          <section key={k} title={fieldHelp(type, d, k)}>
            {hasSocket(type, d, k) && port(k, false)}
            {k === "name" && targets[type]
              ? {
                  v: "变量名",
                  lists: "列表名",
                  widget: "组件名",
                  local: "局部名",
                }[targets[type]]
              : caption}
            {k === "key" ? (
              <input
                className="nodrag"
                value={d.key || ""}
                placeholder="点击后按组合键"
                readOnly
                onKeyDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (combo(e)) edit(id, { key: combo(e) });
                }}
              />
            ) : linked ? (
              <em
                title={
                  "使用上游数据，断开连线后可手动填写。" + fieldHelp(type, d, k)
                }
              >
                已连接
              </em>
            ) : !options[k] &&
              field?.type !== "text" &&
              (type !== "event" || k === "ms") ? (
              <VariableInput
                label={caption}
                value={d[k]}
                on={(v) => edit(id, { [k]: v })}
                mode={
                  k === "name" && targets[type]
                    ? "name"
                    : field?.type === "template" ||
                        k === "template" ||
                        k === "name"
                      ? "template"
                      : "expression"
                }
                target={k === "name" ? targets[type] : null}
              />
            ) : options[k] ? (
              <NodeSelect
                field={k}
                options={options[k]}
                label={caption}
                value={d[k]}
                on={(v) =>
                  k === "event"
                    ? changeEvent(id, v, platform)
                    : edit(id, { [k]: v })
                }
              />
            ) : (
              <Input
                className="nodrag nowheel"
                aria-label={caption}
                value={d[k]}
                on={(v) => edit(id, { [k]: v })}
              />
            )}
          </section>
        );
      })}
      {outputs.map((k) => (
        <section className="out" key={k} title={fieldHelp(type, d, k, true)}>
          {type === "event"
            ? k === "value"
              ? {
                  feedback: "按键编号",
                  popularity: "人气值",
                  manual: "手动输入值",
                }[d.event] || titles[k]
              : k === "text"
                ? { chat: "弹幕内容", sc: "留言内容", device: "状态说明" }[
                    d.event
                  ] || titles[k]
                : modules.triggers[d.event]?.portNames?.[k] ||
                  portNames[k] ||
                  titles[k] ||
                  k
            : plugin?.portNames?.[k] || titles[k] || k}
          {port(k)}
        </section>
      ))}
    </div>
  );
}
const nodeTypes = Object.fromEntries(Object.keys(spec).map((k) => [k, Block]));
function copyFlowNode(n) {
  const copy = structuredClone(n);
  if (copy.data.buttonId) copy.data.buttonId = uid();
  copy.selected = false;
  return copy;
}
function buttonWidget(buttonId) {
  return {
    ...widget,
    id: "button" + uid().slice(0, 8),
    kind: "手动按钮",
    buttonId,
    triggerValue: 1,
    text: "",
    align: "center",
    w: 260,
    h: 80,
    bg: "#5c47bb",
    alpha: 100,
  };
}
// Browsers fire contextmenu on different sides of mouseup. Replay once on release.
function useRightPan(start) {
  const cancel = ref(null);
  effect(() => () => cancel.current?.(), []);
  const ignore = (e) =>
    !e.currentTarget.contains(e.target) ||
    e.target.closest("input,textarea,select,[contenteditable=true],.floating");
  return {
    onContextMenuCapture(e) {
      if (e.nativeEvent.isTrusted && e.button === 2 && !ignore(e)) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    onPointerDownCapture(e) {
      if (e.button !== 2 || ignore(e)) return;
      cancel.current?.();
      const { target, clientX, clientY, pointerId } = e;
      const pan = start();
      let moved = false;
      function move(p) {
        if (pointerId !== p.pointerId) return;
        const x = p.clientX - clientX,
          y = p.clientY - clientY;
        if (!moved && Math.hypot(x, y) < 5) return;
        moved = true;
        document.body.classList.add("panning");
        pan(x, y);
      }
      function end(p) {
        if (p?.pointerId != null && p.pointerId !== pointerId) return;
        window.removeEventListener("pointermove", move, true);
        window.removeEventListener("pointerup", end, true);
        window.removeEventListener("pointercancel", end, true);
        window.removeEventListener("blur", end);
        document.body.classList.remove("panning");
        cancel.current = null;
        if (!moved && p?.type === "pointerup" && target.isConnected)
          target.dispatchEvent(
            new MouseEvent("contextmenu", {
              bubbles: true,
              cancelable: true,
              button: 2,
              clientX,
              clientY,
            }),
          );
      }
      cancel.current = end;
      window.addEventListener("pointermove", move, true);
      window.addEventListener("pointerup", end, true);
      window.addEventListener("pointercancel", end, true);
      window.addEventListener("blur", end);
    },
  };
}
const clips = [null, null];
function useEditorKeys(on) {
  effect(() => {
    function key(e) {
      if (
        e.isComposing ||
        e.altKey ||
        e.target.closest(
          "input,textarea,select,[contenteditable=true],.floating,.drawer",
        ) ||
        document.querySelector(".drawer")
      )
        return;
      const k =
        e.ctrlKey || e.metaKey
          ? {
              KeyC: "copy",
              KeyX: "cut",
              KeyV: "paste",
              KeyA: "all",
              KeyD: "duplicate",
            }[e.code]
          : ["Delete", "Backspace"].includes(e.key)
            ? "delete"
            : null;
      if (!k) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) on(k);
    }
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });
}
function Blueprint({ c, set, idx, setIdx, waves, onTest, place }) {
  const [point, menu] = use(null);
  const [search, filter] = use(""),
    rf = ref(null),
    flow = c.flows[idx],
    dragGroup = ref(null);
  const pan = useRightPan(() => {
    const graph = rf.current,
      view = graph.getViewport();
    return (x, y) =>
      graph.setViewport({ ...view, x: view.x + x, y: view.y + y });
  });
  const update = (patch, group) =>
    set(
      (old) => ({
        ...old,
        flows: old.flows.map((f, i) =>
          i === idx
            ? { ...f, ...(typeof patch === "function" ? patch(f) : patch) }
            : f,
        ),
      }),
      group,
    );
  function duplicate(clip, offset) {
    const next = pasteGraph(flow, clip, offset);
    const missing =
      flow.edges.length +
      clip.edges.length +
      clip.inputs.length -
      next.edges.length;
    if (missing) toast("有 " + missing + " 个外部数据输入无法沿用，请重新连线");
    update(next);
  }
  function graphAction(action) {
    menu(null);
    const clip = copyGraph(flow);
    if (action === "all")
      return update(
        { nodes: flow.nodes.map((n) => ({ ...n, selected: true })) },
        "meta",
      );
    if (action === "paste" || action === "duplicate") {
      const data = action === "paste" ? clips[0] : { ...clip, step: 0 };
      if (!data?.nodes.length) return;
      data.step += 36;
      return duplicate(data, data.step);
    }
    if (["copy", "cut"].includes(action) && clip.nodes.length)
      clips[0] = { ...clip, cut: action === "cut", step: 0 };
    if (action === "delete" || action === "cut") {
      const ids = new Set(clip.nodes.map((n) => n.id));
      const edges = flow.edges.filter(
        (e) => !e.selected && !ids.has(e.source) && !ids.has(e.target),
      );
      if (ids.size || edges.length !== flow.edges.length)
        update({ nodes: flow.nodes.filter((n) => !ids.has(n.id)), edges });
    }
  }
  useEditorKeys(graphAction);
  const edit = (id, d) => {
    if (d.family) {
      const driver = peripherals[d.family];
      d = {
        ...driver.defaults,
        action: driver.defaults?.action || Object.keys(driver.actions)[0],
        ...d,
      };
    }
    if ("destination" in d || "action" in d || "func" in d || "family" in d) {
      const nodes = flow.nodes.map((n) =>
        n.id === id ? { ...n, data: { ...n.data, ...d } } : n,
      );
      const edges = flow.edges.filter(
        (l) => (l.source !== id && l.target !== id) || validEdge(nodes, l),
      );
      const lost = flow.edges.length - edges.length;
      if (
        lost &&
        !confirm("此操作将移除 " + lost + " 条不兼容的连线，继续吗？")
      )
        return;
      return update({ nodes, edges });
    }
    update((f) => ({
      nodes: f.nodes.map((n) =>
        n.id === id ? { ...n, data: { ...n.data, ...d } } : n,
      ),
    }));
  };
  function changeEvent(id, event, platform) {
    const keep = eventPorts(event, platform);
    const edges = flow.edges.filter(
      (l) => l.source !== id || keep.includes(l.sourceHandle),
    );
    const lost = flow.edges.length - edges.length;
    if (
      lost &&
      !confirm(
        "切换至「" +
          events[event] +
          "」将移除 " +
          lost +
          " 条不兼容的连线，继续吗？",
      )
    )
      return;
    update({
      nodes: flow.nodes.map((n) =>
        n.id === id
          ? {
              ...n,
              data: {
                ms: "5000",
                scope: "page",
                key: "Ctrl+Alt+K",
                cmd: "",
                ...n.data,
                ...modules.triggers[event]?.defaults,
                ...(event === "manual"
                  ? {
                      buttonId: n.data.buttonId || uid(),
                      buttonName: n.data.buttonName ?? flow.name,
                    }
                  : {}),
                event,
                platform: platform || undefined,
              },
            }
          : n,
      ),
      edges,
    });
  }
  function insert(type, e, event = "chat", platform) {
    const pos = rf.current.screenToFlowPosition(
      e
        ? { x: e.clientX, y: e.clientY }
        : { x: innerWidth * 0.54, y: innerHeight * 0.46 },
    );
    const n = {
      id: uid(),
      position: { x: pos.x - 90, y: pos.y - 40 },
      type,
      data:
        type === "event"
          ? {
              event,
              ...modules.triggers[event]?.defaults,
              platform: platformFor(event, platform) || undefined,
              ...(event === "manual"
                ? { buttonId: uid(), buttonName: flow.name }
                : {}),
              scope: "page",
              ms: "5000",
              key: "Ctrl+Alt+K",
              cmd: "",
            }
          : { ...spec[type][2] },
    };
    update({ nodes: [...flow.nodes, n] });
  }
  const target = point && flow.nodes.find((n) => n.id === point.nodeId);
  function nodeAction(action) {
    menu(null);
    if (action === "place") return place(target.data.buttonId);
    if (action === "clone")
      return duplicate({ ...copyGraph(flow, [target]), dx: 260 }, 36);
    if (action === "rename") {
      const name = prompt("输入按钮名称", target.data.buttonName || flow.name);
      if (name?.trim()) edit(target.id, { buttonName: name.trim() });
      return;
    }
    const edges = flow.edges.filter(
      (l) => l.source !== target.id && l.target !== target.id,
    );
    if (action === "delete" && !confirm("删除此节点及其连线？")) return;
    update({
      edges,
      nodes:
        action === "delete"
          ? flow.nodes.filter((n) => n !== target)
          : flow.nodes,
    });
  }
  function add(copy) {
    set({
      ...c,
      flows: [
        ...c.flows,
        copy
          ? {
              ...structuredClone(flow),
              flowId: uid(),
              nodes: flow.nodes.map(copyFlowNode),
              name: flow.name + " 副本",
              enabled: false,
            }
          : {
              flowId: uid(),
              name: "新蓝图 " + (c.flows.length + 1),
              enabled: true,
              nodes: example().nodes.slice(0, 1),
              edges: [],
            },
      ],
    });
    setIdx(c.flows.length);
  }
  return (
    <main className="split">
      <aside>
        <div className="line">
          <h3>我的蓝图</h3>
          <button title="新建蓝图" onClick={() => add(false)}>
            <Plus />
          </button>
        </div>
        <div className="flows">
          {c.flows.map((f, i) => (
            <button
              className={idx === i ? "active" : ""}
              key={i}
              onClick={() => setIdx(i)}
            >
              <i style={{ background: f.enabled ? colors[2] : "#666" }} />
              {f.name}
              <ChevronRight />
            </button>
          ))}
        </div>
        <hr />
        <h3>节点库</h3>
        <div className="search">
          <Search />
          <Input value={search} on={filter} placeholder="搜索节点" />
        </div>
        {categories.map((cat, i) => (
          <div key={cat}>
            <h4 style={{ color: colors[i] }}>{cat}</h4>
            {Object.entries(spec)
              .filter(([k, [name, t]]) => t === i && name.includes(search))
              .map(([k, [name]]) => (
                <button
                  className="item"
                  title={hints[k]}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData("node", k)}
                  key={k}
                  onClick={() => insert(k)}
                >
                  <Plus />
                  {name}
                </button>
              ))}
          </div>
        ))}
      </aside>
      <div className="workspace">
        <div className="bar">
          <Workflow />
          <Input value={flow.name} on={(name) => update({ name })} />
          <label className="inline">
            <input
              type="checkbox"
              checked={flow.enabled}
              onChange={(e) => update({ enabled: e.target.checked })}
            />
            启用
          </label>
          <button title="复制蓝图" onClick={() => add(true)}>
            <Copy />
          </button>
          <button
            title="删除蓝图"
            disabled={c.flows.length === 1}
            onClick={() => {
              if (confirm("删除当前蓝图？")) {
                set({ ...c, flows: c.flows.filter((_, i) => i !== idx) });
                setIdx(0);
              }
            }}
          >
            <Trash2 />
          </button>
          <span className="grow" />
          <small>拖入节点 · 选中后按 Delete 删除</small>
          <button className="purple" onClick={onTest}>
            <FlaskConical />
            模拟运行
          </button>
        </div>
        <div
          className="grow"
          {...pan}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const k = e.dataTransfer.getData("node");
            if (Object.hasOwn(spec, k)) insert(k, e);
          }}
        >
          <ctx.Provider value={{ edit, waves, flow, changeEvent }}>
            <ReactFlow
              key={idx}
              nodes={flow.nodes}
              nodeTypes={nodeTypes}
              connectionRadius={40}
              connectOnClick
              connectionDragThreshold={1}
              onSelectionContextMenu={(e) => {
                e.preventDefault();
                menu({ clientX: e.clientX, clientY: e.clientY, group: true });
              }}
              onNodeContextMenu={(e, n) => {
                e.preventDefault();
                menu({ clientX: e.clientX, clientY: e.clientY, nodeId: n.id });
              }}
              onPaneContextMenu={(e) => {
                e.preventDefault();
                menu({ clientX: e.clientX, clientY: e.clientY });
              }}
              edges={flow.edges.map((l) => {
                const exec = flowPorts.includes(l.sourceHandle),
                  color =
                    l.sourceHandle === "yes"
                      ? colors[2]
                      : l.sourceHandle === "no"
                        ? colors[0]
                        : exec
                          ? "#ddddea"
                          : dataColor;
                return {
                  ...l,
                  interactionWidth: 30,
                  style: { stroke: color, strokeWidth: exec ? 2.6 : 2 },
                  markerEnd: exec
                    ? { type: MarkerType.ArrowClosed, color }
                    : undefined,
                };
              })}
              fitView
              fitViewOptions={{ padding: 0.1, maxZoom: 1.1 }}
              minZoom={0.18}
              colorMode="dark"
              onInit={(r) => (rf.current = r)}
              deleteKeyCode={null}
              selectionOnDrag
              selectionMode="partial"
              panOnDrag={[1]}
              panActivationKeyCode="Space"
              multiSelectionKeyCode={["Control", "Meta"]}
              onNodeDragStart={() => (dragGroup.current = uid())}
              onSelectionDragStart={() => (dragGroup.current = uid())}
              onSelectionDragStop={() => (dragGroup.current = null)}
              onNodeDragStop={() => (dragGroup.current = null)}
              onNodesChange={(ch) =>
                update(
                  (f) => ({ nodes: applyNodeChanges(ch, f.nodes) }),
                  ch.every((x) => ["dimensions", "select"].includes(x.type))
                    ? "meta"
                    : dragGroup.current,
                )
              }
              onEdgesChange={(ch) =>
                update(
                  (f) => ({ edges: applyEdgeChanges(ch, f.edges) }),
                  ch.every((x) => x.type === "select") ? "meta" : undefined,
                )
              }
              isValidConnection={(l) => validEdge(flow.nodes, l)}
              onConnect={(l) =>
                update((f) => ({
                  edges: addEdge(
                    l,
                    f.edges.filter((e) =>
                      flowPorts.includes(l.sourceHandle)
                        ? e.source !== l.source ||
                          e.sourceHandle !== l.sourceHandle
                        : e.target !== l.target ||
                          e.targetHandle !== l.targetHandle,
                    ),
                  ),
                }))
              }
            >
              <Background gap={22} size={1.25} color="#404455" />
              <Controls showInteractive={false} />
            </ReactFlow>
          </ctx.Provider>
          {point?.group ? (
            <Floating kind="nodeActions" point={point} close={() => menu(null)}>
              <b>已选 {flow.nodes.filter((n) => n.selected).length} 个节点</b>
              {Object.entries({
                copy: "复制选中节点",
                cut: "剪切选中节点",
                duplicate: "创建副本",
                delete: "删除选中节点",
              }).map(([k, v]) => (
                <button key={k} onClick={() => graphAction(k)}>
                  {v}
                </button>
              ))}
            </Floating>
          ) : target ? (
            <Floating kind="nodeActions" point={point} close={() => menu(null)}>
              <b>
                {target.type === "event"
                  ? events[target.data.event]
                  : spec[target.type]?.[0] || "缺少插件 " + target.type}
              </b>
              {isManual(target) && (
                <>
                  <button onClick={() => nodeAction("rename")}>
                    重命名按钮
                  </button>
                  <button onClick={() => nodeAction("place")}>
                    放到展示设计
                  </button>
                </>
              )}
              <button onClick={() => nodeAction("clone")}>复制节点</button>
              <button
                disabled={
                  !flow.edges.some(
                    (l) => l.source === target.id || l.target === target.id,
                  )
                }
                onClick={() => nodeAction("detach")}
              >
                断开全部连线
              </button>
              <button onClick={() => nodeAction("delete")}>删除节点</button>
            </Floating>
          ) : (
            point &&
            !point.nodeId && (
              <NodeMenu
                point={point}
                close={() => menu(null)}
                add={({ type, event, platform }) => {
                  insert(type, point, event, platform);
                  menu(null);
                }}
              />
            )
          )}
        </div>
        <footer>
          <span>▷ 执行线</span>
          <span style={{ color: dataColor }}>● 数据线</span>
          <span>
            {flow.nodes.length} 个节点 · {flow.edges.length} 条连线
          </span>
          <span className="grow" />
          左键框选 · 右键拖动平移 · 右键单击菜单 · Del 删除
        </footer>
      </div>
    </main>
  );
}
function rgba(hex, pct) {
  return (
    hex +
    Math.max(0, Math.min(255, Math.round(pct * 2.55)))
      .toString(16)
      .padStart(2, "0")
  );
}
function Stage({ c, state, scale = 1, active, drag, selection }) {
  const buttons = manualButtons(c);
  const data = { ...state, e: state.last, now: Date.now() };
  const text = (s, o) => {
    try {
      return render(s, o);
    } catch {
      return "表达式错误";
    }
  };
  return (
    <div
      className="stage"
      style={{
        width: c.width,
        height: c.height,
        transform: "scale(" + scale + ")",
        background: rgba(c.background, c.alpha),
      }}
    >
      {c.widgets.map((w, i) => {
        if (!drag && state.visible[w.id] === false) return null;
        const plugin = views.get(w.kind);
        const layer = (msg) => {
          if (!plugin) return drag ? "组件插件缺失 · " + w.kind : null;
          const context = msg
            ? { ...data, e: msg.event, local: msg.local, v: msg.v }
            : data;
          const override = msg?.text || state.labels[w.id] || null;
          const content = override ?? text(w.text || "", context);
          const rich = (values = context) => (
            <RichContent
              w={w}
              data={values}
              preview={!!drag}
              override={w.kind === "列表" ? null : override}
            />
          );
          try {
            return plugin.render({
              h: React.createElement,
              React,
              w,
              data: context,
              content,
              rich,
              preview: !!drag,
              clock,
              trigger: buttons.find((b) => b.id === w.buttonId),
              fire: (buttonId, value) => api("manual", { buttonId, value }),
            });
          } catch {
            return drag ? "组件渲染失败" : null;
          }
        };
        const Wrapper = plugin?.animation ? NoticeLayer : "div";
        return (
          <Wrapper
            {...(plugin?.animation ? { w, c, preview: !!drag } : {})}
            key={i}
            data-layer={i}
            onPointerDown={drag ? (e) => drag(e, i) : undefined}
            style={{
              position: "absolute",
              cursor: drag ? "move" : "default",
              left: w.x,
              top: w.y,
              width: w.w,
              height: w.h,
              transform: "rotate(" + w.rotate + "deg)",
              opacity: w.opacity / 100,
              color: w.color,
              background: rgba(w.bg, w.alpha),
              fontFamily: w.font,
              fontWeight: w.weight,
              fontSize: w.size,
              borderRadius: w.radius,
              textAlign: w.align,
              padding: w.padding,
              outline: selection?.includes(i) ? "3px solid #a493ff" : "",
              overflow: "hidden",
              whiteSpace: "pre-wrap",
              overflowWrap: "anywhere",
            }}
          >
            {plugin?.animation ? (
              (msg) => (
                <>
                  {layer(msg)}
                  {active === i && (
                    <b
                      className="corner"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        drag(e, i, true);
                      }}
                    />
                  )}
                </>
              )
            ) : (
              <>
                {layer()}
                {active === i && (
                  <b
                    className="corner"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      drag(e, i, true);
                    }}
                  />
                )}
              </>
            )}
          </Wrapper>
        );
      })}
    </div>
  );
}
function screenScale(c) {
  return Math.min(innerWidth / c.width, innerHeight / c.height);
}
function Designer({ c, set, state, focus }) {
  const buttons = manualButtons(c);
  const [picked, pick] = use([
      Math.max(
        0,
        c.widgets.findIndex((w) => w.id === focus),
      ),
    ]),
    [point, menu] = use(null),
    [rect, mark] = use(null),
    box = ref(),
    [scale, zoom] = use(0.5);
  const [offset, shift] = use({ x: 0, y: 0 });
  const pan = useRightPan(
    () => (x, y) => shift({ x: offset.x + x, y: offset.y + y }),
  );
  const selection = picked.filter((j) => c.widgets[j]),
    i = selection.at(-1),
    w = c.widgets[i];
  effect(() => {
    if (picked.length !== selection.length) pick(selection);
  }, [c.widgets.length]);
  const select = (j) => pick([j]);
  function coords(e) {
    const r = box.current.querySelector(".stage").getBoundingClientRect();
    return {
      x: Math.max(
        0,
        Math.min(c.width, Math.round((e.clientX - r.left) / scale)),
      ),
      y: Math.max(
        0,
        Math.min(c.height, Math.round((e.clientY - r.top) / scale)),
      ),
    };
  }
  function context(e, j) {
    e.preventDefault();
    if (j != null && !selection.includes(j)) select(j);
    menu({ clientX: e.clientX, clientY: e.clientY, j, ...coords(e) });
  }
  function action(k, at) {
    menu(null);
    if (k === "all") return pick(c.widgets.map((_, j) => j));
    const items = c.widgets.filter((_, j) => selection.includes(j));
    const rest = c.widgets.filter((_, j) => !selection.includes(j));
    if (k === "copy" || k === "cut") {
      if (!items.length) return;
      clips[1] = { items, step: 0 };
    }
    if (k === "paste" || k === "duplicate") {
      const clip = k === "paste" ? clips[1] : { items, step: 0 };
      if (!clip?.items.length) return;
      clip.step += 24;
      const dx = at
          ? at.x - Math.min(...clip.items.map((w) => w.x))
          : clip.step,
        dy = at ? at.y - Math.min(...clip.items.map((w) => w.y)) : clip.step;
      const copies = clip.items.map((v) => ({
        ...structuredClone(v),
        id: "box" + uid().slice(0, 8),
        x: v.x + dx,
        y: v.y + dy,
      }));
      set({ ...c, widgets: [...c.widgets, ...copies] });
      pick(copies.map((_, j) => c.widgets.length + j));
      return;
    }
    if (!items.length) return;
    if (k === "delete" || k === "cut") {
      set({ ...c, widgets: rest });
      pick([]);
    }
    if (k === "top" || k === "bottom") {
      set({
        ...c,
        widgets: k === "top" ? [...rest, ...items] : [...items, ...rest],
      });
      pick(items.map((_, j) => j + (k === "top" ? rest.length : 0)));
    }
  }
  useEditorKeys(action);
  function track(move, done) {
    function end() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      done?.();
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }
  function marquee(e) {
    if (
      !box.current.contains(e.target) ||
      e.button !== 0 ||
      e.target.closest("[data-layer]")
    )
      return;
    e.preventDefault();
    document.activeElement.blur();
    const x = e.clientX,
      y = e.clientY,
      initial = e.ctrlKey || e.shiftKey ? selection : [];
    pick(initial);
    track(
      (p) => {
        const left = Math.min(x, p.clientX),
          top = Math.min(y, p.clientY),
          right = Math.max(x, p.clientX),
          bottom = Math.max(y, p.clientY);
        mark({ left, top, width: right - left, height: bottom - top });
        const hits = Array.from(box.current.querySelectorAll("[data-layer]"))
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return (
              r.right >= left &&
              r.bottom >= top &&
              r.left <= right &&
              r.top <= bottom
            );
          })
          .map((el) => Number(el.dataset.layer));
        pick([...new Set([...initial, ...hits])]);
      },
      () => mark(null),
    );
  }
  effect(() => {
    const ro = new ResizeObserver(([{ contentRect: r }]) =>
      zoom(Math.min((r.width - 40) / c.width, (r.height - 40) / c.height)),
    );
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [c.width, c.height]);
  const change = (w, j = i) =>
    set((old) => ({
      ...old,
      widgets: old.widgets.map((x, k) => (k === j ? w : x)),
    }));
  function drag(e, j, resize) {
    if (e.button !== 0) return;
    e.preventDefault();
    document.activeElement.blur();
    if (!resize && (e.ctrlKey || e.shiftKey || e.metaKey)) {
      pick(
        selection.includes(j)
          ? selection.filter((k) => k !== j)
          : [...selection, j],
      );
      return;
    }
    const ids = resize || !selection.includes(j) ? [j] : selection;
    pick(ids);
    const group = uid(),
      x = e.clientX,
      y = e.clientY;
    track((p) => {
      const dx = Math.round((p.clientX - x) / scale),
        dy = Math.round((p.clientY - y) / scale);
      set(
        {
          ...c,
          widgets: c.widgets.map((w, k) =>
            !ids.includes(k)
              ? w
              : resize
                ? { ...w, w: Math.max(20, w.w + dx), h: Math.max(20, w.h + dy) }
                : { ...w, x: w.x + dx, y: w.y + dy },
          ),
        },
        group,
      );
    });
  }
  function add(kind, base = widget, at) {
    const n = c.widgets.length;
    const o = {
      ...base,
      kind,
      id: "box" + uid().slice(0, 5),
      x: base.x + 40,
      y: base.y + 60,
      ...(base === widget ? views.get(kind)?.defaults : {}),
    };
    if (kind === "手动按钮" && base === widget)
      o.buttonId = buttons[0]?.id || "";
    if (at) {
      o.x = Math.min(at.x, Math.max(0, c.width - o.w));
      o.y = Math.min(at.y, Math.max(0, c.height - o.h));
    }
    menu(null);
    set({ ...c, widgets: [...c.widgets, o] });
    select(n);
  }
  const f = (k, l, o, t) => field(w, change, k, l, o, t);
  return (
    <main className="split">
      <aside>
        <h3>画布设置</h3>
        <Resolution c={c} set={set} />
        <div className="pair">
          {field(c, set, "width", "宽度")}
          {field(c, set, "height", "高度")}
          {field(c, set, "background", "底色", null, "color")}
          {field(c, set, "alpha", "不透明度 %")}
        </div>
        <hr />
        <h3>添加组件</h3>
        <div className="pair">
          {[...views.keys()].map((k) => (
            <button key={k} onClick={() => add(k)}>
              <Plus />
              {k}
            </button>
          ))}
        </div>
        <hr />
        <h3>图层</h3>
        {c.widgets.map((v, j) => (
          <button
            key={j}
            onContextMenu={(e) => context(e, j)}
            className={"item " + (selection.includes(j) ? "active" : "")}
            onClick={() => select(j)}
          >
            <Layers />
            {v.id}
          </button>
        ))}
      </aside>
      <div className="workspace">
        <div className="bar">
          <span>OBS 浏览器源</span>
          <button
            onClick={() =>
              navigator.clipboard
                .writeText(location.origin + "/overlay")
                .then(() => toast("已复制展示地址"))
            }
          >
            <Copy />
            复制地址
          </button>
          <a href="/overlay" target="_blank">
            打开展示页 ↗
          </a>
          <span className="grow" />
          <button onClick={() => shift({ x: 0, y: 0 })}>视图居中</button>
          {Math.round(scale * 100)}%
        </div>
        <div
          className="preview"
          {...pan}
          ref={box}
          onPointerDown={marquee}
          onContextMenu={(e) => {
            const el = e.target.closest("[data-layer]");
            context(e, el ? Number(el.dataset.layer) : null);
          }}
        >
          {rect && <div className="marquee" style={rect} />}
          {point && (
            <Floating
              kind={
                "nodeActions designMenu" + (point.j == null ? " blank" : "")
              }
              point={point}
              close={() => menu(null)}
            >
              {point.j == null ? (
                <>
                  <b>添加组件</b>
                  {[...views.keys()].map((kind) => (
                    <button key={kind} onClick={() => add(kind, widget, point)}>
                      {kind}
                    </button>
                  ))}
                  <hr />
                  <button
                    disabled={!clips[1]}
                    onClick={() => action("paste", point)}
                  >
                    在此粘贴
                  </button>
                  <button onClick={() => action("all")}>全选</button>
                </>
              ) : (
                <>
                  <b>
                    {selection.length > 1
                      ? "已选 " + selection.length + " 个组件"
                      : w?.kind}
                  </b>
                  {Object.entries({
                    copy: "复制",
                    cut: "剪切",
                    duplicate: "创建副本",
                    top: "置顶",
                    bottom: "置底",
                    delete: "删除",
                  }).map(([k, v]) => (
                    <button key={k} onClick={() => action(k)}>
                      {v}
                    </button>
                  ))}
                </>
              )}
            </Floating>
          )}
          <div
            className="check"
            style={{
              width: c.width * scale,
              height: c.height * scale,
              transform: "translate(" + offset.x + "px," + offset.y + "px)",
            }}
          >
            <Stage
              c={c}
              state={state}
              scale={scale}
              active={i}
              selection={selection}
              drag={drag}
            />
          </div>
        </div>
        <footer>
          左键框选 · Ctrl 多选 · 右键拖动平移 · 右键单击菜单 · Del 删除 · 已选{" "}
          {selection.length} 个
        </footer>
      </div>
      <aside className="right">
        {w && (
          <>
            <h3>{w.kind}属性</h3>
            {f("id", "组件名称")}
            {w.kind === "通知弹窗" && (
              <button
                className="purple"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent("studio-notify", {
                      detail: {
                        id: w.id,
                        event: {
                          user: "小雨",
                          text: "欢迎来到直播间",
                          ...state.last,
                        },
                        v: state.v,
                        local: {},
                      },
                    }),
                  )
                }
              >
                预览弹窗
              </button>
            )}
            {Object.entries(views.get(w.kind)?.properties || {}).map(
              ([k, v]) => {
                const defaults = views.get(w.kind).defaults || {};
                const values = { ...defaults, ...w };
                if (v.when) {
                  const [key, mode] = v.when;
                  if (mode ? values[key] !== mode : values[key] === "关闭")
                    return null;
                }
                return field(values, change, k, v.label, v.options, v.type);
              },
            )}
            {w.kind === "列表" && (
              <p>
                间隔最短 100
                毫秒。连续变化会重新计时。两项同时触发时，先滚到底，再翻到顶部，停留后返回底部。
              </p>
            )}
            {w.kind === "手动按钮" && (
              <>
                {f("buttonId", "绑定手动事件", {
                  "": "请选择手动按钮",
                  ...Object.fromEntries(
                    buttons.map((b, i) => [
                      b.id,
                      i +
                        1 +
                        " · " +
                        b.flow +
                        " / " +
                        b.name +
                        (b.enabled ? "" : "（已停用）"),
                    ]),
                  ),
                })}
                {f("triggerValue", "触发值", null, "number")}
                <p>
                  {buttons.some((b) => b.id === w.buttonId)
                    ? "留空跟随按钮名称。在展示页点击触发，设计时仅移动。"
                    : "请在蓝图添加手动按钮事件并绑定。"}
                </p>
              </>
            )}
            {w.kind === "列表" && (
              <div className="chipField">
                列表变量
                <VariableInput
                  key={"list" + i}
                  mode="reference"
                  target="lists"
                  label="列表变量"
                  value={w.list}
                  on={(list) => change({ ...w, list })}
                />
              </div>
            )}
            {w.kind === "时钟" && (
              <>
                <label>
                  常用格式
                  <Input
                    options={{
                      "": "自定义",
                      ...Object.fromEntries(
                        clockPresets.map((k) => [k, clock(k)]),
                      ),
                    }}
                    value={
                      clockPresets.includes(w.format ?? clockPresets[0])
                        ? (w.format ?? clockPresets[0])
                        : ""
                    }
                    on={(v) => change({ ...w, format: v })}
                  />
                </label>
                <label>
                  显示格式
                  <Input
                    value={w.format ?? clockPresets[0]}
                    on={(format) => change({ ...w, format })}
                  />
                </label>
                <p>预览　{clock(w.format)}</p>
                <p>
                  可输入「时：分：秒」或「HH:mm」。年月日用
                  YYYY、MM、DD，十二小时制用 hh。
                </p>
              </>
            )}
            {!["时钟", "矩形"].includes(w.kind) && (
              <div className="chipField">
                {w.kind === "手动按钮"
                  ? "按钮文字（可选）"
                  : w.kind === "图片"
                    ? "图像来源"
                    : "内容或行模板"}
                <VariableInput
                  key={"content" + i}
                  mode="template"
                  label="内容或行模板"
                  rows={w.kind === "列表"}
                  display
                  multiline
                  value={w.text}
                  runs={w.runs}
                  rich={["文本", "富文本", "列表", "通知弹窗"].includes(w.kind)}
                  picture={w.kind === "图片"}
                  on={(text, runs) => change({ ...w, text, runs })}
                />
              </div>
            )}
            {w.kind === "图片" && (
              <>
                {f("fit", "适应方式", {
                  cover: "裁剪填充",
                  contain: "完整显示",
                  fill: "拉伸",
                })}
                <label className="logSwitch">
                  <input
                    type="checkbox"
                    checked={!!w.round}
                    onChange={(e) => change({ ...w, round: e.target.checked })}
                  />
                  圆形裁剪
                </label>
              </>
            )}
            <div className="pair">
              {Object.entries({
                x: "X",
                y: "Y",
                w: "宽度",
                h: "高度",
                size: "字号",
                weight: "字重",
                padding: "内边距",
                radius: "圆角",
                alpha: "背景不透明 %",
                opacity: "整体不透明 %",
                rotate: "旋转 °",
                ...(w.kind === "列表" ? { gap: "行间距" } : {}),
              }).map(([k, l]) => f(k, l))}
              {f("color", "文字", null, "color")}
              {f("bg", "背景", null, "color")}
              {w.kind === "进度条" && (
                <>
                  {f("max", "最大值")}
                  {f("accent", "填充", null, "color")}
                </>
              )}
            </div>
            {f("font", "字体")}
            {f("align", "对齐", { left: "左", center: "中", right: "右" })}
            <div className="line">
              <button onClick={() => action("top")}>置顶</button>
              <button
                title="创建副本 Ctrl+D"
                onClick={() => action("duplicate")}
              >
                <Copy />
              </button>
              <button title="删除 Del" onClick={() => action("delete")}>
                <Trash2 />
              </button>
            </div>
          </>
        )}
      </aside>
    </main>
  );
}
const DgPanel = createDg({ api, Input, field, json });
const BiliConnect = createBili({ api, field, toast });
function Connect({ info, live }) {
  const [id, select] = use(Object.keys(modules.platforms)[0]);
  return (
    <main className="split">
      <aside>
        <h3>直播平台</h3>
        {Object.values(modules.platforms).map((p) => (
          <button
            key={p.id}
            className={p.id === id ? "active item" : "item"}
            onClick={() => select(p.id)}
          >
            {p.label}
          </button>
        ))}
      </aside>
      {id === "bili" ? (
        <BiliConnect info={info} live={live} />
      ) : (
        <div className="scroll">
          {id && (
            <PluginPanel
              key={id}
              category="platforms"
              id={id}
              api={api}
              info={info}
              live={live}
            />
          )}
        </div>
      )}
    </main>
  );
}
const devicePanels = new Map();
function Peripherals({ info, live, sounds, setSounds }) {
  const [id, select] = use(Object.keys(peripherals)[0] || "audio");
  const DevicePanel = devicePanels.get(id);
  return (
    <main className="split">
      <aside>
        <h3>外设目录</h3>
        {Object.entries(peripherals).map(([key, p]) => (
          <button
            key={key}
            className={id === key ? "active item" : "item"}
            onClick={() => select(key)}
          >
            <Settings2 />
            {p.label}
          </button>
        ))}
        <h3>本机输出</h3>
        <button
          className={"item " + (id === "audio" ? "active" : "")}
          onClick={() => select("audio")}
        >
          音效库
        </button>
        {info.failures.length > 0 && (
          <p>无法加载插件 {info.failures.join("、")}</p>
        )}
      </aside>
      <div className="scroll peripherals">
        {id === "audio" ? (
          <SoundLibrary sounds={sounds} set={setSounds} api={api} />
        ) : DevicePanel ? (
          <DevicePanel key={id} live={live} api={api} info={info} />
        ) : peripherals[id]?.panelUrl ? (
          <p>外设面板加载失败，请检查插件文件。</p>
        ) : (
          id !== "dg" && (
            <PluginPanel
              key={id}
              id={id}
              category="devices"
              api={api}
              info={info}
              live={live}
            />
          )
        )}
        {id === "dg" && <DgPanel info={info} live={live} />}
      </div>
    </main>
  );
}
function Logging() {
  const [settings, update] = use(null);
  effect(() => {
    let mounted = true;
    const refresh = () =>
      api("logging/status")
        .then((s) => {
          if (mounted) update(s);
        })
        .catch(() => {});
    refresh();
    const t = setInterval(refresh, 5000);
    return () => {
      mounted = false;
      clearInterval(t);
    };
  }, []);
  if (!settings) return null;
  return (
    <section className="passport">
      <label className="logSwitch">
        <input
          type="checkbox"
          checked={settings.debug}
          onChange={async (e) => {
            const next = await api("logging/mode", { debug: e.target.checked });
            update(next);
            toast(next.debug ? "已开启调试日志" : "已恢复操作日志");
          }}
        />
        调试模式
      </label>
      <p>
        {settings.debug
          ? "记录接口、节点执行、收发帧摘要和心跳。排查完成后建议关闭。"
          : "当前记录操作、连接变化与错误。"}
      </p>
      <p>
        {settings.dir}
        <br />
        {settings.file}
      </p>
      <button
        onClick={() =>
          navigator.clipboard
            .writeText(settings.dir)
            .then(() => toast("已复制日志目录"))
        }
      >
        复制日志目录
      </button>
      {(settings.error || settings.dropped > 0) && (
        <p style={{ color: "#ff9999" }}>
          写入异常 {settings.error} · 丢失 {settings.dropped} 条
        </p>
      )}
    </section>
  );
}
function Monitor({ c, live }) {
  const [vars, input] = use(json(live.state.v)),
    [value, change] = use(1);
  return (
    <main className="scroll">
      <div className="cards">
        <article>
          <h2>运行控制</h2>
          <label>
            手动触发值
            <Input type="number" value={value} on={change} />
          </label>
          {manualButtons(c).map((b) => (
            <button
              key={b.id}
              disabled={!b.enabled}
              title={b.flow}
              onClick={() => api("manual", { buttonId: b.id, value })}
            >
              <Play />
              {b.name}
            </button>
          ))}
          <h3>持久变量</h3>
          <pre>{json(live.state.v)}</pre>
          <textarea value={vars} onChange={(e) => input(e.target.value)} />
          <div className="line">
            <button onClick={() => input(json(live.state.v))}>重新读取</button>
            <button onClick={async () => api("state", { v: JSON.parse(vars) })}>
              覆盖变量
            </button>
          </div>
          <hr />
          <button
            className="red"
            onClick={() =>
              confirm("清空变量、列表及组件覆盖值？") && api("reset")
            }
          >
            清空运行数据
          </button>
        </article>
        <article>
          <h2>列表管理</h2>
          {Object.entries(live.state.lists).map(([name, a]) => (
            <div key={name}>
              <h3>
                {name} · {a.length}
              </h3>
              {a.map((r, index) => (
                <div className="line" key={index}>
                  <small
                    title="列表项 ID"
                    style={{ userSelect: "text", overflowWrap: "anywhere" }}
                  >
                    {r.id}
                  </small>
                  {r.text}
                  <button onClick={() => api("queue", { name, index })}>
                    <X />
                  </button>
                </div>
              ))}
              <button onClick={() => api("queue", { name, clear: true })}>
                清空列表
              </button>
            </div>
          ))}
          <hr />
          {Object.entries(live.state.streams || {}).map(([id, e]) => (
            <details key={id}>
              <summary>{e.platformName} · 最近事件</summary>
              <pre>{json(e)}</pre>
            </details>
          ))}
          <h3>最近事件</h3>
          <pre>{json(live.state.last)}</pre>
        </article>
        <article>
          <h2>运行日志</h2>
          <Logging />
          {live.logs.map((l, i) => (
            <p key={i}>{l}</p>
          ))}
        </article>
      </div>
    </main>
  );
}
function Test({ c, close, preview }) {
  const [platform, setPlatform] = use("bili");
  const choices = Object.values(groupsFor(platform)).flat();
  function sample(p, k) {
    const data = JSON.parse(body);
    setPlatform(p);
    change(
      json({
        ...data,
        type: k,
        platform: p || undefined,
        family: modules.triggers[k]?.family,
      }),
    );
    result(null);
  }
  const [body, change] = use(
      json({
        type: "chat",
        platform: "bili",
        user: "示例观众",
        text: "我要排队",
        uid: "101",
        count: 1,
        price: 0,
        raw: {},
      }),
    ),
    [d, result] = use();
  return (
    <div className="drawer">
      <div className="line">
        <h2>模拟运行</h2>
        <button onClick={close}>
          <X />
        </button>
      </div>
      <p>读取当前草稿。跳过等待，仅记录设备指令，不写入正式数据。</p>
      <label>
        模拟来源
        <Input
          options={sourceChoices()}
          value={platform}
          on={(p) => sample(p, Object.values(groupsFor(p)).flat()[0])}
        />
      </label>
      <label>
        模拟事件
        <Input
          options={Object.fromEntries(choices.map((k) => [k, events[k]]))}
          value={(() => {
            try {
              return JSON.parse(body).type;
            } catch {
              return "";
            }
          })()}
          on={(k) => sample(platform, k)}
        />
      </label>
      <textarea
        rows={10}
        value={body}
        onChange={(e) => {
          change(e.target.value);
          try {
            const d = JSON.parse(e.target.value);
            setPlatform(d.platform ?? platformFor(d.type));
          } catch {}
        }}
      />
      <button
        className="purple"
        onClick={async () =>
          result(await api("test", { e: JSON.parse(body), config: c }))
        }
      >
        <Play />
        运行测试
      </button>
      {d && (
        <>
          <button onClick={() => preview(d.preview)}>预览展示页</button>
          <pre>{json(d)}</pre>
        </>
      )}
      <hr />
      <h3>插入变量</h3>
      <p>
        点击输入框，从菜单选取变量。文本中可以连续插入多个变量，表达式中可以在变量后输入运算符和数字。连线优先于手填值。
      </p>
      <p>每个变量块占一个光标位置。用方向键移动，退格或 Delete 整块删除。</p>
    </div>
  );
}
const tabs = [
  [Workflow, "蓝图"],
  [PanelsTopLeft, "展示设计"],
  [Radio, "直播连接"],
  [Settings2, "外设"],
  [Activity, "运行台"],
];
function Version({ initial }) {
  const [version, update] = use(initial),
    [mirrors, setMirrors] = use(initial.mirrors.join("\n")),
    [open, toggle] = use(false);
  effect(() => {
    const timer = setInterval(
      () =>
        api("update/status")
          .then(update)
          .catch(() => {}),
      open ? 1800 : 45000,
    );
    return () => clearInterval(timer);
  }, [open]);
  return (
    <div className="version">
      <button title="版本和自动更新" onClick={() => toggle(!open)}>
        {version.version}
        {version.phase === "ready" ? " · 待重启" : ""}
      </button>
      {open && (
        <div className="versionBox">
          <div className="line">
            <h3>LiveWeave · {version.version}</h3>
            <button onClick={() => toggle(false)}>关闭</button>
          </div>
          <label className="logSwitch">
            <input
              type="checkbox"
              checked={version.auto}
              disabled={!version.enabled}
              onChange={async (e) =>
                update(await api("update/auto", { auto: e.target.checked }))
              }
            />
            自动更新
          </label>
          <p>
            {version.enabled
              ? "启动及运行期间自动检查，按文件差异下载，整包验签通过后下次启动生效。"
              : "自动安装仅适用于通过启动脚本运行的 Windows 便携版。"}
          </p>
          <label>
            GitHub 镜像前缀（每行一个）
            <textarea
              rows={3}
              placeholder="https://你的镜像站/"
              value={mirrors}
              onChange={(e) => setMirrors(e.target.value)}
            />
          </label>
          <p>
            支持在完整 GitHub 链接前加 HTTPS
            前缀的镜像。按顺序尝试，最后直连。留空仅直连。
          </p>
          <button
            onClick={async () => {
              const v = await api("update/mirrors", {
                mirrors: mirrors
                  .split(/\r?\n/)
                  .map((s) => s.trim())
                  .filter(Boolean),
              });
              update(v);
              setMirrors(v.mirrors.join("\n"));
            }}
          >
            保存镜像设置
          </button>
          <p>
            {version.signed
              ? "发行版 · Sigstore 离线验签与整包哈希校验"
              : "当前构建未签名，仅可检查版本"}
          </p>
          <p>{version.message}</p>
          <div className="line">
            <button
              className="purple"
              disabled={["checking", "downloading"].includes(version.phase)}
              onClick={async () =>
                update(
                  await api("update/check", {
                    download: version.phase === "available",
                  }),
                )
              }
            >
              {version.phase === "available" && version.enabled
                ? "下载差异更新"
                : "检查更新"}
            </button>
            <a href={releases + "latest"} target="_blank" rel="noreferrer">
              发布页 ↗
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
function App({ info }) {
  const [sounds, setSounds] = use(info.sounds);
  const [images, setImages] = use(info.images || []);
  async function upload(file) {
    if (file.size > 5242880) throw Error("图片最大 5 MiB");
    const src = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(Error("文件读取失败"));
      r.readAsDataURL(file);
    });
    const image = new Image();
    image.src = src;
    await image.decode();
    const result = await api("media/upload", { name: file.name, src });
    setImages(result.images);
    return { label: file.name, path: "image_" + result.id };
  }
  const [history, dispatch] = React.useReducer(
    historyChange,
    info.config,
    historyState,
  );
  const c = history.c;
  const set = (patch, group) =>
    dispatch({ patch, group, tab: tab === 1 ? 1 : 0 });
  const [rawIdx, index] = use(0),
    idx = Math.min(rawIdx, c.flows.length - 1),
    [tab, go] = use(0),
    [focus, focusWidget] = use(""),
    [live, update] = use({
      state: empty(),
      logs: [],
      keys: [],
      source: "未连接",
    }),
    [test, testing] = use(false),
    [demo, preview] = use(null),
    [saved, save] = use(info.config),
    [, tick] = use(Date.now()),
    [online, network] = use(false);
  const overlay = location.pathname === "/overlay";
  effect(() => {
    const ev = new EventSource("/events");
    effects(ev, overlay, toast);
    ev.onopen = () => network(true);
    ev.onerror = () => network(false);
    ev.onmessage = (e) => {
      const frame = JSON.parse(e.data);
      // Older servers may send only persisted fields on the first connection.
      const state = { ...empty(), ...frame.state };
      const dg = frame.state?.devices?.dg ?? frame.state?.device ?? {};
      state.device = dg;
      state.devices = { ...state.devices, dg };
      if (frame.scroll) {
        flushSync(() => update({ ...frame, state }));
        window.dispatchEvent(
          new CustomEvent("studio-scroll", { detail: frame.scroll }),
        );
      } else update({ ...frame, state });
    };
    if (overlay)
      ev.addEventListener("config", async () =>
        dispatch({
          action: "reset",
          patch: (await (await fetch("/init")).json()).config,
        }),
      );
    const timer = setInterval(() => tick(Date.now()), 1000);
    if (!overlay)
      window.onkeydown = (e) => {
        if (e.repeat) return;
        const key = combo(e);
        if (
          key &&
          !e.target.isContentEditable &&
          !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) &&
          !live.keys.includes(key) &&
          info.config.flows.some(
            (f) =>
              f.enabled &&
              f.nodes.some((n) => n.data.event === "key" && n.data.key === key),
          )
        ) {
          e.preventDefault();
          api("key", { key });
        }
      };
    return () => {
      ev.close();
      clearInterval(timer);
    };
  }, [saved, live.keys.join()]);
  function travel(action) {
    if (tab === 0) {
      const dest =
        history.stacks[0][action === "undo" ? "past" : "future"].at(-1);
      const first = dest?.flows.findIndex((f, i) => f !== c.flows[i]);
      if (first >= 0) index(first);
    }
    dispatch({ tab, action });
  }
  effect(() => {
    if (overlay || tab > 1 || test) return;
    function key(e) {
      if (
        e.isComposing ||
        !(e.ctrlKey || e.metaKey) ||
        e.altKey ||
        e.target.readOnly ||
        !["KeyS", "KeyZ", "KeyY"].includes(e.code)
      )
        return;
      if (
        e.code !== "KeyS" &&
        e.target.closest("input,textarea,[contenteditable=true]")
      )
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code === "KeyS") {
        if (!e.repeat) store();
      } else travel(e.code === "KeyY" || e.shiftKey ? "redo" : "undo");
    }
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });
  if (overlay) return <Stage c={c} state={live.state} scale={screenScale(c)} />;
  const d = live.state.device;
  const levels = Array.isArray(d.levels) ? d.levels.join("/") : "—";
  async function store() {
    validate(c);
    const result = await api("save", c);
    info.config = c;
    save(c);
    toast("配置已保存，" + result.authorization);
  }
  return (
    <>
      <header>
        <div className="brand">
          <AudioLines />
          LiveWeave <Version initial={info.update} />
        </div>
        <nav>
          {tabs.map(([Icon, name], i) => (
            <button
              className={i === tab ? "active" : ""}
              key={name}
              onClick={() => {
                go(i);
                testing(false);
                preview(null);
              }}
            >
              <Icon />
              {name}
            </button>
          ))}
        </nav>
        <span className="grow" />
        <button title="导入配置" onClick={() => $("file").click()}>
          <Upload />
        </button>
        <input
          hidden
          type="file"
          id="file"
          accept=".json"
          onChange={async (e) => {
            const o = migrate(JSON.parse(await e.target.files[0].text()));
            validate(o);
            clips[0] = null;
            clips[1] = null;
            if (!o.flows.length) throw Error("至少需要一条蓝图");
            index(0);
            dispatch({ action: "reset", patch: o });
            go(0);
            e.target.value = "";
          }}
        />
        <button
          title="导出配置"
          onClick={() => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([json(c)]));
            a.download = "studio.json";
            a.click();
            URL.revokeObjectURL(a.href);
          }}
        >
          <Download />
        </button>
        {tab < 2 && (
          <>
            <button
              title="撤销 Ctrl+Z"
              disabled={!history.stacks[tab].past.length}
              onClick={() => travel("undo")}
            >
              ↶
            </button>
            <button
              title="重做 Ctrl+Y"
              disabled={!history.stacks[tab].future.length}
              onClick={() => travel("redo")}
            >
              ↷
            </button>
          </>
        )}
        <button title="保存 Ctrl+S" className="purple" onClick={store}>
          <Save />
          {saved === c ? "保存" : "保存更改"}
        </button>
      </header>
      <Inventory.Provider
        value={{
          ...inventory(c, demo || live.state, images),
          upload,
          sounds,
          widgets: c.widgets,
        }}
      >
        {tab === 0 && (
          <Blueprint
            c={c}
            set={set}
            idx={idx}
            setIdx={index}
            waves={info.waves}
            place={(buttonId) => {
              const w = buttonWidget(buttonId);
              dispatch({ tab: 1, patch: { ...c, widgets: [...c.widgets, w] } });
              focusWidget(w.id);
              go(1);
            }}
            onTest={() => testing(true)}
          />
        )}
        {tab === 1 && (
          <Designer focus={focus} c={c} set={set} state={demo || live.state} />
        )}
      </Inventory.Provider>
      {tab === 2 && <Connect info={info} live={live} />}
      {tab === 3 && (
        <Peripherals
          info={info}
          live={live}
          sounds={sounds}
          setSounds={setSounds}
        />
      )}
      {tab === 4 && <Monitor c={saved} live={live} />}
      {test && (
        <Test
          c={c}
          close={() => testing(false)}
          preview={(s) => {
            testing(false);
            go(1);
            preview(s);
          }}
        />
      )}
      <div className="status">
        <i style={{ background: online ? colors[2] : colors[0] }} />
        {online ? "本地服务正常" : "本地服务断开"}
        <span>直播 · {live.source}</span>
        <span>
          {d.armed
            ? "DG-LAB " +
              (d.bleSession ? "蓝牙" : "扫码") +
              "已授权 · 目标 A/B " +
              levels
            : d.slots?.length
              ? "DG-LAB 已连接 · 请到外设授权"
              : "DG-LAB 已锁定"}
        </span>
        {demo && <button onClick={() => preview(null)}>模拟预览 ×</button>}
        <span className="grow" />
        {live.logs[0]}
      </div>
      <div hidden id="toast" />
    </>
  );
}
fetch("/init")
  .then((r) => r.json())
  .then(async (info) => {
    for (const p of info.catalog) {
      install(p.category, p);
      if (["logic", "outputs"].includes(p.category)) nodeTypes[p.id] = Block;
    }
    if (location.pathname !== "/overlay")
      await Promise.all(
        info.catalog
          .filter((p) => p.category === "devices" && p.panelUrl)
          .map(async (p) => {
            try {
              const module = await import(p.panelUrl);
              devicePanels.set(p.id, module.default(React));
            } catch {
              info.failures.push(p.tag);
            }
          }),
      );
    const widgets = await Promise.all(
      info.catalog
        .filter((p) => p.category === "widgets")
        .map(async (p) => {
          try {
            const mod = await import("/widget/" + p.id + ".js");
            return [p.label, mod.default];
          } catch {
            info.failures.push(p.tag);
          }
        }),
    );
    for (const entry of widgets) if (entry) views.set(...entry);
    createRoot($("root")).render(<App info={info} />);
  });
