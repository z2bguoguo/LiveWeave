import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
const clamp = (n, a, b) => Math.max(a, Math.min(n, b));
function initial(spec, profile, values, w, h) {
  const a = spec.adaptive?.[profile];
  const key = a && Math.abs(w / h - a.aspect) < 0.015 ? a.preset : profile;
  const pct = spec.presets[key] || spec.fields.map((k) => Number(values[k]));
  const px = pct.map((v, i) => Math.round(((v || 0) * (i % 2 ? h : w)) / 100));
  return limit(px, w, h);
}
function limit([x, y, w, h], W, H) {
  x = clamp(Math.round(x), 0, W - 1);
  y = clamp(Math.round(y), 0, H - 1);
  return [x, y, clamp(Math.round(w), 1, W - x), clamp(Math.round(h), 1, H - y)];
}

export function RegionEditor({
  api,
  path,
  spec,
  profile,
  values,
  close,
  apply,
}) {
  const dialog = useRef(),
    canvas = useRef(),
    drag = useRef(),
    first = useRef(),
    active = useRef(false);
  const [paused, pause] = useState(false),
    [frame, show] = useState(null),
    [box, setBox] = useState(null),
    [error, warn] = useState(""),
    [view, setView] = useState(null),
    [saving, save] = useState(false);
  const W = frame?.width,
    H = frame?.height;
  const area = view || [0, 0, W, H];
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (paused || saving) return;
    let stopped = false,
      timer;
    async function poll() {
      if (stopped) return;
      if (!document.hidden && !active.current) {
        active.current = true;
        try {
          const { width, height, jpeg } = await api(path);
          if (stopped) return;
          if (!jpeg || !(width > 0 && height > 0)) throw Error("预览帧不可用");
          const image = new Image();
          image.src = "data:image/jpeg;base64," + jpeg;
          await image.decode();
          if (stopped) return;
          const size = width + "x" + height;
          if (first.current !== size) {
            first.current = size;
            setView(null);
            setBox(initial(spec, values[profile], values, width, height));
          }
          show({ width, height, image });
          warn("");
        } catch (e) {
          if (!stopped) warn(e.message);
        } finally {
          active.current = false;
        }
      }
      if (!stopped) timer = setTimeout(poll, 330);
    }
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [paused, saving, api, path]);
  useLayoutEffect(() => {
    if (!frame || !box) return;
    const el = canvas.current;
    function paint() {
      const [ax, ay, aw, ah] = area,
        [x, y, w, h] = box;
      const { image } = frame;
      const ratio = window.devicePixelRatio || 1;
      el.width = Math.round(el.clientWidth * ratio);
      el.height = Math.round(el.clientHeight * ratio);
      const c = el.getContext("2d"),
        sx = el.width / aw,
        sy = el.height / ah;
      c.imageSmoothingEnabled = aw > el.width;
      c.drawImage(
        image,
        (ax * image.width) / W,
        (ay * image.height) / H,
        (aw * image.width) / W,
        (ah * image.height) / H,
        0,
        0,
        el.width,
        el.height,
      );
      const l = (x - ax) * sx,
        t = (y - ay) * sy,
        r = l + w * sx,
        b = t + h * sy;
      c.fillStyle = "rgba(5,8,18,.24)";
      c.beginPath();
      c.rect(0, 0, el.width, el.height);
      c.rect(l, t, r - l, b - t);
      c.fill("evenodd");
      c.lineWidth = 1.5 * ratio;
      c.strokeStyle = "#42f7e0";
      c.strokeRect(l, t, r - l, b - t);
      for (const X of [l, r])
        for (const Y of [t, b]) {
          c.fillStyle = "#fff";
          c.fillRect(X - 3 * ratio, Y - 3 * ratio, 6 * ratio, 6 * ratio);
        }
    }
    const obs = new ResizeObserver(paint);
    obs.observe(el);
    paint();
    return () => obs.disconnect();
  }, [frame, box, view]);
  function pos(e) {
    const rect = canvas.current.getBoundingClientRect();
    return [
      area[0] + ((e.clientX - rect.left) * area[2]) / rect.width,
      area[1] + ((e.clientY - rect.top) * area[3]) / rect.height,
    ];
  }
  function down(e) {
    if (e.button !== 0 || !box) return;
    const [mx, my] = pos(e),
      [x, y, w, h] = box;
    const margin = (7 * area[2]) / canvas.current.clientWidth;
    const near =
      mx >= x - margin &&
      mx <= x + w + margin &&
      my >= y - margin &&
      my <= y + h + margin;
    let dx = 0,
      dy = 0;
    if (near) {
      if (Math.min(Math.abs(mx - x), Math.abs(mx - x - w)) <= margin)
        dx = mx < x + w / 2 ? -1 : 1;
      if (
        Math.min(Math.abs(my - y), Math.abs(my - y - h)) <=
          Math.min(margin, h / 3) ||
        (dx && h < margin)
      )
        dy = my < y + h / 2 ? -1 : 1;
    }
    drag.current = { mx, my, box, dx, dy, near };
    canvas.current.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (!drag.current) return;
    const {
      mx,
      my,
      box: [x, y, w, h],
      dx,
      dy,
      near,
    } = drag.current;
    const [a, b] = pos(e);
    let l = x,
      r = x + w,
      t = y,
      d = y + h;
    if (!near) {
      l = Math.min(mx, a);
      r = Math.max(mx, a);
      t = Math.min(my, b);
      d = Math.max(my, b);
    } else if (!dx && !dy) {
      setBox(
        limit(
          [clamp(x + a - mx, 0, W - w), clamp(y + b - my, 0, H - h), w, h],
          W,
          H,
        ),
      );
      return;
    } else {
      if (dx < 0) l = Math.min(r - 1, x + a - mx);
      if (dx > 0) r = Math.max(l + 1, r + a - mx);
      if (dy < 0) t = Math.min(d - 1, y + b - my);
      if (dy > 0) d = Math.max(t + 1, d + b - my);
    }
    l = Math.max(0, l);
    t = Math.max(0, t);
    setBox(limit([l, t, r - l, d - t], W, H));
  }
  function zoom() {
    const [x, y, w, h] = box;
    const width = Math.min(W, Math.max(80, w * 1.35, (h * 1.35 * W) / H)),
      height = (width * H) / W;
    setView([
      clamp(x + w / 2 - width / 2, 0, W - width),
      clamp(y + h / 2 - height / 2, 0, H - height),
      width,
      height,
    ]);
  }
  async function commit() {
    const next = { ...values, [profile]: spec.custom };
    spec.fields.forEach(
      (key, i) =>
        (next[key] = Number(((box[i] * 100) / (i % 2 ? H : W)).toFixed(6))),
    );
    save(true);
    try {
      await apply(next);
      close();
    } catch (e) {
      warn(e.message);
      save(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-label={spec.label || "可视化调整"}
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) close();
      }}
      style={{
        background: "#171b27",
        color: "#e7e9f2",
        border: "1px solid #464e63",
        borderRadius: 14,
        width: "min(96vw,1500px)",
        maxWidth: "96vw",
        padding: 18,
      }}
    >
      <div className="line" style={{ flexWrap: "wrap" }}>
        <h2>
          {spec.label || "可视化调整"}　
          {paused ? "已定格" : frame ? "实时预览" : "等待画面"}
        </h2>
        <button
          className="purple"
          disabled={!frame}
          onClick={() => pause(!paused)}
        >
          {paused ? "恢复实时画面" : "暂停并定格"}
        </button>
        <button disabled={!frame} onClick={zoom}>
          放大检测框
        </button>
        <button disabled={!frame} onClick={() => setView(null)}>
          完整画面
        </button>
        <button disabled={saving} onClick={close}>
          取消
        </button>
      </div>
      {error && (
        <p role="alert" style={{ color: "#ffa67b" }}>
          {error}
        </p>
      )}
      {frame && box && (
        <>
          <canvas
            ref={canvas}
            aria-label="拖动选择检测区域"
            onPointerDown={down}
            onPointerMove={move}
            onLostPointerCapture={() => (drag.current = null)}
            style={{
              display: "block",
              width: "min(100%, " + (61 * W) / H + "vh)",
              height: "auto",
              aspectRatio: W + "/" + H,
              margin: "auto",
              cursor: "crosshair",
              touchAction: "none",
            }}
          />
          <div className="line" style={{ flexWrap: "wrap" }}>
            <span>
              {W} × {H}　像素
            </span>
            {["左 X", "上 Y", "宽", "高"].map((name, i) => (
              <label key={i} style={{ flex: "1 1 80px" }}>
                {name}
                <input
                  type="number"
                  min={i < 2 ? 0 : 1}
                  value={box[i]}
                  onChange={(e) => {
                    const v = box.slice();
                    v[i] = Number(e.target.value);
                    setBox(limit(v, W, H));
                  }}
                />
              </label>
            ))}
            <button
              onClick={() => {
                setView(null);
                setBox(initial(spec, values[profile], values, W, H));
              }}
            >
              还原
            </button>
            <button disabled={saving} className="purple" onClick={commit}>
              应用并保存
            </button>
          </div>
          <small>
            在框外拖动重画，框内拖动移动，拖边角缩放。定格只暂停预览，后台检测继续。应用后保存为自定义位置，重建血量基线。
          </small>
        </>
      )}
    </dialog>
  );
}
