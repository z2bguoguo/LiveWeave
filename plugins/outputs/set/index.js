export default {
  simulate: true,
  id: "set",
  label: "写入变量",
  defaults: { name: "score", value: "1" },
  ports: ["next"],
  hint: "把数值、文本或图片地址写入全局变量，重启后保留。",
  order: 12,
  run({ get, c, name, check }) {
    const target = c.v,
      v = get("value");
    if (!["string", "number", "boolean"].includes(typeof v))
      throw Error("变量需为文本、数字或布尔值");
    target[name] = check(v);
  },
};
