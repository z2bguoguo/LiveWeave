export default {
  id: "chance",
  label: "随机分支",
  defaults: { percent: "50" },
  ports: ["yes", "no"],
  hint: "按百分比随机分支，例如输入 25 代表四分之一概率走“是”。",
  order: 10,
  run({ get, branch }) {
    branch(Math.random() * 100 < get("percent"));
  },
};
