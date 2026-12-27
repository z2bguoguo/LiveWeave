export default {
  id: "math",
  label: "运算 / 比较",
  defaults: { a: "0", op: "+", b: "1" },
  ports: ["out"],
  hint: "选择中文运算方式，按左值和右值的顺序计算，比较结果为真或假。",
  order: 5,
  run({ get, d, call, binary }) {
    return call(binary, d.op, get("a"), get("b"));
  },
};
