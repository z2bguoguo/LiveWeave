export default {
  id: "text",
  label: "文本",
  defaults: { text: "{{e.user}}  {{e.text}}" },
  properties: {},
  render({ h, w, data, rich, content, preview, trigger, fire, clock }) {
    return rich();
  },
};
