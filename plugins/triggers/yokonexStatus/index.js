export default {
  id: "yokonexStatus",
  family: "yokonex",
  label: "远控连接变化",
  group: "役次元",
  ports: ["yokonexOnline", "yokonexState"],
  portNames: { yokonexOnline: "役次元已连接", yokonexState: "役次元连接状态" },
  hint: "役次元 IM 就绪或连接断开时触发。手机设备的实际状态请在 App 确认。",
};
