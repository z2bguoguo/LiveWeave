export default {
  id: "rich",
  label: "富文本",
  defaults: { text: "欢迎 {{e.avatar}} {{e.user}}", h: 140 },
  properties: {},
  render({ h, w, data, rich, content, preview, trigger, fire, clock }) {
    return rich();
  },
};
