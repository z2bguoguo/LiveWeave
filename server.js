import { updater } from "./update.js";
import { createHash } from "node:crypto";
import { loginSession } from "./login.js";
import { createJournal } from "./journal.js";
import http from "node:http";
import { networkInterfaces } from "node:os";
import { readFileSync, mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { setTimeout as sleep } from "node:timers/promises";
import QRCode from "qrcode";
import {
  initial,
  migrate,
  events,
  emergencySources,
  manualButtons,
} from "./public/schema.js";
import { engine, validate, empty, expr } from "./engine.js";
import { connector } from "./bili.js";
import { device, waves } from "./device.js";
const port = Number(process.env.PORT || 17861),
  dir = process.env.DATA_DIR || "data";
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(dir + "/studio.sqlite");
db.exec(
  "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS store(k TEXT PRIMARY KEY, body TEXT NOT NULL)",
);
const journal = createJournal({ dir: process.env.LOG_DIR || "logs" });
const updates = updater(journal);
db.exec(
  "CREATE TABLE IF NOT EXISTS images(id TEXT PRIMARY KEY,name TEXT NOT NULL,mime TEXT NOT NULL,body BLOB NOT NULL)",
);
const images = () =>
  db.prepare("SELECT id,name FROM images ORDER BY rowid DESC").all();
function uploadImage(b) {
  const match =
    /^data:image\/(png|jpeg|gif|webp);base64,([a-zA-Z0-9+/]+=*)$/.exec(
      String(b.src),
    );
  if (!match) throw Error("支持 PNG、JPEG、GIF、WebP 图片");
  const buf = Buffer.from(match[2], "base64");
  if (!buf.length || buf.length > 5242880)
    throw Error("单张图片请控制在 5 MiB 内");
  const magic = {
    png: "89504e470d0a1a0a",
    jpeg: "ffd8ff",
    gif: "47494638",
    webp: "52494646",
  };
  if (
    !buf.subarray(0, 8).toString("hex").startsWith(magic[match[1]]) ||
    (match[1] === "webp" && buf.toString("ascii", 8, 12) !== "WEBP")
  )
    throw Error("图片格式不符");
  const id = createHash("sha256").update(buf).digest("hex");
  db.prepare("INSERT OR IGNORE INTO images VALUES(?,?,?,?)").run(
    id,
    String(b.name || "图片").slice(0, 96),
    "image/" + match[1],
    buf,
  );
  return { id, images: images() };
}
const login = loginSession(undefined, journal);
let callId = 0;
journal.info("process.start", {
  node: process.version,
  platform: process.platform,
  port,
  pid: process.pid,
});
process.on("exit", () => journal.close());
process.on("uncaughtExceptionMonitor", (err) =>
  journal.fail("process.exception", {
    name: err.name,
    code: err.code,
    stack: err.stack?.split("\n").slice(1, 8).join(" "),
  }),
);
const load = (k, d) =>
  JSON.parse(
    db.prepare("SELECT body FROM store WHERE k=?").get(k)?.body || "null",
  ) ?? d;
journal.setDebug(
  process.env.DEBUG_LOG === undefined
    ? load("debugLog", false)
    : process.env.DEBUG_LOG === "1",
);
const put = (k, v) => {
  const start = performance.now();
  db.prepare("INSERT OR REPLACE INTO store VALUES(?,?)").run(
    k,
    JSON.stringify(v),
  );
  journal.trace("sqlite.put", {
    key: k,
    ms: +(performance.now() - start).toFixed(3),
  });
};
let config = migrate(load("config", initial)),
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

function log(msg, persist = true) {
  if (persist) journal.info("operation", { message: msg });
  logs.unshift(
    new Date().toTimeString().slice(0, 8) +
      "." +
      String(Date.now() % 1000).padStart(3, "0") +
      "   " +
      String(msg).slice(0, 260),
  );
  logs.length = Math.min(80, logs.length);
}
const server = http.createServer((req, res) =>
    journal.scope({ request: ++callId }, () => route(req, res)),
  ),
  dg = device(
    server,
    (e) => dispatch({ ...e, family: "dg" }, "dg"),
    log,
    journal,
  );
const bili = connector(
  (e) => dispatch(e, "bili"),
  (s) => {
    source = s;
    log(s);
  },
  journal,
);
function halt(preserveBLE = false) {
  abort.abort();
  abort = new AbortController();
  if (preserveBLE) dg.resetOutputs();
  else dg.stop();
  log(
    dg.status().bleSession
      ? "已清空输出和等待任务，保留蓝牙授权"
      : "已锁定 DG-LAB 并取消等待任务",
  );
}
function output(k, v, signal) {
  journal.trace("flow.output", {
    kind: k,
    delay: k === "delay" ? v : undefined,
  });
  if (k === "delay") return sleep(v, null, { signal });
  if (k === "log") log(v);
  if (k === "device" && v.family === "dg") {
    if (v.action === "急停") {
      dg.stop();
      log("DG-LAB 已急停并锁定");
      return;
    }
    dg.command({ value: 0, ms: 1000, ...v });
  }
}
let run = engine(state, output, journal),
  dirty = false;
const seen = new Set();
function dispatch(e, kind = "", target) {
  return journal.scope({ eventId: ++callId }, () =>
    handleEvent(e, kind, target),
  );
}
function handleEvent(e, kind, target) {
  journal.trace("event.dispatch", {
    kind,
    type: e.type,
    command: e.cmd,
    count: e.count,
    price: e.price,
    key: e.key,
    value: e.value,
    textLength: e.text?.length,
  });
  if (e.type !== "popularity" && e.type !== "strength")
    journal.info("event.received", {
      type: e.type,
      command: e.cmd,
      key: e.key,
      count: e.count,
    });
  if (kind === "bili") {
    const id = e.raw?.data?.msg_id;
    if (id && seen.has(id)) return;
    if (id) {
      seen.add(id);
      if (seen.size > 3000) seen.delete(seen.values().next().value);
    }
  }
  state.device = dg.status();
  state.devices = { dg: state.device };
  if (e.type === "feedback") e.feedback = e.value;
  if (e.type === "device") {
    e.connected = state.device.links.length > 0;
    e.deviceCount = state.device.slots.length;
  }
  if (kind !== "timer" && e.type !== "popularity") {
    state.last = e;
    log(
      [
        events[e.type] || e.type,
        e.user,
        e.text || e.gift || e.value || e.cmd,
      ].join(" "),
      false,
    );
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
      if (
        e.type === "key" &&
        (e.key !== d.key ||
          (kind === "global" &&
            (d.scope !== "global" || emergencySources(f).has(n.id))))
      )
        continue;
      if (busy >= 128) {
        log("并发任务过多，已跳过");
        return;
      }
      busy++;
      journal.scope({ run: ++callId, blueprint: f.name }, () => {
        const at = performance.now();
        journal.info("flow.start", { node: n.id, trigger: e.type });
        run(f, n, e, abort.signal)
          .then(() =>
            journal.info("flow.end", {
              ms: +(performance.now() - at).toFixed(2),
            }),
          )
          .catch((err) => {
            if (err.name === "AbortError") journal.info("flow.cancel");
            else {
              journal.fail("flow.error", {
                message: err.message,
                stack: err.stack?.split("\n").slice(1, 6).join(" "),
              });
              log(f.name + " · " + err.message, false);
            }
          })
          .finally(() => {
            busy--;
            dirty = true;
          });
      });
    }
  }
  dirty = true;
}
const timers = new Map();
function bindings() {
  timers.clear();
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
          if (n.data.event === "timer") timers.set(n, Date.now());
        }
  child?.kill();
  keys = [];
  if (process.platform !== "win32" || !list.size) return;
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
    journal.trace("hotkey.service", { tag, key });
    if (tag === "OK") keys.push(key);
    if (tag === "FAIL") log("快捷键被占用 " + key);
    if (tag === "KEY") dispatch({ type: "key", key }, "global");
  });
}
bindings();
setInterval(() => {
  for (const [n, t] of timers) {
    let ms;
    try {
      ms = Number(
        expr(n.data.ms || "1000", { ...state, e: state.last, now: Date.now() }),
      );
      if (!Number.isFinite(ms)) continue;
    } catch {
      continue;
    }
    if (Date.now() - t >= Math.max(500, ms || 1000)) {
      timers.set(n, Date.now());
      dispatch(
        {
          type: "timer",
          time: Date.now(),
          interval: Math.max(500, ms || 1000),
        },
        "timer",
        n,
      );
    }
  }
}, 200);
function flush() {
  if (!dirty) return;
  dirty = false;
  const { last, device, devices, ...persist } = state;
  try {
    put("state", persist);
  } catch (err) {
    journal.fail("sqlite.error", { code: err.code });
    log(err.message);
  }
}
setInterval(flush, 500);
let prev = "";
setInterval(() => {
  if (!clients.size) return;
  state.device = dg.status();
  state.devices = { dg: state.device };
  const data = JSON.stringify({ state, logs, source, keys });
  if (prev === data) return;
  prev = data;
  journal.trace("sse.broadcast", {
    clients: clients.size,
    bytes: Buffer.byteLength(data),
  });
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
    "default-src 'self'; img-src 'self' data: https://*.hdslb.com https://*.biliimg.com; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  );
  const host = req.headers.host;
  if (
    req.socket.remoteAddress !== "127.0.0.1" ||
    !["127.0.0.1:" + port, "localhost:" + port].includes(host) ||
    (req.headers.origin && req.headers.origin !== "http://" + host)
  )
    return res.writeHead(403).end();
  const path = req.url.split("?")[0];
  const start = performance.now();
  const endpoint =
    /^\/[a-z./]+$/.test(path) && path.length < 40 ? path : "unknown";
  journal.trace("http.begin", { method: req.method, endpoint });
  res.once("finish", () =>
    journal.trace("http.end", {
      endpoint,
      status: res.statusCode,
      ms: +(performance.now() - start).toFixed(2),
    }),
  );
  try {
    if (/^\/media\/[a-f0-9]{64}$/.test(path)) {
      const image = db
        .prepare("SELECT mime,body FROM images WHERE id=?")
        .get(path.slice(7));
      if (!image) return res.writeHead(404).end();
      res.setHeader("Content-Type", image.mime);
      res.setHeader("Cache-Control", "private,max-age=86400,immutable");
      return res.end(image.body);
    }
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
          update: updates.state,
          images: images(),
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
      if (data.length > (path === "/media/upload" ? 7100000 : 2e6))
        throw Error("配置过大");
    }
    const b = JSON.parse(data);
    let result = {};
    if (
      ![
        "/login/poll",
        "/login/status",
        "/logging/status",
        "/update/status",
        "/qr",
      ].includes(path)
    )
      journal.info("http.operation", {
        endpoint,
        mode: path === "/connect" ? b.mode : undefined,
      });
    switch (path) {
      case "/media/upload":
        result = uploadImage(b);
        break;
      case "/update/status":
        result = updates.state;
        break;
      case "/update/auto":
        updates.configure(b.auto);
        result = updates.state;
        break;
      case "/update/check":
        updates.check(!!b.download);
        result = updates.state;
        break;
      case "/logging/status":
        result = journal.status();
        break;
      case "/logging/mode":
        if (typeof b.debug !== "boolean") throw Error("无效日志级别");
        put("debugLog", b.debug);
        result = journal.setDebug(b.debug);
        break;
      case "/save":
        validate(b);
        put("config", b);
        halt(true);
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
        await login.cancel(b.id);
        break;
      case "/login/logout":
        await login.clear();
        await bili.stop();
        break;
      case "/connect":
        if (b.mode === "web" && b.auth === "browser") {
          if (!login.status().loggedIn) throw Error("请先完成 B 站网页登录");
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
        log(
          dg.status().bleSession
            ? "DG-LAB 蓝牙已授权，本次连接内有效"
            : "DG-LAB 扫码设备已授权 5 分钟",
        );
        break;
      case "/halt":
      case "/devices/dg/stop":
        dg.stop();
        log("DG-LAB 已急停并锁定");
        break;
      case "/rotate":
        halt(true);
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
        const button = manualButtons(config).find((x) => x.id === b.buttonId);
        if (!button?.enabled) throw Error("请先保存并启用对应的手动按钮");
        if (!Number.isFinite(b.value)) throw Error("按钮触发值必须是数字");
        dispatch({ type: "manual", value: b.value }, "", button.node);
        break;
      }
      case "/key":
        if (!keys.includes(b.key))
          dispatch({ type: "key", key: b.key }, "page");
        break;
      case "/test": {
        const preview = structuredClone(state),
          trace = [];
        validate(b.config);
        const simulate = engine(
          preview,
          (k, v) =>
            trace.push(
              { device: "设备", log: "日志", delay: "延时" }[k] +
                " " +
                (k === "device"
                  ? "DG-LAB · " +
                    v.action +
                    " " +
                    (v.channel || "") +
                    (v.value ?? "")
                  : String(v)),
            ),
          journal,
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
                await journal.scope(
                  { simulation: true, blueprint: f.name, run: ++callId },
                  () => simulate(f, n, b.e, new AbortController().signal),
                );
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
        halt(true);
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
        halt(true);
        state = empty();
        run = engine(state, output, journal);
        dirty = true;
        break;
      default:
        return res.writeHead(404).end();
    }
    res.end(JSON.stringify(result));
  } catch (err) {
    journal.fail("http.error", { endpoint, kind: err.name, code: err.code });
    res.writeHead(400).end(JSON.stringify({ error: err.message }));
  }
}
console.log("直播互动 · " + updates.state.version);
server.on("error", (err) => {
  const message =
    err.code === "EADDRINUSE"
      ? "端口 " + port + " 已被占用，请先关闭旧版终端，再启动本版本。"
      : err.message;
  console.error(message);
  journal.fail("server.listen", { message });
  child?.kill();
  process.exit(1);
});
server.listen(port, "0.0.0.0", () => {
  const url = "http://127.0.0.1:" + port;
  updates.start();
  console.log("直播互动   " + url);
  console.log("日志目录 " + journal.status().dir);
  journal.info("server.ready", { interfaces: ips.length });
  if (process.platform === "win32" && process.argv.includes("--open"))
    spawn("explorer.exe", [url], { detached: true, stdio: "ignore" }).unref();
});
async function quit() {
  halt();
  timers.clear();
  child?.kill();
  flush();
  await login.clear();
  await bili.stop();
  journal.info("process.stop");
  process.exit();
}
process.on("SIGINT", quit);
process.on("SIGTERM", quit);
