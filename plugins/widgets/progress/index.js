export default {
  id: "progress",
  label: "进度条",
  defaults: { text: "{{v.total || 0}}" },
  properties: {},
  render({ h, w, data, rich, content, preview, trigger, fire, clock }) {
    return h("div", {
      style: {
        background: w.accent,
        width:
          Math.min(100, Math.max(0, (100 * Number(content)) / w.max)) + "%",
        height: "100%",
        borderRadius: w.radius,
      },
    });
  },
};
