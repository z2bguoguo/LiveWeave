export default {
  simulate: true,
  id: "device",
  label: "设备",
  defaults: {
    family: "dg",
    dgVersion: 2,
    action: "波形",
    channel: "A",
    value: "0",
    ms: "1000",
    wave: "BUBBLE",
  },
  ports: ["next"],
  hint: "选择外设与操作。普通控制需要先在外设页授权；急停会锁定本地输出并请求设备停止，结束这条执行线。",
  order: 20,
  async run({ c, d, output, signal, n, peripherals, inputFields, readInput }) {
    const op = { family: d.family, action: d.action };
    for (const key of inputFields(n.type, d).slice(2)) {
      const field = peripherals[d.family].fields?.[key];
      const value = readInput(key, field);
      op[key] =
        ["value", "ms"].includes(key) || field?.type === "number"
          ? Number(value)
          : value;
    }
    await output("device", op, signal, c.devices?.[d.family]);
    if (d.action === "急停") return false;
  },
};
