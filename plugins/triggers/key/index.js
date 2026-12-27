import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
export default {
  id: "key",
  label: "快捷键",
  group: "本地控制",
  ports: ["key"],
  fields: ["scope", "key"],
  order: 16,
  match: ({ e, d, kind, emergency }) =>
    e.key === d.key &&
    (kind !== "global" || (d.scope === "global" && !emergency)),
  register({ config, emergencySources, keys, log, journal, emit }) {
    let child;
    const list = new Set(),
      reserved = new Set();
    for (const f of config.flows)
      if (f.enabled) {
        const stops = emergencySources(f);
        for (const n of f.nodes)
          if (n.type === "event" && n.data.event === "key" && stops.has(n.id))
            reserved.add(n.data.key);
      }
    for (const f of config.flows)
      if (f.enabled)
        for (const n of f.nodes)
          if (n.type === "event") {
            if (
              n.data.event === "key" &&
              n.data.scope === "global" &&
              !reserved.has(n.data.key)
            )
              list.add(n.data.key);
          }

    keys.length = 0;
    if (process.platform !== "win32" || !list.size) return;
    const ps = (child = spawn(
      process.cwd() + "\\Hotkeys.exe",
      [String(process.pid), [...list].join(",")],
      { windowsHide: true },
    ));
    ps.on("error", () => log("无法运行全局热键服务"));
    ps.on("exit", () => {
      if (ps === child) {
        keys.length = 0;
        log("全局快捷键已退出，网页快捷键仍可用");
      }
    });
    ps.stderr.on("data", () => {
      if (ps === child) log("全局快捷键启动失败，请检查 Hotkeys.exe");
    });
    createInterface({ input: ps.stdout }).on("line", (line) => {
      if (ps !== child) return;
      const [tag, key] = line.split(" ");
      journal.trace("hotkey.service", { tag, key });
      if (tag === "OK") keys.push(key);
      if (tag === "FAIL") log("快捷键被占用 " + key);
      if (tag === "KEY") emit({ key }, "global");
    });
    return () => {
      child = undefined;
      keys.length = 0;
      ps.kill();
    };
  },
};
