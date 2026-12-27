export default {
  id: "literal",
  label: "常量 / 表达式",
  defaults: { value: "1" },
  ports: ["out"],
  hint: "输入常量或组合变量与运算。结果可连接到多个数据输入。",
  order: 4,
  run({ get }) {
    return get("value");
  },
};
