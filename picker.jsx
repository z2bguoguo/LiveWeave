import React, {
  useState,
  useRef,
  useLayoutEffect,
  useEffect,
  createContext,
  useContext,
} from "react";
import { createPortal } from "react-dom";
import { Schema, Fragment, Slice } from "prosemirror-model";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { history, undo, redo, closeHistory } from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import { marks, Toolbar, runsOf, styledDoc } from "./rich.jsx";
import { baseKeymap } from "prosemirror-commands";
import "prosemirror-view/style/prosemirror.css";
import { choices, parts } from "./variables.js";
import {
  hints,
  spec,
  events,
  sourceChoices,
  groupsFor,
} from "./public/schema.js";
export const Inventory = createContext(null);
const schema = new Schema({
  marks,
  nodes: {
    doc: { content: "inline*" },
    text: { group: "inline" },
    token: {
      inline: true,
      group: "inline",
      atom: true,
      selectable: false,
      attrs: { raw: {}, label: {}, kind: {} },
      toDOM: ({ attrs: a }) => [
        "span",
        { class: "varChip " + a.kind, contenteditable: "false" },
        a.label,
      ],
    },
  },
});
const content = (value, mode) =>
  (mode === "plain" ? (value ? [value] : []) : parts(value, mode)).map((p) =>
    typeof p === "string" ? schema.text(p) : schema.node("token", p),
  );
function serialize(node) {
  let s = "";
  node.forEach((n) => (s += n.isText ? n.text : n.attrs.raw));
  return s;
}
function erase(dir) {
  return (state, dispatch) => {
    const { empty, $from, from } = state.selection;
    if (
      !empty ||
      (dir < 0 ? $from.nodeBefore : $from.nodeAfter)?.type !==
        schema.nodes.token
    )
      return false;
    dispatch?.(
      state.tr.delete(Math.min(from, from + dir), Math.max(from, from + dir)),
    );
    return true;
  };
}
function jump(end, extend = false) {
  return (state, dispatch) => {
    const at = end ? state.doc.content.size : 0;
    dispatch?.(
      state.tr.setSelection(
        TextSelection.create(
          state.doc,
          extend ? state.selection.anchor : at,
          at,
        ),
      ),
    );
    return true;
  };
}
function extend(dir) {
  return (state, dispatch) => {
    const { anchor, $head, head } = state.selection;
    if (
      (dir < 0 ? $head.nodeBefore : $head.nodeAfter)?.type !==
      schema.nodes.token
    )
      return false;
    dispatch?.(
      state.tr.setSelection(
        TextSelection.create(state.doc, anchor, head + dir),
      ),
    );
    return true;
  };
}
function move(dir) {
  return (state, dispatch) => {
    const { empty, $from, from } = state.selection;
    if (
      !empty ||
      (dir < 0 ? $from.nodeBefore : $from.nodeAfter)?.type !==
        schema.nodes.token
    )
      return false;
    dispatch?.(
      state.tr.setSelection(TextSelection.create(state.doc, from + dir)),
    );
    return true;
  };
}
export function Floating({ anchor, point, close, children, kind }) {
  const el = useRef();
  useLayoutEffect(() => {
    const node = el.current;
    function locate() {
      const r = anchor?.current?.getBoundingClientRect() || {
        left: point?.clientX || 0,
        bottom: point?.clientY || 0,
        top: point?.clientY || 0,
      };
      const h = node.offsetHeight,
        w = node.offsetWidth;
      node.style.left =
        Math.max(8, Math.min(innerWidth - w - 8, r.left)) + "px";
      node.style.top =
        Math.max(
          8,
          Math.min(
            innerHeight - h - 8,
            r.bottom + h + 10 > innerHeight && r.top > h
              ? r.top - h - 5
              : r.bottom + 5,
          ),
        ) + "px";
    }
    locate();
    const ro = new ResizeObserver(locate);
    ro.observe(node);
    window.addEventListener("resize", locate);
    window.addEventListener("scroll", locate, true);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", locate);
      window.removeEventListener("scroll", locate, true);
    };
  }, [anchor, point]);
  useEffect(() => {
    function away(e) {
      if (
        !el.current?.contains(e.target) &&
        !anchor?.current?.contains(e.target)
      )
        close();
    }
    function esc(e) {
      if (e.key === "Escape") close();
    }
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", esc, true);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", esc, true);
    };
  }, [close, anchor]);
  return createPortal(
    <div
      ref={el}
      className={"floating nodrag nowheel " + kind}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
function VariableMenu({ groups, insert, anchor, close, target }) {
  const [active, change] = useState(0),
    [q, search] = useState("");
  const selected = groups[active] || groups[0];
  const items = q
    ? groups
        .flatMap((g) => g.items)
        .filter((it) => (it.label + " " + (it.name ?? "")).includes(q))
    : selected?.items || [];
  return (
    <Floating kind="variableMenu" anchor={anchor} close={close}>
      <input
        placeholder="搜索变量"
        value={q}
        onChange={(e) => search(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing && items[0])
            insert(items[0]);
        }}
      />
      <div className="menuBody">
        <div>
          {groups.map((g, i) => (
            <button
              key={g.name}
              className={!q && selected === g ? "active" : ""}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                change(i);
                search("");
              }}
            >
              {g.name}
            </button>
          ))}
        </div>
        <div key={selected?.name + q}>
          {items.map((it) => (
            <button
              key={it.name ?? it.path}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insert(it)}
            >
              {it.src && <img width="26" height="26" src={it.src} />}
              <span>{it.label}</span>
              {it.name && it.label !== it.name && <small>{it.name}</small>}
            </button>
          ))}
          {!items.length && <p>没有匹配项</p>}
        </div>
      </div>
      <small>
        {target
          ? "选择已有名称，或在原输入框键入新名称"
          : "点击插入 · 退格整块删除"}
      </small>
    </Floating>
  );
}
export function VariableInput({
  value,
  on,
  mode = "expression",
  target,
  rows,
  display,
  label,
  multiline,
  rich,
  runs,
  picture,
}) {
  const all = useContext(Inventory),
    anchor = useRef(),
    view = useRef(),
    latest = useRef(),
    [open, toggle] = useState(false);
  latest.current = on;
  const own = useRef(runs);
  useLayoutEffect(() => {
    const editor = new EditorView(anchor.current, {
      state: EditorState.create({
        schema,
        doc: schema.node(
          "doc",
          null,
          styledDoc(schema, content, value, mode, runs),
        ),
        plugins: [
          history(),
          keymap({
            ...(multiline
              ? {}
              : {
                  Home: jump(false),
                  End: jump(true),
                  "Shift-Home": jump(false, true),
                  "Shift-End": jump(true, true),
                }),
            "Shift-ArrowLeft": extend(-1),
            "Shift-ArrowRight": extend(1),
            "Mod-z": undo,
            "Mod-y": redo,
            "Shift-Mod-z": redo,
            Backspace: erase(-1),
            Delete: erase(1),
            ArrowLeft: move(-1),
            ArrowRight: move(1),
            Enter: (s, d) => {
              if (multiline) d(s.tr.insertText("\n"));
              else toggle(false);
              return true;
            },
          }),
          keymap(baseKeymap),
        ],
      }),
      attributes: { "aria-label": label, role: "textbox", spellcheck: "false" },
      handlePaste(v, e) {
        const text = e.clipboardData?.getData("text/plain");
        if (!text) return true;
        v.dispatch(
          v.state.tr.replaceSelection(
            new Slice(
              Fragment.from(
                content(multiline ? text : text.replaceAll("\n", " "), mode),
              ),
              0,
              0,
            ),
          ),
        );
        return true;
      },
      clipboardTextSerializer: (slice) => serialize(slice.content),
      handleDrop: () => true,
      dispatchTransaction(tr) {
        this.updateState(this.state.apply(tr));
        if (tr.docChanged) {
          own.current = rich ? runsOf(this.state.doc) : undefined;
          latest.current(serialize(this.state.doc), own.current);
        }
      },
    });
    view.current = editor;
    return () => {
      view.current = null;
      editor.destroy();
    };
  }, [mode, label, multiline, rich]);
  useLayoutEffect(() => {
    const v = view.current;
    if (
      v &&
      (serialize(v.state.doc) !== String(value ?? "") ||
        (rich && own.current !== runs))
    ) {
      own.current = runs;
      const state = EditorState.create({
        schema,
        doc: schema.node(
          "doc",
          null,
          styledDoc(schema, content, value, mode, runs),
        ),
        plugins: v.state.plugins,
      });
      v.updateState(state);
    }
  }, [value, mode, runs]);
  function openPicker(e) {
    const v = view.current;
    if (!v) return;
    const chip = e.target.closest(".varChip");
    if (chip) {
      const pos = v.posAtDOM(
        chip.parentNode,
        Array.prototype.indexOf.call(chip.parentNode.childNodes, chip),
      );
      if (pos >= 0 && v.state.doc.nodeAt(pos)?.type === schema.nodes.token) {
        v.dispatch(
          v.state.tr.setSelection(
            TextSelection.create(v.state.doc, pos, pos + 1),
          ),
        );
      }
    }
    v.focus();
    toggle(true);
  }
  function insert(it) {
    const v = view.current;
    if (!v) return;
    const { doc } = v.state;
    let tr = closeHistory(v.state.tr);
    const replaceAll =
      picture ||
      it.name != null ||
      (!it.operator &&
        mode === "expression" &&
        doc.childCount === 1 &&
        (doc.firstChild.type === schema.nodes.token ||
          /^(?:true|false|[-+]?\d+(?:\.\d+)?)$/.test(doc.textContent)));
    if (replaceAll)
      tr.setSelection(TextSelection.create(doc, 0, doc.content.size));
    const raw =
      it.name ?? (mode === "expression" ? it.path : "{{" + it.path + "}}");
    const atom = schema.node("token", {
      raw,
      label: it.label,
      kind: it.name != null ? "name" : "value",
    });
    v.dispatch(tr.replaceSelectionWith(atom).scrollIntoView());
    v.focus();
    toggle(false);
  }
  return (
    <>
      {(rich || picture) && (
        <Toolbar
          rich={rich}
          view={view}
          insert={insert}
          close={() => toggle(false)}
          upload={all.upload}
        />
      )}
      <div
        className={
          "variableInput nodrag nopan nowheel " + (multiline ? "multi" : "")
        }
        ref={anchor}
        onClick={openPicker}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          openPicker(e);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") toggle(false);
          e.stopPropagation();
        }}
      >
        {open && (
          <VariableMenu
            anchor={anchor}
            groups={choices(all, { target, rows, display, mode })}
            insert={insert}
            target={target}
            close={() => toggle(false)}
          />
        )}
      </div>
    </>
  );
}
const byType = (keys) =>
  keys.filter((k) => spec[k]).map((type) => ({ type, label: spec[type][0] }));
function buildCreation() {
  return [
    [
      "事件触发器",
      Object.entries(sourceChoices()).flatMap(([platform, source]) =>
        Object.entries(groupsFor(platform)).flatMap(([group, items]) =>
          items.map((event) => ({
            type: "event",
            event,
            platform,
            source,
            group,
            label: events[event],
          })),
        ),
      ),
    ],
    [
      "条件与流程",
      byType(["branch", "chance", "gate", "delay", "choose", "loop", "curve"]),
    ],
    [
      "数据与运算",
      byType(
        Object.keys(spec).filter(
          (k) =>
            spec[k][1] === 1 &&
            ![
              "branch",
              "chance",
              "gate",
              "delay",
              "choose",
              "loop",
              "curve",
            ].includes(k),
        ),
      ),
    ],
    ["变量与列表", byType(["set", "add", "local", "push", "shift", "scroll"])],
    [
      "展示与输出",
      byType(
        Object.keys(spec).filter(
          (k) =>
            spec[k][1] === 2 &&
            !["set", "add", "local", "push", "shift", "scroll"].includes(k),
        ),
      ),
    ],
  ];
}
export function NodeMenu({ point, close, add }) {
  const creation = buildCreation();
  const [active, change] = useState(0),
    [query, search] = useState("");
  const [platform, select] = useState(creation[0][1][0]?.platform || "");
  const categories = groupsFor(platform);
  const [sub, choose] = useState(Object.keys(categories)[0]);
  const groups = !query && active === 0;
  const list = query
    ? creation
        .flatMap((x) => x[1])
        .filter((it) =>
          [it.source, it.group, it.label].join(" ").includes(query),
        )
    : groups
      ? creation[0][1].filter((x) => x.platform === platform && x.group === sub)
      : creation[active][1];
  return (
    <Floating
      kind={groups ? "nodeMenu grouped" : "nodeMenu"}
      point={point}
      close={close}
    >
      <input
        autoFocus
        placeholder="搜索并添加节点"
        value={query}
        onChange={(e) => search(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing && list[0])
            add(list[0]);
        }}
      />
      <div className="menuBody">
        <div>
          {creation.map(([name], i) => (
            <button
              key={name}
              className={!query && active === i ? "active" : ""}
              onMouseEnter={() => {
                if (!query) change(i);
              }}
              onClick={() => {
                change(i);
                search("");
              }}
            >
              {name}
              <span>›</span>
            </button>
          ))}
        </div>
        {groups && (
          <>
            <div>
              {Object.entries(sourceChoices()).map(([id, label]) => (
                <button
                  key={id}
                  className={platform === id ? "active" : ""}
                  onMouseEnter={() => {
                    select(id);
                    choose(Object.keys(groupsFor(id))[0]);
                  }}
                  onClick={() => {
                    select(id);
                    choose(Object.keys(groupsFor(id))[0]);
                  }}
                >
                  {label} <span>›</span>
                </button>
              ))}
            </div>
            <div>
              {Object.keys(categories).map((g) => (
                <button
                  key={g}
                  className={sub === g ? "active" : ""}
                  onMouseEnter={() => choose(g)}
                  onClick={() => choose(g)}
                >
                  {g} <span>›</span>
                </button>
              ))}
            </div>
          </>
        )}
        <div key={active + query}>
          {list.map((item) => (
            <button
              title={hints[item.type]}
              key={[item.type, item.platform, item.event].join("/")}
              onClick={() => add(item)}
            >
              {query && item.source ? item.source + " · " : ""}
              {item.label}
            </button>
          ))}
          {!list.length && <p>没有匹配项</p>}
        </div>
      </div>
    </Floating>
  );
}
