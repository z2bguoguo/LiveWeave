export default {
  id: "length",
  label: "列表长度",
  defaults: { name: "queue" },
  ports: ["out"],
  hint: "统计指定列表当前有多少行，输出数字。",
  order: 3,
  run({ c, name, read }) {
    return read(c.lists, name)?.length ?? 0;
  },
};
