export default {
  simulate: true,
  id: "label",
  label: "更新组件内容",
  defaults: { name: "title", template: "{{e.user}}" },
  ports: ["next"],
  hint: "按组件名称覆盖文字或图片来源，展示页同步刷新。",
  order: 18,
  run({ get, c, name, check }) {
    c.labels[name] = check(String(get("template")));
  },
};
