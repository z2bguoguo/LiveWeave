export default {
  id: "clock",
  label: "时钟",
  defaults: { text: "", format: "时:分:秒" },
  properties: {},
  render({ h, w, data, rich, content, preview, trigger, fire, clock }) {
    return clock(w.format);
  },
};
