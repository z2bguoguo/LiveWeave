export default {
  id: "gate",
  label: "冷却限制",
  defaults: { name: "global", ms: "1000" },
  ports: ["yes", "no"],
  hint: "同名冷却共享计时。冷却结束走“是”，否则走“否”。",
  order: 9,
  run({ get, name, check, branch, gates }) {
    const pass = Date.now() >= (gates.get(name) || 0);
    if (pass) {
      if (gates.size >= 4096) gates.delete(gates.keys().next().value);
      gates.set(name, Date.now() + check(Number(get("ms"))));
    }
    branch(pass);
  },
};
