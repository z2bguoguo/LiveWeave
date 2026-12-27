export default {
  id: "choose",
  label: "选择值",
  defaults: { condition: "true", a: "1", b: "0" },
  ports: ["out"],
  hint: "根据条件返回两个输入值中的一个，不改变执行顺序。",
  order: 7,
  run({ get }) {
    return get("condition") ? get("a") : get("b");
  },
};
