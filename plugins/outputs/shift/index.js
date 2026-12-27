export default {
  simulate: true,
  id: "shift",
  label: "列表操作",
  defaults: { name: "queue", method: "移除首行" },
  ports: ["next"],
  hint: "选择列表后移除首行、尾行，反转顺序或清空。",
  order: 16,
  run({ d, c, name, read }) {
    const a = read(c.lists, name) || [];
    if (d.method === "清空") a.length = 0;
    else if (d.method === "移除尾行") a.pop();
    else if (d.method === "反转") a.reverse();
    else a.shift();
  },
};
