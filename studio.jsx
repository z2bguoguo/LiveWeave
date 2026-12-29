import React, { useEffect, useState, useRef, useLayoutEffect } from "react";
import { modules } from "./public/schema.js";
import { RegionEditor } from "./region.jsx";
export const views = new Map();
export function NoticeLayer({ w, c, preview, children, ...attrs }) {
  const [queue, set] = useState([]),
    el = useRef(),
    current = queue[0];
  useEffect(() => {
    function receive(e) {
      if (e.detail.id !== w.id) return;
      set((old) =>
        w.policy === "立即替换"
          ? [e.detail]
          : w.policy === "显示时忽略" && old.length
            ? old
            : [...old, e.detail].slice(0, 40),
      );
    }
    window.addEventListener("studio-notify", receive);
    return () => window.removeEventListener("studio-notify", receive);
  }, [w.id, w.policy]);
  useLayoutEffect(() => {
    if (!current) return;
    const finish = () =>
      set((old) => (old[0] === current ? old.slice(1) : old));
    let anim;
    try {
      const [frames, time] = views.get(w.kind).animation(w, c);
      el.current.style.visibility = time.delay ? "hidden" : "visible";
      anim = el.current.animate(frames, time);
      const timer = setTimeout(() => {
        if (el.current) el.current.style.visibility = "visible";
      }, time.delay);
      anim.onfinish = finish;
      return () => {
        clearTimeout(timer);
        anim.cancel();
        if (el.current) el.current.style.visibility = "visible";
      };
    } catch {
      finish();
    }
  }, [current, w, c]);
  if (!current && !preview) return null;
  return (
    <div
      {...attrs}
      ref={el}
      style={{
        ...attrs.style,
        boxShadow: "0 3px " + w.blur + "px " + w.shadow,
        pointerEvents: preview ? "auto" : "none",
      }}
    >
      {children(current)}
    </div>
  );
}
function PluginSelect({ field, path, api, value, change }) {
  const [manual, edit] = useState(false);
  const [rows, setRows] = useState(field.options || []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function refresh() {
    setBusy(true);
    setError("");
    try {
      const { options } = await api(path);
      if (
        !Array.isArray(options) ||
        !options.every(
          (row) =>
            typeof row?.value === "string" && typeof row.label === "string",
        )
      )
        throw Error("选项列表格式错误");
      setRows(options);
      if (!options.length) setError("没有找到可选项");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <div className="line">
        <label style={{ flex: 1, minWidth: 0 }}>
          {field.label}
          <select
            value={
              field.editable &&
              (manual || !rows.some((row) => row.value === String(value)))
                ? "__manual"
                : value
            }
            onChange={(e) => {
              const v = e.target.value;
              if (v === "__manual") {
                edit(true);
                return;
              }
              edit(false);
              change(v);
            }}
            disabled={busy}
          >
            {field.placeholder && <option value="">{field.placeholder}</option>}
            {!field.editable &&
              value &&
              !rows.some((row) => row.value === String(value)) && (
                <option value={value}>{value}（请刷新确认）</option>
              )}
            {rows.map((row) => (
              <option key={row.value} value={row.value}>
                {row.label}
              </option>
            ))}
            {field.editable && <option value="__manual">自定义输入</option>}
          </select>
        </label>
        {field.refresh && (
          <button type="button" onClick={refresh} disabled={busy}>
            {busy ? "读取中…" : field.refresh}
          </button>
        )}
      </div>
      {field.editable &&
        (manual || !rows.some((row) => row.value === String(value))) && (
          <input
            aria-label={field.label + " 自定义"}
            type={field.type || "text"}
            value={value}
            step="any"
            onChange={(e) => change(e.target.value)}
          />
        )}
      {error && <small role="alert">{error}</small>}
    </div>
  );
}

export function PluginPanel({ category, id, api, info, live }) {
  const p = modules[category][id],
    key = category + "/" + id;
  const [values, set] = useState(() => ({
      ...Object.fromEntries(
        Object.entries(p.settings || {}).map(([k, f]) => [k, f.default ?? ""]),
      ),
      ...info.settings[key],
    })),
    [message, status] = useState(""),
    [busy, wait] = useState(false);
  const [editing, open] = useState(false);
  const regions = Object.keys(p.settings || {}).filter(
    (k) =>
      p.settings[k].region &&
      Object.entries(p.settings[k].when || {}).every(
        ([name, want]) => values[name] === want,
      ),
  );
  async function run(action, valuesOverride = values, propagate = false) {
    const values = valuesOverride;
    wait(true);
    try {
      await api("plugin/" + action, {
        id,
        category,
        values: action === "connect" ? values : {},
      });
      const safe = Object.fromEntries(
        Object.entries(values).filter(
          ([k]) => p.settings[k].type !== "password",
        ),
      );
      info.settings[key] = safe;
      set(safe);
      status(action === "connect" ? "连接请求已完成" : "已断开");
    } catch (e) {
      status(e.message);
      if (propagate) throw e;
    } finally {
      wait(false);
    }
  }
  const state = live.state.devices?.[id] || {};
  return (
    <article className="modulePanel">
      <h2>{p.label}</h2>
      <p>{p.description}</p>
      {regions.length > 0 && (
        <div className="line" style={{ flexWrap: "wrap" }}>
          <button
            className="purple"
            disabled={busy}
            onClick={() => run("connect")}
          >
            {state.connected ? "重新连接" : "连接采集"}
          </button>
          {regions.map((k) => (
            <button
              key={k}
              disabled={!state.connected || busy}
              onClick={() => open(k)}
            >
              {p.settings[k].region.label || "可视化调整"}
            </button>
          ))}
          <span>{state.state || message}</span>
          {state.connected && (
            <button onClick={() => run("disconnect")}>断开采集</button>
          )}
        </div>
      )}
      {editing && regions.includes(editing) && (
        <RegionEditor
          key={editing}
          api={api}
          path={`plugin/preview/${category}/${id}`}
          spec={p.settings[editing].region}
          profile={editing}
          values={values}
          close={() => open(false)}
          apply={(next) => run("connect", next, true)}
        />
      )}
      {Object.entries(p.settings || {})
        .filter(
          ([, f]) =>
            !f.when ||
            Object.entries(f.when).every(
              ([name, want]) => values[name] === want,
            ),
        )
        .map(([k, f]) =>
          f.refresh || Array.isArray(f.options) ? (
            <PluginSelect
              key={k}
              field={f}
              api={api}
              path={`plugin/options/${category}/${id}/${k}`}
              value={values[k] ?? ""}
              change={(value) => set((old) => ({ ...old, [k]: value }))}
            />
          ) : (
            <label key={k}>
              {f.label}
              <input
                type={f.type || "text"}
                autoComplete="off"
                value={values[k] ?? ""}
                onChange={(e) => set({ ...values, [k]: e.target.value })}
              />
            </label>
          ),
        )}
      <div className="line">
        <button
          className="purple"
          disabled={busy}
          onClick={() => run("connect")}
        >
          连接
        </button>
        <button onClick={() => run("disconnect")}>断开</button>
      </div>
      <p>{message}</p>
      {category === "devices" ? (
        <>
          <h3>{state.connected ? "已连接" : "未连接"}</h3>
          {state.devices?.map((d, i) => (
            <p key={i}>
              {i} · {d.name} · {d.leds} 颗灯珠
            </p>
          ))}
          {Object.entries(p.variables || {})
            .filter(([k]) => k !== "connected")
            .map(([k, t]) => (
              <p key={k}>
                {t}　{String(state[k] ?? "—")}
              </p>
            ))}
        </>
      ) : (
        <p>{live.sources?.[id] || "未连接"}</p>
      )}
    </article>
  );
}
const presets = [
  "1920x1080",
  "1280x720",
  "2560x1440",
  "3840x2160",
  "1080x1920",
  "720x1280",
  "1080x1080",
  "1024x768",
];
export function Resolution({ c, set }) {
  const [scale, toggle] = useState(false),
    size = c.width + "x" + c.height;
  return (
    <>
      <label>
        画布分辨率
        <select
          value={presets.includes(size) ? size : ""}
          onChange={(e) => {
            if (!e.target.value) return;
            const [width, height] = e.target.value.split("x").map(Number);
            const x = width / c.width,
              y = height / c.height,
              z = Math.min(x, y);
            const widgets =
              scale && Number.isFinite(z) && x > 0 && y > 0
                ? c.widgets.map((w) => ({
                    ...w,
                    x: Math.round(w.x * x),
                    y: Math.round(w.y * y),
                    w: Math.max(1, Math.round(w.w * x)),
                    h: Math.max(1, Math.round(w.h * y)),
                    size: Math.max(1, Math.round(w.size * z)),
                    padding: Math.round(w.padding * z),
                    radius: Math.round(w.radius * z),
                  }))
                : c.widgets;
            set({ ...c, width, height, widgets });
          }}
        >
          <option value="">自定义（下方输入）</option>
          {presets.map((s) => (
            <option key={s} value={s}>
              {s.replace("x", " × ")}
            </option>
          ))}
        </select>
      </label>
      <label className="inline">
        <input
          type="checkbox"
          checked={scale}
          onChange={(e) => toggle(e.target.checked)}
        />
        预设同步缩放图层
      </label>
    </>
  );
}
export function SoundLibrary({ sounds, set, api }) {
  const [error, show] = useState("");
  return (
    <article className="modulePanel">
      <h2>音效库</h2>
      <p>
        上传 WAV、MP3、OGG 或 M4A，单个文件最多 16
        MiB。用「播放音效」节点选择文件和播放位置。若浏览器限制自动播放，请先在播放端点击一次。
      </p>
      <input
        aria-label="上传音效"
        type="file"
        accept=".wav,.mp3,.ogg,.m4a"
        onChange={async (e) => {
          const file = e.target.files[0];
          e.target.value = "";
          if (!file) return;
          try {
            if (file.size > 16777216) throw Error("文件超过 16 MiB");
            const url = await new Promise((ok, fail) => {
              const r = new FileReader();
              r.onload = () => ok(r.result);
              r.onerror = () => fail(Error("无法读取文件"));
              r.readAsDataURL(file);
            });
            const result = await api("sounds/upload", {
              name: file.name,
              data: url.split(",")[1],
            });
            set(result.sounds);
            show("已添加 " + file.name);
          } catch (e) {
            show(e.message);
          }
        }}
      />
      <p>{error}</p>
      {sounds.map((s) => (
        <div className="soundRow" key={s.id}>
          <span>{s.name}</span>
          <audio preload="none" controls src={"/sounds/" + s.id} />
        </div>
      ))}
    </article>
  );
}
export function effects(ev, overlay, toast) {
  ev.addEventListener("notify", (e) => {
    if (overlay)
      window.dispatchEvent(
        new CustomEvent("studio-notify", { detail: JSON.parse(e.data) }),
      );
  });
  ev.addEventListener("sound", (e) => {
    const v = JSON.parse(e.data);
    if (v.destination !== (overlay ? "overlay" : "desk")) return;
    const audio = new Audio("/sounds/" + v.id);
    audio.volume = v.volume / 100;
    audio
      .play()
      .catch(() => toast("音效未播放，请检查文件及浏览器的自动播放权限"));
  });
}
