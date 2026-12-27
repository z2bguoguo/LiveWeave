export default {
  id: "fn",
  label: "函数",
  defaults: { func: "round", value: "0" },
  ports: ["out"],
  hint: "对输入值应用所选函数。随机小数无需输入，范围为零到一，不含一。",
  order: 6,
  run({ get, d, call, funcs }) {
    return d.func === "random"
      ? Math.random()
      : call(funcs, d.func, get("value"));
  },
};
