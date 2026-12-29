import { setTimeout as wait } from "node:timers/promises";
import { sample } from "./sample.js";
export function validatePoints(points) {
  if (
    !Array.isArray(points) ||
    points.length < 2 ||
    points.length > 256 ||
    points[0]?.[0] !== 0 ||
    !points.every(
      (p, i) =>
        Array.isArray(p) &&
        Number.isSafeInteger(p[0]) &&
        (!i || p[0] > points[i - 1][0]) &&
        p[0] <= 3600000 &&
        Number.isFinite(p[1]),
    )
  )
    throw Error("曲线需 2 至 256 个点，时间从零递增，最长一小时");
}
export default {
  id: "curve",
  label: "时间曲线",
  hint: "横轴为毫秒，纵轴为输出值。每帧执行一次下游，结束后走完成。下游耗时过长时跳过过期中间帧。",
  defaults: {
    points: [
      [0, 0],
      [500, 100],
      [1000, 0],
    ],
    fps: "30",
    interpolation: "线性",
  },
  fields: {
    points: {
      label: "关键帧",
      type: "curve",
      hint: "点击空白加点，拖动圆点调整时间与取值，或在下方精确输入。最后一点决定时长。",
    },
    fps: {
      label: "每秒帧数",
      socket: true,
      hint: "1 至 120 帧，首尾值始终输出。",
    },
    interpolation: {
      label: "插值方式",
      options: ["线性", "平滑", "保持"],
      hint: "保持模式到达下一个关键帧才切换数值。",
    },
  },
  ports: ["body", "next", "curveValue", "elapsed", "frameIndex"],
  portNames: {
    body: "每帧执行",
    next: "完成",
    curveValue: "触发值",
    elapsed: "时间毫秒",
    frameIndex: "帧序号",
  },
  validate(d) {
    validatePoints(d.points);
  },
  async run({ d, get, c, signal, body, publish, simulation, check }) {
    validatePoints(d.points);
    const fps = +get("fps"),
      end = d.points.at(-1)[0];
    if (!Number.isFinite(fps) || fps < 1 || fps > 120)
      throw Error("曲线帧率须在 1 至 120 之间");
    const start = performance.now(),
      last = Math.ceil((end * fps) / 1000);
    for (let i = 0; i <= last && !signal.aborted; i++) {
      if (i && !simulation) {
        const due = start + Math.min(end, (i * 1000) / fps);
        const delay = due - performance.now();
        if (delay > 0) await wait(Math.ceil(delay), null, { signal });
        i = Math.min(
          last,
          Math.max(i, Math.floor(((performance.now() - start) * fps) / 1000)),
        );
      }
      const t = Math.min(end, (i * 1000) / fps),
        value = check(sample(d.points, t, d.interpolation));
      Object.assign(c.local, { 曲线值: value, 曲线时间: t, 曲线帧: i });
      publish({ curveValue: value, elapsed: t, frameIndex: i });
      await body();
    }
  },
};
