export default {
  simulate: true,
  id: "local",
  label: "本次局部变量",
  defaults: { name: "temp", value: "1" },
  ports: ["next"],
  hint: "变量只在本次执行中有效，列表入队时会一同保存。",
  order: 14,
  run({ get, c, name, check }) {
    const target = c.local,
      v = get("value");
    if (!["string", "number", "boolean"].includes(typeof v))
      throw Error("变量需为文本、数字或布尔值");
    target[name] = check(v);
  },
};
