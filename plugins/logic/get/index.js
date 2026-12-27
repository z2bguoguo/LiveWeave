export default {
  id: "get",
  label: "读取变量",
  defaults: { name: "score" },
  ports: ["out"],
  hint: "按名称读取全局变量，未设置时返回零。",
  order: 2,
  run({ c, name, read }) {
    return read(c.v, name) ?? 0;
  },
};
