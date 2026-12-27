export default {
  id: "notice",
  label: "通知弹窗",
  defaults: {
    text: "{{e.avatar}}  {{e.user}}  {{e.text}}",
    duration: 4,
    fade: 350,
    delay: 0,
    motion: "固定显示",
    easing: "ease-out",
    policy: "依次排队",
    distance: 240,
    shadow: "#111122",
    blur: 15,
    h: 108,
    w: 530,
    alpha: 94,
  },
  properties: {
    motion: {
      label: "动画",
      options: [
        "固定显示",
        "淡入淡出",
        "从左到右",
        "从右到左",
        "从上到下",
        "从下到上",
        "左侧滑入",
        "右侧滑入",
        "上方滑入",
        "下方滑入",
        "缩放",
        "弹跳",
      ],
    },
    duration: { label: "显示秒数", type: "number" },
    delay: { label: "延迟秒数", type: "number" },
    fade: { label: "进出毫秒", type: "number" },
    distance: { label: "滑入距离（像素）", type: "number" },
    easing: {
      label: "速度曲线",
      options: {
        linear: "匀速",
        ease: "平滑",
        "ease-in": "加速",
        "ease-out": "减速",
        "ease-in-out": "先加速后减速",
      },
    },
    policy: {
      label: "重复触发",
      options: ["依次排队", "立即替换", "显示时忽略"],
    },
    shadow: { label: "阴影颜色", type: "color" },
    blur: { label: "阴影半径", type: "number" },
  },
  render({ rich }) {
    return rich();
  },
  animation(w, c) {
    const duration = Math.min(
      600000,
      Math.max(100, Number(w.duration) * 1000 || 4000),
    );
    const delay = Math.max(0, Math.min(60000, w.delay * 1000 || 0));
    const slide = {
      从左到右: [
        [-w.x - w.w, 0],
        [c.width - w.x, 0],
      ],
      从右到左: [
        [c.width - w.x, 0],
        [-w.x - w.w, 0],
      ],
      从上到下: [
        [0, -w.y - w.h],
        [0, c.height - w.y],
      ],
      从下到上: [
        [0, c.height - w.y],
        [0, -w.y - w.h],
      ],
    }[w.motion];
    const at = ([x, y]) => ({ translate: x + "px " + y + "px" });
    const time = { duration, delay, easing: w.easing, fill: "both" };
    const visible = {
      opacity: w.opacity / 100,
      translate: "0px 0px",
      scale: "1",
    };
    if (slide) return [slide.map(at), time];
    if (w.motion === "固定显示") return [[visible, visible], time];
    const d = w.distance || 0,
      delta = {
        左侧滑入: [-d, 0],
        右侧滑入: [d, 0],
        上方滑入: [0, -d],
        下方滑入: [0, d],
      }[w.motion] || [0, 0];
    const edge = {
      ...at(delta),
      opacity: 0,
      scale: ["缩放", "弹跳"].includes(w.motion) ? "0.45" : "1",
    };
    const part = Math.min(0.45, Math.max(0, w.fade / duration || 0));
    return [
      [
        edge,
        ...(w.motion === "弹跳"
          ? [{ ...visible, scale: "1.12", offset: part * 0.7 }]
          : []),
        { ...visible, offset: part },
        { ...visible, offset: 1 - part },
        edge,
      ],
      time,
    ];
  },
};
