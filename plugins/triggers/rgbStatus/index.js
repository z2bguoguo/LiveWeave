export default {
  family: "openrgb",
  id: "rgbStatus",
  label: "灯光服务连接变化",
  group: "OpenRGB",
  ports: ["online", "controllers"],
  portNames: { online: "服务已连接", controllers: "控制器数量" },
  hint: "OpenRGB 连接成功或断开时触发。",
};
