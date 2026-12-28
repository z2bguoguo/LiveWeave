import { readdirSync, existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { install, modules, spec, events } from "./public/schema.js";

export const catalog = [],
  widgetFiles = new Map(),
  failures = [];
const keys = [
  "id",
  "label",
  "hint",
  "defaults",
  "fields",
  "settings",
  "ports",
  "portNames",
  "group",
  "actions",
  "variables",
  "description",
  "kind",
  "properties",
  "order",
  "choices",
  "source",
  "platform",
  "family",
  "liveEvents",
  "eventFields",
  "parameters",
];
const nameOK = (s) =>
  typeof s === "string" &&
  /^[A-Za-z][A-Za-z0-9_]{0,47}$/.test(s) &&
  !(s in Object.prototype);
export async function discover(root) {
  for (const category of Object.keys(modules)) {
    const dir = join(root, "plugins", category);
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
      const file = join(dir, entry.name, "index.js");
      if (!existsSync(file)) continue;
      const tag = category + "/" + entry.name;
      if (catalog.some((p) => p.tag === tag)) continue;
      try {
        const p = (await import(pathToFileURL(file).href)).default;
        if (!nameOK(p?.id) || !p.label || modules[category][p.id])
          throw Error("插件编号无效或冲突");
        if (category === "outputs" || category === "logic") {
          if (
            spec[p.id] ||
            typeof p.run !== "function" ||
            !p.defaults ||
            !Array.isArray(p.ports)
          )
            throw Error("节点声明不完整");
          if (category === "outputs" && !p.simulate) p.local = true;
        }
        if (
          category === "triggers" &&
          (!Array.isArray(p.ports) ||
            events[p.id] ||
            (p.fields && !Array.isArray(p.fields)) ||
            p.group in Object.prototype)
        )
          throw Error("事件声明无效");
        if (
          category === "widgets" &&
          (typeof p.render !== "function" ||
            catalog.some((x) => x.category === category && x.label === p.label))
        )
          throw Error("组件渲染函数缺失或名称冲突");
        if (
          ["devices", "platforms"].includes(category) &&
          typeof p.create !== "function"
        )
          throw Error("缺少创建函数");
        if (
          category === "devices" &&
          (!p.actions || !Object.values(p.actions).every(Array.isArray))
        )
          throw Error("设备动作无效");
        if (
          category === "platforms" &&
          ((p.liveEvents && !Array.isArray(p.liveEvents)) ||
            (p.eventFields &&
              !Object.values(p.eventFields).every(Array.isArray)))
        )
          throw Error("平台事件声明无效");
        const descriptor = JSON.parse(
          JSON.stringify(
            Object.fromEntries(
              keys.filter((k) => p[k] != null).map((k) => [k, p[k]]),
            ),
          ),
        );
        if (category === "devices") {
          const panel = join(dir, entry.name, "panel.js");
          if (existsSync(panel)) {
            descriptor.panelUrl = "/device-panel/" + p.id + ".js";
            widgetFiles.set(descriptor.panelUrl, readFileSync(panel));
          }
        }
        install(category, p);
        if (category === "widgets")
          widgetFiles.set("/widget/" + p.id + ".js", readFileSync(file));
        catalog.push({ ...descriptor, category, tag });
      } catch (err) {
        console.warn("跳过插件", tag, err.message);
        failures.push(tag);
      }
    }
  }
}
await discover(process.cwd());
if (process.env.APP_ROOT && resolve(process.env.APP_ROOT) !== process.cwd())
  await discover(resolve(process.env.APP_ROOT));
catalog.sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
