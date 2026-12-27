export default {
  simulate: true,
  id: "add",
  label: "累加变量",
  defaults: { name: "score", value: "1" },
  ports: ["next"],
  hint: "将输入数值加到全局变量，负数会扣减。",
  order: 13,
  run({ get, c, name, read, check }) {
    const target = c.v,
      v = check(Number(read(target, name) ?? 0) + Number(get("value")));
    if (!["string", "number", "boolean"].includes(typeof v))
      throw Error("变量需为文本、数字或布尔值");
    target[name] = check(v);
  },
};
