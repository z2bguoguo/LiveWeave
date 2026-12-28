import { Worker } from "node:worker_threads";

const base = "https://suo.jiushu1234.com/api.php/";
export async function post(path, body, signal) {
  try {
    const r = await fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    });
    if (!r.ok) throw Error();
    const result = await r.json();
    if (result.code === 1 || result.code === 0) return result;
  } catch {}
  throw Error("役次元服务请求失败，请检查网络和 App 版本");
}

// Keep the SDK's socket, credentials, timers and diagnostic output scoped to
// one connection. Only acknowledgements and connection events cross back.
export function openIM(credentials, signal, onLost) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./im.js", import.meta.url), {
      workerData: credentials,
      stdout: true,
      stderr: true,
      execArgv: [],
    });
    worker.stdout.resume();
    worker.stderr.resume();
    let closed = false,
      ready = false,
      seq = 0;
    const pending = new Map();
    const timeout = setTimeout(close, 20000);
    function close() {
      if (closed) return;
      closed = true;
      clearTimeout(timeout);
      signal.removeEventListener("abort", close);
      void worker.terminate();
      for (const done of pending.values()) done(false);
      pending.clear();
      if (!ready)
        reject(Error("腾讯 IM 登录失败或超时，请检查连接码并重新连接"));
      else if (!signal.aborted) onLost();
    }
    function send(command) {
      return new Promise((res, rej) => {
        if (closed) return rej(Error("役次元连接已关闭"));
        const id = ++seq;
        const timer = setTimeout(close, 6000);
        pending.set(id, (ok) => {
          clearTimeout(timer);
          pending.delete(id);
          if (ok) res();
          else rej(Error("腾讯 IM 未确认发送"));
        });
        worker.postMessage({ id, command });
      });
    }
    signal.addEventListener("abort", close, { once: true });
    worker.on("error", close);
    worker.on("exit", close);
    worker.on("message", (m) => {
      if (closed) return;
      if (m.type === "ready") {
        clearTimeout(timeout);
        ready = true;
        resolve({ send });
      } else if (m.type === "result") pending.get(m.id)?.(m.ok);
      else close();
    });
    if (signal.aborted) close();
  });
}
