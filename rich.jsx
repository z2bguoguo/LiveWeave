import React from "react";
import { toggleMark } from "prosemirror-commands";
import { render } from "./engine.js";
import { parts } from "./variables.js";

const color = (x) => (/^#[0-9a-f]{6}$/i.test(x) ? x : "#eeeeee");
const size = (x) => Math.min(240, Math.max(8, parseInt(x) || 24));
export const marks = {
  bold: { toDOM: () => ["strong", 0] },
  italic: { toDOM: () => ["em", 0] },
  underline: { toDOM: () => ["u", 0] },
  strike: { toDOM: () => ["s", 0] },
  ink: {
    attrs: { value: {} },
    toDOM: (m) => ["span", { style: "color:" + color(m.attrs.value) }, 0],
  },
  highlight: {
    attrs: { value: {} },
    toDOM: (m) => [
      "span",
      { style: "background-color:" + color(m.attrs.value) },
      0,
    ],
  },
  scale: {
    attrs: { value: {} },
    toDOM: (m) => [
      "span",
      { style: "font-size:" + size(m.attrs.value) + "px" },
      0,
    ],
  },
};
export function runsOf(doc) {
  const result = [];
  doc.forEach((n) =>
    result.push({
      text: n.isText ? n.text : n.attrs.raw,
      token: !n.isText,
      marks: n.marks.map((m) => m.toJSON()),
    }),
  );
  return result;
}
export function styledDoc(schema, content, text, mode, runs) {
  if (!Array.isArray(runs) || runs.map((r) => r.text).join("") !== text)
    return content(text, mode);
  try {
    return runs.flatMap((r) =>
      content(r.text, r.token ? mode : "plain").map((n) =>
        n.mark(r.marks.map((m) => schema.markFromJSON(m))),
      ),
    );
  } catch {
    return content(text, mode);
  }
}
function SafeImage({ src, fit, round, inline, preview, alt }) {
  let safe = "";
  if (/^\/media\/[0-9a-f]{64}$/.test(src)) safe = src;
  else if (/^https:\/\/[a-z0-9.-]+\.(?:hdslb|biliimg)\.com\//i.test(src))
    safe = src;
  if (!safe)
    return preview ? (
      <span className="missing">{alt || "暂无图片"}</span>
    ) : null;
  return (
    <img
      draggable={false}
      alt={alt || "图片"}
      referrerPolicy="no-referrer"
      src={safe}
      style={{
        width: inline ? "1.45em" : "100%",
        height: inline ? "1.45em" : "100%",
        verticalAlign: "middle",
        objectFit: fit || "cover",
        borderRadius: round ? "50%" : 0,
      }}
    />
  );
}
function evaluate(text, data) {
  try {
    return render(text, data);
  } catch {
    return "";
  }
}
export function RichContent({ w, data, preview, override }) {
  const text = w.text || "";
  if (w.kind === "图片")
    return (
      <SafeImage
        src={override ?? evaluate(text, data)}
        round={w.round}
        fit={w.fit}
        preview={preview}
      />
    );
  if (override != null) return String(override);
  const runs =
    Array.isArray(w.runs) && w.runs.map((r) => r.text).join("") === text
      ? w.runs
      : parts(text, "template").map((p) =>
          typeof p === "string" ? { text: p } : { text: p.raw, token: true },
        );
  return runs.map((r, i) => {
    const style = {},
      dec = [];
    for (const m of r.marks || []) {
      if (m.type === "bold") style.fontWeight = 800;
      if (m.type === "italic") style.fontStyle = "italic";
      if (m.type === "underline") dec.push("underline");
      if (m.type === "strike") dec.push("line-through");
      if (m.type === "ink") style.color = color(m.attrs?.value);
      if (m.type === "highlight") style.backgroundColor = color(m.attrs?.value);
      if (m.type === "scale") style.fontSize = size(m.attrs?.value);
    }
    style.textDecoration = dec.join(" ");
    const val = r.token ? evaluate(r.text, data) : r.text;
    const image =
      r.token &&
      (/^(?:\/media\/|https:\/\/[\w.-]+\.(?:hdslb|biliimg)\.com\/)/i.test(
        val,
      ) ||
        /^{{\s*(?:(?:e|row)\.(?:avatar|giftImage)|image_)/.test(r.text));
    return (
      <span key={i} style={style}>
        {image ? (
          <SafeImage
            src={val}
            inline
            round={r.text.includes("avatar")}
            preview={preview}
            alt={r.text.includes("avatar") ? "头像" : "图片"}
          />
        ) : (
          val
        )}
      </span>
    );
  });
}
export function Toolbar({ view, rich, upload, insert, close }) {
  function format(kind, value) {
    const v = view.current;
    if (!v) return;
    const { state } = v,
      { from, to, empty } = state.selection;
    if (kind === "clear") {
      v.dispatch(state.tr.removeMark(from, to).setStoredMarks([]));
    } else if (value) {
      const mark = state.schema.marks[kind].create({ value });
      v.dispatch(
        empty ? state.tr.addStoredMark(mark) : state.tr.addMark(from, to, mark),
      );
    } else toggleMark(state.schema.marks[kind])(state, v.dispatch);
    close();
    v.focus();
  }
  return (
    <div className="formats">
      {rich && (
        <>
          {Object.entries({
            bold: "加粗",
            italic: "斜体",
            underline: "下划线",
            strike: "删除线",
            clear: "清除格式",
          }).map(([k, t]) => (
            <button
              key={k}
              title={t}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => format(k)}
            >
              {t}
            </button>
          ))}
          <select
            title="选区字号"
            value=""
            onChange={(e) => format("scale", e.target.value)}
          >
            <option value="" disabled>
              字号
            </option>
            {[
              12, 14, 16, 18, 20, 24, 28, 32, 36, 42, 48, 56, 64, 72, 96, 120,
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          {["ink", "highlight"].map((k) => (
            <label key={k}>
              {k === "ink" ? "字色" : "底色"}
              <input
                type="color"
                defaultValue={k === "ink" ? "#aaeeff" : "#6234ae"}
                onChange={(e) => format(k, e.target.value)}
              />
            </label>
          ))}
        </>
      )}
      <label className="fileUpload">
        上传图片
        <input
          hidden
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          onChange={async (e) => {
            const file = e.target.files[0];
            e.target.value = "";
            if (!file) return;
            const item = await upload(file);
            if (view.current) insert(item);
          }}
        />
      </label>
    </div>
  );
}
