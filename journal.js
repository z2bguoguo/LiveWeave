import { AsyncLocalStorage } from "node:async_hooks";
import {
  appendFileSync,
  mkdirSync,
  readdirSync,
  unlinkSync,
  statSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
const sensitive =
  /cookie|sessdata|authorization|secret|accesskey|password|token|qrcode|bili_jct|clientid|targetid|controllerid|headers|identity|auth_body/i;
function clean(k, v) {
  if (sensitive.test(k)) return "[redacted]";
  if (typeof v === "string")
    return v
      .slice(0, 1200)
      .replace(
        /(SESSDATA|DedeUserID|bili_jct|buvid[34]|token|secret|cookie|authorization|tid|qrcode_key)\s*[:=]\s*[^\s;&]+/gi,
        "$1=[redacted]",
      )
      .replace(/(?:https?|wss?):\/\/[^\s]+/g, "[url]");
  if (typeof v === "bigint") return String(v);
  return v;
}
export function createJournal({
  dir = "logs",
  debug = false,
  limit = 10 * 1024 * 1024,
  keep = 14,
} = {}) {
  const ctx = new AsyncLocalStorage(),
    session = randomUUID().slice(0, 8);
  let seq = 0,
    file = "",
    day = "",
    size = 0,
    queue = [],
    bytes = 0,
    dropped = 0,
    error = "",
    timer;
  function rotate(today) {
    mkdirSync(dir, { recursive: true });
    day = today;
    const list = readdirSync(dir)
      .filter((n) => /^studio-\d{4}-\d{2}-\d{2}-\d{5}\.log$/.test(n))
      .sort();
    const last = list.filter((n) => n.startsWith("studio-" + day + "-")).at(-1);
    let part = last ? Number(last.slice(-9, -4)) : 1;
    size = last ? statSync(join(dir, last)).size : 0;
    if (size >= limit) {
      part++;
      size = 0;
    }
    file = "studio-" + day + "-" + String(part).padStart(5, "0") + ".log";
    const old = list.filter((n) => n !== file);
    while (old.length >= keep) unlinkSync(join(dir, old.shift()));
  }
  function flush() {
    if (!queue.length) return;
    try {
      const today = new Date().toLocaleDateString("sv-SE");
      if (day !== today || size >= limit || !file) rotate(today);
      appendFileSync(join(dir, file), queue.join(""), { mode: 0o600 });
      size += bytes;
      error = "";
    } catch (err) {
      error = err.code || "write_error";
      file = "";
      dropped += queue.length;
      console.error("日志写入失败", error);
    } finally {
      queue = [];
      bytes = 0;
    }
  }
  function write(level, event, fields = {}) {
    if (level === "DEBUG" && !debug) return;
    try {
      const now = new Date();
      const line =
        JSON.stringify(
          {
            time: now.toISOString(),
            local:
              now.toTimeString().slice(0, 8) +
              "." +
              String(now.getMilliseconds()).padStart(3, "0"),
            session,
            seq: ++seq,
            level,
            event,
            ...ctx.getStore(),
            fields,
          },
          clean,
        ) + "\n";
      queue.push(line);
      bytes += Buffer.byteLength(line);
      if (bytes > 65536 || level === "ERROR") flush();
    } catch {
      dropped++;
    }
  }
  const info = (e, d) => write("INFO", e, d),
    trace = (e, d) => write("DEBUG", e, d),
    fail = (e, d) => write("ERROR", e, d);
  timer = setInterval(flush, 200).unref();
  function scope(fields, fn) {
    return ctx.run({ ...ctx.getStore(), ...fields }, fn);
  }
  function status() {
    return { debug, dir: resolve(dir), file, error, dropped };
  }
  function setDebug(value) {
    debug = value;
    info("logging.mode", { debug });
    flush();
    return status();
  }
  async function request(url, opts) {
    const start = performance.now(),
      path = new URL(url).pathname;
    trace("bili.http.begin", { path, method: opts?.method || "GET" });
    try {
      const res = await fetch(url, opts);
      trace("bili.http.end", {
        path,
        status: res.status,
        ms: Math.round(performance.now() - start),
      });
      return res;
    } catch (err) {
      fail("bili.http.error", {
        path,
        kind: err.name,
        cause: err.cause?.code,
        ms: Math.round(performance.now() - start),
      });
      throw err;
    }
  }
  return {
    info,
    trace,
    fail,
    scope,
    status,
    setDebug,
    flush,
    request,
    close() {
      clearInterval(timer);
      flush();
    },
  };
}
