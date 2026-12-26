import { loginSession } from "./login.js";
const login = loginSession();
import http from "node:http";
import { networkInterfaces } from "node:os";
import { readFileSync, mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { setTimeout as sleep } from "node:timers/promises";
import QRCode from "qrcode";
import { initial } from "./public/schema.js";
import { engine, validate, empty } from "./engine.js";
import { connector } from "./bili.js";
import { device, waves } from "./device.js";
const port = Number(process.env.PORT || 17861),
  dir = process.env.DATA_DIR || "data";
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(dir + "/studio.sqlite");
db.exec(
  "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS store(k TEXT PRIMARY KEY, body TEXT NOT NULL)",
);
const load = (k, d) =>
  JSON.parse(
    db.prepare("SELECT body FROM store WHERE k=?").get(k)?.body || "null",
  ) ?? d;
const put = (k, v) =>
  db
    .prepare("INSERT OR REPLACE INTO store VALUES(?,?)")
    .run(k, JSON.stringify(v));
let config = load("config", initial),
  state = load("state", empty()),
  source = "未连接",
  child,
  keys = [],
  abort = new AbortController(),
  busy = 0;
const logs = [],
  clients = new Set();
let ips = [];
try {
  ips = Object.values(networkInterfaces())
    .flat()
    .filter((i) => i.family === "IPv4" && !i.internal)
    .map((i) => i.address);
} catch {
  console.warn("无法枚举局域网网卡");
}
if (!ips.length) ips.push("127.0.0.1");
const panic = "Ctrl+Alt+F9";
function log(msg) {
  logs.unshift(
    new Date().toLocaleTimeString("zh-CN") + "   " + String(msg).slice(0, 260),
  );
  logs.length = Math.min(80, logs.length);
}
const server = http.createServer(route),
  dg = device(server, dispatch, log);
const bili = connector(
  (e) => dispatch(e, "bili"),
  (s) => {
    source = s;
    log(s);
  },
);
function halt() {
  abort.abort();
  abort = new AbortController();
  dg.stop();
  log("已锁定设备并取消等待任务");
}
function output(k, v, signal) {
  if (k === "delay") return sleep(v, null, { signal });
  if (k === "log") log(v);
  if (k === "dg") dg.command(v);
  if (k === "stop") halt();
}
let run = engine(state, output),
  dirty = false;
const seen = new Set();
function dispatch(e, kind = "", target) {
  if (kind === "bili") {
    const id = e.raw?.data?.msg_id;
    if (id && seen.has(id)) return;
    if (id) {
      seen.add(id);
      if (seen.size > 3000) seen.delete(seen.values().next().value);
    }
  }
  state.device = dg.status();
  if (kind !== "timer" && e.type !== "popularity") {
    state.last = e;
    log([e.type, e.user, e.text || e.gift || e.value || e.cmd].join(" "));
  }
  for (const f of config.flows) {
    if (!f.enabled) continue;
    for (const n of f.nodes) {
      if (n.type !== "event") continue;
      const d = n.data;
      if (target && n !== target) continue;
      if (
        d.event === "raw"
          ? kind !== "bili" || (d.cmd && d.cmd !== e.cmd)
          : d.event === "any"
            ? kind !== "bili"
            : d.event !== e.type
      )
        continue;
      if (e.type === "key" && e.key !== d.key) continue;
      if (busy >= 128) {
        log("并发任务过多，已跳过");
        return;
      }
      busy++;
      run(f, n, e, abort.signal)
        .catch((err) => {
          if (err.name !== "AbortError") log(f.name + " · " + err.message);
        })
        .finally(() => {
          busy--;
          dirty = true;
        });
    }
  }
  dirty = true;
}
const timers = new Map();
function bindings() {
  timers.clear();
  const list = new Set([panic]);
  for (const f of config.flows)
    if (f.enabled)
      for (const n of f.nodes)
        if (n.type === "event") {
          if (n.data.event === "key") list.add(n.data.key);
          if (n.data.event === "timer") timers.set(n, Date.now());
        }
  child?.kill();
  keys = [];
  if (process.platform !== "win32") return;
  const ps = (child = spawn(
    process.cwd() + "\\Hotkeys.exe",
    [String(process.pid), [...list].join(",")],
    { windowsHide: true },
  ));
  ps.on("error", () => log("无法运行全局热键服务"));
  ps.on("exit", () => {
    if (ps === child) {
      keys = [];
      log("全局快捷键已退出，网页快捷键仍可用");
    }
  });
  ps.stderr.on("data", () => {
    if (ps === child) log("全局快捷键启动失败，请检查 Hotkeys.exe");
  });
  createInterface({ input: ps.stdout }).on("line", (line) => {
    if (ps !== child) return;
    const [tag, key] = line.split(" ");
    if (tag === "OK") keys.push(key);
    if (tag === "FAIL") log("快捷键被占用 " + key);
    if (tag === "KEY") key === panic ? halt() : dispatch({ type: "key", key });
  });
}
bindings();
setInterval(() => {
  for (const [n, t] of timers)
    if (Date.now() - t >= Math.max(500, +n.data.ms || 1000)) {
      timers.set(n, Date.now());
      dispatch({ type: "timer" }, "timer", n);
    }
}, 200);
function flush() {
  if (!dirty) return;
  dirty = false;
  const { last, device, ...persist } = state;
  try {
    put("state", persist);
  } catch (err) {
    log(err.message);
  }
}
setInterval(flush, 500);
let prev = "";
setInterval(() => {
  if (!clients.size) return;
  state.device = dg.status();
  const data = JSON.stringify({ state, logs, source, keys });
  if (prev === data) return;
  prev = data;
  for (const res of clients)
    if (!res.writableNeedDrain) res.write("data: " + data + "\n\n");
}, 180);
const files = {
  "/": "index.html",
  "/overlay": "index.html",
  "/app.js": "app.js",
  "/app.css": "app.css",
};
async function route(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  );
  const host = req.headers.host;
  if (
    req.socket.remoteAddress !== "127.0.0.1" ||
    !["127.0.0.1:" + port, "localhost:" + port].includes(host) ||
    (req.headers.origin && req.headers.origin !== "http://" + host)
  )
    return res.writeHead(403).end();
  const path = req.url.split("?")[0];
  try {
    if (Object.hasOwn(files, path)) {
      const file = files[path];
      res.setHeader(
        "Content-Type",
        { js: "text/javascript", html: "text/html", css: "text/css" }[
          file.split(".")[1]
        ] + "; charset=utf-8",
      );
      return res.end(readFileSync("public/" + file));
    }
    if (path === "/events") {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      clients.add(res);
      res.write(
        "data: " + JSON.stringify({ state, logs, source, keys }) + "\n\n",
      );
      res.on("close", () => clients.delete(res));
      return;
    }
    res.setHeader("Content-Type", "application/json");
    if (path === "/init")
      return res.end(
        JSON.stringify({
          config,
          ips,
          keys,
          waves,
          win: process.platform === "win32",
        }),
      );
    if (
      req.method !== "POST" ||
      req.headers["content-type"] !== "application/json" ||
      !req.headers.origin
    )
      return res.writeHead(403).end();
    let data = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      data += chunk;
      if (data.length > 2e6) throw Error("配置过大");
    }
    const b = JSON.parse(data);
    let result = {};
    switch (path) {
      case "/save":
        validate(b);
        put("config", b);
        halt();
        config = b;
        bindings();
        for (const r of clients) r.write("event: config\ndata: 1\n\n");
        log("配置已保存");
        break;
      case "/login/status":
        result = login.status();
        break;
      case "/login/begin":
        result = await login.begin();
        break;
      case "/login/poll":
        result = await login.poll(b.id);
        break;
      case "/login/cancel":
        login.cancel(b.id);
        break;
      case "/login/logout":
        login.clear();
        await bili.stop();
        break;
      case "/connect":
        if (b.mode === "web" && b.auth === "scan") {
          if (!login.status().loggedIn) throw Error("请先完成 B 站扫码登录");
          b.cookie = login.credentials();
        }
        if (b.mode === "web" && b.auth === "guest") b.cookie = "";
        await bili.start(b);
        break;
      case "/disconnect":
        await bili.stop();
        break;
      case "/arm":
        halt();
        dg.arm(b.id, b.cap);
        break;
      case "/halt":
        halt();
        break;
      case "/rotate":
        halt();
        dg.rotate();
        break;
      case "/qr":
        if (!ips.includes(b.ip)) throw Error("无效网卡");
        result = {
          qr: await QRCode.toDataURL(dg.url(b.ip, b.v), {
            width: 300,
            margin: 2,
          }),
        };
        break;
      case "/manual": {
        const n = config.flows[b.i]?.nodes.find(
          (n) =>
            n.id === b.id && n.type === "event" && n.data.event === "manual",
        );
        if (!n) throw Error("请先保存");
        dispatch({ type: "manual", value: b.value }, "", n);
        break;
      }
      case "/key":
        if (!keys.includes(b.key)) dispatch({ type: "key", key: b.key });
        break;
      case "/test": {
        const preview = structuredClone(state),
          trace = [];
        validate(b.config);
        const simulate = engine(preview, (k, v) =>
          trace.push(k + " " + JSON.stringify(v)),
        );
        preview.last = b.e;
        for (const f of b.config.flows)
          if (f.enabled)
            for (const n of f.nodes)
              if (
                n.type === "event" &&
                (n.data.event === b.e.type ||
                  n.data.event === "any" ||
                  (n.data.event === "raw" &&
                    (!n.data.cmd || n.data.cmd === b.e.cmd)))
              )
                await simulate(f, n, b.e, new AbortController().signal);
        result = { preview, trace };
        break;
      }
      case "/state": {
        if (
          !b.v ||
          Array.isArray(b.v) ||
          typeof b.v !== "object" ||
          Object.values(b.v).some(
            (x) => !["number", "boolean", "string"].includes(typeof x),
          )
        )
          throw Error("变量必须是简单键值对");
        halt();
        state.v = b.v;
        dirty = true;
        break;
      }
      case "/queue": {
        const a = state.lists[b.name];
        if (Array.isArray(a)) b.clear ? a.splice(0) : a.splice(b.index, 1);
        dirty = true;
        break;
      }
      case "/reset":
        halt();
        state = empty();
        run = engine(state, output);
        dirty = true;
        break;
      default:
        return res.writeHead(404).end();
    }
    res.end(JSON.stringify(result));
  } catch (err) {
    res.writeHead(400).end(JSON.stringify({ error: err.message }));
  }
}
server.listen(port, "0.0.0.0", () => {
  const url = "http://127.0.0.1:" + port;
  console.log("Bili DG-LAB   " + url);
  if (process.platform === "win32" && process.argv.includes("--open"))
    spawn("explorer.exe", [url], { detached: true, stdio: "ignore" }).unref();
});
async function quit() {
  halt();
  timers.clear();
  child?.kill();
  flush();
  await bili.stop();
  process.exit();
}
process.on("SIGINT", quit);
process.on("SIGTERM", quit);
