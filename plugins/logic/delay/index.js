export default {
  id: "delay",
  label: "延时",
  defaults: { ms: "500" },
  ports: ["next"],
  hint: "暂停当前执行，单位毫秒，最多等待 60 秒，其他蓝图不受影响。",
  order: 11,
  async run({ get, output, check, signal }) {
    await output(
      "delay",
      Math.min(60000, Math.max(0, check(+get("ms")))),
      signal,
    );
  },
};
