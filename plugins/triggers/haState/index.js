export default {
  family: "ha",
  id: "haState",
  label: "实体状态变化",
  group: "Home Assistant",
  ports: ["entityId", "oldState", "newState"],
  portNames: { entityId: "实体编号", oldState: "原状态", newState: "新状态" },
  hint: "监控实体的状态发生变化时触发。",
};
