export default {
  id: "image",
  label: "图片",
  defaults: {
    w: 200,
    h: 200,
    padding: 0,
    alpha: 0,
    text: "{{e.avatar}}",
    fit: "cover",
    round: true,
  },
  properties: {},
  render({ h, w, data, rich, content, preview, trigger, fire, clock }) {
    return rich();
  },
};
