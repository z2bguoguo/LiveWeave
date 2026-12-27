export default {
  id: "field",
  label: "读取字段",
  defaults: { path: "e.raw.data" },
  ports: ["out"],
  hint: "选择事件字段或变量，将读取的值送到结果端口。",
  order: 1,
  run({ d, c, expr }) {
    return expr(d.path, c);
  },
};
