import React, { useRef, useState } from "react";
import { sample } from "./plugins/logic/curve/sample.js";
export function CurveEditor({ points, mode, on }) {
  const [selected, select] = useState(0),
    drag = useRef();
  const i = Math.min(selected, points.length - 1),
    last = points.length - 1,
    end = points[last][0];
  const ys = points.map((p) => p[1]);
  const min = Math.min(0, ...ys),
    max = Math.max(1, ...ys);
  const x = (t) => 12 + (212 * t) / end,
    y = (v) => 104 - (90 * (v - min)) / (max - min);
  function replace(j, t, v) {
    if (!Number.isFinite(t) || !Number.isFinite(v)) return;
    t =
      j === 0
        ? 0
        : Math.max(
            points[j - 1][0] + 1,
            Math.min((points[j + 1]?.[0] ?? 3600001) - 1, Math.round(t)),
          );
    on(points.map((p, k) => (k === j ? [t, v] : p)));
  }
  function locate(e) {
    const box = e.currentTarget.getBoundingClientRect();
    const { lo, hi } = drag.current || { lo: min, hi: max };
    const t = Math.round(
      ((((e.clientX - box.left) * 236) / box.width - 12) * end) / 212,
    );
    const v =
      lo +
      ((104 - ((e.clientY - box.top) * 122) / box.height) * (hi - lo)) / 90;
    return [t, +Math.max(lo, Math.min(hi, v)).toFixed(3)];
  }
  function add(t, v) {
    if (
      points.length >= 256 ||
      t <= 0 ||
      t >= end ||
      points.some((p) => p[0] === t)
    )
      return;
    const j = points.findIndex((p) => p[0] > t);
    select(j);
    on([...points.slice(0, j), [t, v], ...points.slice(j)]);
  }
  const line = points.slice(1).flatMap(([t, v], j) => {
    const [a, b] = points[j];
    if (mode === "保持")
      return [
        [a, b],
        [t, b],
        [t, v],
      ];
    return Array.from({ length: 17 }, (_, k) => {
      const u = a + ((t - a) * k) / 16;
      return [u, sample(points, u, mode)];
    });
  });
  return (
    <div
      className="curveEditor nodrag nopan nowheel"
      title="单击空白添加关键帧，拖动圆点调整，也可在下方精确输入。"
    >
      <div>
        触发值 {max} <span style={{ float: "right" }}>时长 {end} 毫秒</span>
      </div>
      <svg
        viewBox="0 0 236 122"
        style={{
          width: "100%",
          display: "block",
          touchAction: "none",
          background: "#121623",
          borderRadius: 8,
          cursor: "crosshair",
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          const j = e.target.dataset.point;
          if (j === undefined) return add(...locate(e));
          select(+j);
          drag.current = { j: +j, lo: min, hi: max };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const [t, v] = locate(e);
          const j = drag.current.j;
          replace(j, j === last ? end : t, v);
        }}
        onLostPointerCapture={() => (drag.current = null)}
      >
        {[0, 1, 2, 3, 4].map((j) => (
          <path
            key={j}
            stroke="#343b52"
            d={`M12 ${14 + 22.5 * j}h212 M${12 + 53 * j} 14v90`}
          />
        ))}
        <polyline
          stroke="#66dfc8"
          strokeWidth={2}
          fill="none"
          points={line.map(([t, v]) => x(t) + "," + y(v)).join(" ")}
        />
        {points.map(([t, v], j) => (
          <circle
            key={j}
            cx={x(t)}
            cy={y(v)}
            data-point={j}
            r={j === i ? 6 : 5}
            stroke="#141d2e"
            fill={j === i ? "#ffd583" : "#87afff"}
            style={{ cursor: "grab" }}
          >
            <title>
              {t} 毫秒 · {v}
            </title>
          </circle>
        ))}
      </svg>
      <div>
        最低 {min} · 第 {i + 1} / {points.length} 点
      </div>
      {["时间（毫秒）", "触发值"].map((label, k) => (
        <label key={label}>
          {label}
          <input
            aria-label={label}
            type="number"
            step={k ? "any" : 1}
            disabled={!k && !i}
            key={i + ":" + points[i][k]}
            defaultValue={points[i][k]}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
            onBlur={(e) => {
              const v = e.target.valueAsNumber;
              e.target.value = points[i][k];
              if (Number.isFinite(v))
                replace(i, k ? points[i][0] : v, k ? v : points[i][1]);
            }}
          />
        </label>
      ))}
      <div style={{ display: "flex", gap: 4 }}>
        <button disabled={!i} onClick={() => select(i - 1)}>
          上一点
        </button>
        <button disabled={i === last} onClick={() => select(i + 1)}>
          下一点
        </button>
        <button
          disabled={!i || points.length <= 2}
          onClick={() => {
            select(i - 1);
            on(points.filter((_, j) => j !== i));
          }}
        >
          删除
        </button>
      </div>
    </div>
  );
}
