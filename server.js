import { updater } from "./update.js";
import { createHash } from "node:crypto";
import { catalog, widgetFiles, failures } from "./extensions.js";
import {
  modules,
  sourceMatches,
  normalizeEvent,
  rememberEvent,
  platformFor,
} from "./public/schema.js";
import { createJournal } from "./journal.js";
import http from "node:http";
import { networkInterfaces } from "node:os";
import { readFileSync, mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { spawn } from "node:child_process";

import { setTimeout as sleep } from "node:timers/promises";

import {
  initial,
  migrate,
  events,
  emergencySources,
  manualButtons,
} from "./public/schema.js";
import { engine, validate, empty, expr } from "./engine.js";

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
db.exec(
  "CREATE TABLE IF NOT EXISTS sounds(id TEXT PRIMARY KEY,name TEXT NOT NULL,mime TEXT NOT NULL,body BLOB NOT NULL)",
);
const sounds = () =>
  db.prepare("SELECT id,name FROM sounds ORDER BY rowid DESC").all();
function addSound(b) {
  const buf = Buffer.from(String(b.data), "base64");
  if (!buf.length || buf.length > 16 * 1024 * 1024)
    throw Error("音效大小限制为 16 MiB");
  const magic = buf.subarray(0, 12).toString("latin1");
  const mime =
    magic.startsWith("RIFF") && magic.endsWith("WAVE")
      ? "audio/wav"
      : magic.startsWith("OggS")
        ? "audio/ogg"
        : magic.startsWith("ID3") || (buf[0] === 255 && (buf[1] & 224) === 224)
          ? "audio/mpeg"
          : magic.slice(4, 8) === "ftyp"
            ? "audio/mp4"
            : null;
  if (!mime) throw Error("仅支持 WAV、MP3、OGG 和 M4A 音效");
  const id = createHash("sha256").update(buf).digest("hex");
  db.prepare("INSERT OR IGNORE INTO sounds VALUES(?,?,?,?)").run(
    id,
    String(b.name || "音效").slice(0, 96),
    mime,
    buf,
  );
  return { id, sounds: sounds() };
}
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
// SQLite records only durable values. Never restore a previous device session.
function persistentState({ v = {}, lists = {}, visible = {}, labels = {} }) {
  return { v, lists, visible, labels };
}
let config = migrate(load("config", initial)),
  state = { ...empty(), ...persistentState(load("state", {})) },
  sources = Object.fromEntries(
    Object.keys(modules.platforms).map((id) => [id, "未连接"]),
  ),
  keys = [],
  abort = new AbortController(),
  busy = 0;
// Old queues predate stable row identifiers. Persist the migration only once.
let upgraded = false;
for (const list of Object.values(state.lists)) {
  for (const row of list)
    if (row.id == null || row.id === "") {
      row.id = crypto.randomUUID();
      upgraded = true;
    }
}
if (upgraded) put("state", persistentState(state));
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
);
const routes = new Map();
const devices = Object.create(null),
  platforms = Object.create(null),
  settings = {},
  cleanup = [];
function snapshot(scroll) {
  // The initial SSE message is sent before the periodic publisher runs.
  syncDevices();
  const source = Object.entries(sources)
    .map(([id, text]) => modules.platforms[id].label + " · " + text)
    .join("　");
  return JSON.stringify({ state, logs, source, sources, keys, scroll });
}
for (const [category, instances] of [
  ["devices", devices],
  ["platforms", platforms],
]) {
  for (const p of Object.values(modules[category])) {
    try {
      const id = p.id;
      const emit = (e) =>
        dispatch(
          {
            ...e,
            ...(category === "devices" ? { family: id } : { platform: id }),
          },
          id,
        );
      instances[id] = await p.create({
        emit,
        server,
        log,
        journal,
        status: (s) => {
          if (category === "platforms") sources[id] = s;
          log(p.label + " · " + s);
        },
        halt,
        ips,
      });
      const driver = instances[id];
      for (const [key, route] of Object.entries(driver.routes || {})) {
        if (routes.has(key) || typeof route !== "function")
          throw Error("插件路由冲突");
        routes.set(key, route);
      }
      if (driver.dispose) cleanup.push(() => driver.dispose());
      settings[category + "/" + id] = load("plugin/" + category + "/" + id, {});
    } catch {
      failures.push(category + "/" + p.id);
      log(p.label + " 启动失败");
    }
  }
}
const dg = devices.dg || {
  status: () => ({ slots: [], links: [], levels: [0, 0] }),
  resetOutputs() {},
  stop() {},
};
const { waves = {} } = dg;
function syncDevices() {
  state.devices = Object.fromEntries(
    Object.entries(devices).map(([id, p]) => [id, p.status?.() || {}]),
  );
  state.device = state.devices.dg || dg.status();
}
function broadcast(name, data) {
  const message = "event: " + name + "\ndata: " + JSON.stringify(data) + "\n\n";
  for (const r of clients) if (!r.writableNeedDrain) r.write(message);
}
function halt(mode = false) {
  abort.abort();
  abort = new AbortController();
  if (mode) dg.resetOutputs({ saving: mode === "save" });
  else dg.stop();
  const d = dg.status();
  const authorization = d.bleSession
    ? "蓝牙授权保留"
    : d.armed
      ? "扫码授权保留，本次连接内有效"
      : d.slots?.length
        ? "DG-LAB 已连接，请到外设授权"
        : "DG-LAB 已锁定";
  log("已清空输出和等待任务，" + authorization);
  return authorization;
}
function output(k, v, signal, initialDevice) {
  journal.trace("flow.output", {
    kind: k,
    delay: k === "delay" ? v : undefined,
  });
  if (k === "delay") return sleep(v, null, { signal });
  if (k === "log") log(v);
  if (k === "device") {
    const driver = devices[v.family];
    if (!driver?.execute) throw Error("外设插件不可用");
    const result = driver.execute(v, signal, initialDevice ?? null);
    if (result?.then) return result.then(syncDevices);
    syncDevices();
  }
  if (k === "scroll") {
    if (!config.widgets.some((w) => w.kind === "列表" && w.id === v.id))
      throw Error("列表组件不存在，请重新绑定");
    // Deliver any freshly enqueued rows before the scroll command.
    publishState(v);
  }
  if (k === "notify") {
    if (!config.widgets.some((w) => w.kind === "通知弹窗" && w.id === v.id))
      throw Error("通知弹窗不存在，请重新绑定");
    broadcast(k, v);
  }
  if (k === "sound") {
    if (!db.prepare("SELECT 1 FROM sounds WHERE id=?").get(v.id))
      throw Error("请先上传并选择音效");
    broadcast(k, v);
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
function matches(n, e, kind, f) {
  const d = n.data,
    trigger = modules.triggers[d.event];
  if (!sourceMatches(d, e) || (!trigger.wildcard && e.type !== d.event))
    return false;
  try {
    return (
      !trigger.match ||
      trigger.match({
        e,
        d,
        kind,
        emergency: d.event === "key" && emergencySources(f).has(n.id),
      })
    );
  } catch {
    log(trigger.label + " 匹配失败");
    return false;
  }
}
function handleEvent(e, kind, target) {
  e = normalizeEvent(e);
  journal.trace("event.dispatch", {
    kind,
    type: e.type,
    platform: e.platform,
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
      platform: e.platform,
      command: e.cmd,
      key: e.key,
      count: e.count,
    });
  if (e.platform === "bili") {
    const id = e.raw?.data?.msg_id;
    if (id && seen.has(id)) return;
    if (id) {
      seen.add(id);
      if (seen.size > 3000) seen.delete(seen.values().next().value);
    }
  }
  syncDevices();
  if (e.type === "feedback") e.feedback = e.value;
  if (e.type === "device") {
    e.connected = state.device.links.length > 0;
    e.deviceCount = state.device.slots.length;
  }
  if (kind !== "timer" && e.type !== "popularity") {
    rememberEvent(state, e);
    log(
      [
        (e.platformName ? e.platformName + " · " : "") +
          (events[e.type] || e.type),
        e.user,
        e.text || e.gift || (e.value ?? e.cmd),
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
      if (!matches(n, e, kind, f)) continue;
      if (busy >= 128) {
        log("并发任务过多，已跳过");
        return;
      }
      busy++;
      journal.scope({ run: ++callId, blueprint: f.name }, () => {
        const at = performance.now();
        journal.info("flow.start", {
          node: n.id,
          trigger: e.type,
          platform: e.platform,
        });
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
const bound = [];
function bindings() {
  for (const dispose of bound.splice(0)) dispose();
  for (const p of Object.values(modules.triggers)) {
    if (!p.register) continue;
    try {
      const dispose = p.register({
        config,
        emergencySources,
        keys,
        log,
        journal,
        emit: (values, kind) =>
          dispatch({ ...values, type: p.id }, kind || "plugin"),
      });
      if (typeof dispose === "function") bound.push(dispose);
    } catch {
      log(p.label + " 注册失败");
    }
  }
  for (const f of config.flows)
    if (f.enabled)
      for (const n of f.nodes)
        if (n.type === "event") {
          const plugin = modules.triggers[n.data.event];
          if (plugin?.bind)
            try {
              const dispose = plugin.bind({
                d: n.data,
                expr,
                state,
                emit: (values) =>
                  dispatch({ ...values, type: n.data.event }, n.data.event, n),
              });
              if (typeof dispose === "function") bound.push(dispose);
            } catch {
              log(plugin.label + " 绑定失败");
            }
        }
}
bindings();
function flush() {
  if (!dirty) return;
  dirty = false;
  try {
    put("state", persistentState(state));
  } catch (err) {
    journal.fail("sqlite.error", { code: err.code });
    log(err.message);
  }
}
setInterval(flush, 500);
const lastSent = new WeakMap();
function publishState(scroll) {
  if (!clients.size) return;
  const data = snapshot(scroll);
  for (const res of clients) {
    if (!scroll && lastSent.get(res) === data) continue;
    if (res.writableNeedDrain) {
      // Coalesce commands while the client drains, then send fresh rows.
      if (scroll) {
        if (!res.pendingScroll)
          res.once("drain", () => {
            const pending = res.pendingScroll;
            delete res.pendingScroll;
            if (clients.has(res))
              res.write("data: " + snapshot(pending) + "\n\n");
          });
        res.pendingScroll = scroll;
      }
      continue;
    }
    res.write("data: " + data + "\n\n");
    lastSent.set(res, data);
    journal.trace("sse.broadcast", {
      clients: clients.size,
      bytes: Buffer.byteLength(data),
    });
  }
}
setInterval(publishState, 180);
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
  if (path === "/favicon.ico" && ["GET", "HEAD"].includes(req.method))
    return res.writeHead(204).end();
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
    if (widgetFiles.has(path)) {
      res.setHeader("Content-Type", "text/javascript; charset=utf-8");
      return res.end(widgetFiles.get(path));
    }
    if (/^\/sounds\/[a-f0-9]{64}$/.test(path)) {
      const row = db
        .prepare("SELECT mime,body FROM sounds WHERE id=?")
        .get(path.slice(8));
      if (!row) return res.writeHead(404).end();
      res.setHeader("Content-Type", row.mime);
      res.setHeader("Accept-Ranges", "bytes");
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
      if (range) {
        const start = +range[1],
          end = range[2]
            ? Math.min(+range[2], row.body.length - 1)
            : row.body.length - 1;
        if (start > end) return res.writeHead(416).end();
        res.setHeader(
          "Content-Range",
          "bytes " + start + "-" + end + "/" + row.body.length,
        );
        return res.writeHead(206).end(row.body.slice(start, end + 1));
      }
      return res.end(row.body);
    }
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
      res.write("data: " + snapshot() + "\n\n");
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
          catalog,
          settings,
          failures,
          sounds: sounds(),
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
      if (
        data.length >
        (path === "/sounds/upload"
          ? 23000000
          : path === "/media/upload"
            ? 7100000
            : 2e6)
      )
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
      case "/sounds/upload":
        result = addSound(b);
        break;
      case "/plugin/connect":
      case "/plugin/disconnect": {
        const { category, id, values = {} } = b;
        const driver =
          category === "devices"
            ? devices[id]
            : category === "platforms"
              ? platforms[id]
              : null;
        if (!driver || (driver.routes && !modules[category][id].settings))
          throw Error("插件不可用");
        const key = category + "/" + id;
        if (path.endsWith("/disconnect"))
          await (driver.disconnect || driver.stop)?.call(driver);
        else {
          const fields = modules[category][id].settings || {};
          const safe = Object.fromEntries(
            Object.entries(fields)
              .filter(([k, v]) => v.type !== "password" && values[k] != null)
              .map(([k]) => [k, values[k]]),
          );
          await (driver.connect || driver.start).call(driver, values);
          put("plugin/" + key, safe);
          settings[key] = safe;
        }
        syncDevices();
        break;
      }
      case "/media/upload":
        result = uploadImage(b);
        break;
      case "/update/status":
        result = updates.state;
        break;
      case "/update/mirrors":
        updates.setMirrors(b.mirrors);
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
        result = { authorization: halt("save") };
        config = b;
        bindings();
        for (const r of clients) r.write("event: config\ndata: 1\n\n");
        log("配置已保存");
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
              {
                device: "设备",
                log: "日志",
                delay: "延时",
                sound: "播放音效",
                notify: "通知弹窗",
                scroll: "列表视图滚动",
                simulation: "模拟输出",
              }[k] +
                " " +
                (k === "device"
                  ? modules.devices[v.family].label +
                    " · " +
                    v.action +
                    " " +
                    (v.channel || "") +
                    (v.value ?? v.commandId ?? v.gameIndex ?? "")
                  : typeof v === "object"
                    ? v.id
                    : String(v)),
            ),
          journal,
          true,
        );
        const trigger = modules.triggers[b.e.type];
        b.e = normalizeEvent({
          ...b.e,
          platform: b.e.platform ?? platformFor(b.e.type),
          family: b.e.family ?? trigger?.family,
        });
        rememberEvent(preview, b.e);
        for (const f of b.config.flows)
          if (f.enabled)
            for (const n of f.nodes)
              if (
                n.type === "event" &&
                matches(n, b.e, b.e.platform || b.e.family || "local", f)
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
        bindings();
        run = engine(state, output, journal);
        dirty = true;
        break;
      default:
        if (!routes.has(path)) return res.writeHead(404).end();
        result = (await routes.get(path)(b)) ?? {};
    }
    res.end(JSON.stringify(result));
  } catch (err) {
    journal.fail("http.error", { endpoint, kind: err.name, code: err.code });
    res.writeHead(400).end(JSON.stringify({ error: err.message }));
  }
}
console.log("LiveWeave · " + updates.state.version);
server.on("error", (err) => {
  const message =
    err.code === "EADDRINUSE"
      ? "端口 " + port + " 已被占用，请先关闭旧版终端，再启动本版本。"
      : err.message;
  console.error(message);
  journal.fail("server.listen", { message });

  process.exit(1);
});
server.listen(port, "0.0.0.0", () => {
  const url = "http://127.0.0.1:" + port;
  for (const p of Object.values(modules.triggers)) {
    if (p.start)
      Promise.resolve()
        .then(() =>
          p.start({
            emit: (values) => dispatch({ ...values, type: p.id }, "plugin"),
            log,
          }),
        )
        .then((fn) => {
          if (typeof fn === "function") cleanup.push(fn);
        })
        .catch(() => log(p.label + " 启动失败"));
  }
  updates.start();
  console.log("LiveWeave   " + url);
  console.log("日志目录 " + journal.status().dir);
  journal.info("server.ready", { interfaces: ips.length });
  if (process.platform === "win32" && process.argv.includes("--open"))
    spawn("explorer.exe", [url], { detached: true, stdio: "ignore" }).unref();
});
async function quit() {
  halt();
  for (const dispose of bound.splice(0)) dispose();

  flush();

  await Promise.allSettled(
    [
      ...cleanup,
      ...Object.values(devices).map((p) => () => p.disconnect?.()),
      ...Object.values(platforms).map((p) => () => p.stop?.()),
    ].map((fn) => Promise.resolve().then(fn)),
  );
  journal.info("process.stop");
  process.exit();
}
process.on("SIGINT", quit);
process.on("SIGTERM", quit);
