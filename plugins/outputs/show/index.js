export default {
  simulate: true,
  id: "show",
  label: "组件显隐",
  defaults: { name: "title", condition: "true" },
  ports: ["next"],
  hint: "条件为真时显示指定组件，为假时隐藏。",
  order: 17,
  run({ get, c, name }) {
    c.visible[name] = !!get("condition");
  },
};
