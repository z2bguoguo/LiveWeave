export default {
  id: "branch",
  label: "条件分支",
  defaults: { condition: "e.count > 0" },
  ports: ["yes", "no"],
  hint: "根据条件成立与否，分别走“是”或“否”的执行线。",
  order: 8,
  run({ get, branch }) {
    branch(get("condition"));
  },
};
