import { randomUUID } from "node:crypto";
import QRCode from "qrcode";

const passport = "https://passport.bilibili.com/x/passport-login/web/qrcode/";
const allowed = new Set([
  "SESSDATA",
  "DedeUserID",
  "DedeUserID__ckMd5",
  "bili_jct",
  "buvid3",
  "buvid4",
  "sid",
]);
function capture(jar, headers) {
  for (const line of headers.getSetCookie()) {
    const pair = line.split(";", 1)[0],
      pos = pair.indexOf("=");
    const key = pair.slice(0, pos).trim(),
      value = pair.slice(pos + 1);
    if (pos > 0 && allowed.has(key) && /^[!-~]+$/.test(value))
      jar.set(key, value);
  }
}
function serialize(jar) {
  return Array.from(jar, ([k, v]) => k + "=" + v).join("; ");
}
async function request(fetcher, path, jar) {
  try {
    const headers = {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Referer: "https://www.bilibili.com/",
    };
    if (jar.size) headers.Cookie = serialize(jar);
    const res = await fetcher(passport + path, {
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    const body = await res.json();
    if (!res.ok || body.code !== 0 || !body.data) throw Error();
    capture(jar, res.headers);
    return body.data;
  } catch {
    throw Error("无法访问 B 站登录服务，请检查网络或稍后重试");
  }
}
export function loginSession(fetcher = fetch) {
  let pending,
    cookie = "";
  function status() {
    return { loggedIn: !!cookie };
  }
  function cancel(id) {
    if (!id || pending?.id === id) pending = null;
  }
  async function begin() {
    const p = (pending = { id: randomUUID(), jar: new Map() });
    const data = await request(fetcher, "generate", p.jar);
    if (
      !/^https:\/\/passport\.bilibili\.com\//.test(data.url) ||
      !data.qrcode_key
    )
      throw Error("B 站未返回有效登录二维码");
    const qr = await QRCode.toDataURL(data.url, { width: 248, margin: 3 });
    if (p !== pending) throw Error("登录请求已取消");
    p.key = data.qrcode_key;
    p.expires = Date.now() + 180000;
    return { id: p.id, qr };
  }
  async function poll(id) {
    const p = pending;
    if (!p?.key || p.id !== id || Date.now() > p.expires)
      return { phase: "expired" };
    if (p.busy) return { phase: "waiting" };
    p.busy = true;
    try {
      const d = await request(
        fetcher,
        "poll?qrcode_key=" + encodeURIComponent(p.key),
        p.jar,
      );
      if (p !== pending) return { phase: "expired" };
      if (d.code === 86101) return { phase: "waiting" };
      if (d.code === 86090) return { phase: "confirm" };
      pending = null;
      if (d.code === 86038 || Date.now() > p.expires)
        return { phase: "expired" };
      if (
        d.code !== 0 ||
        !p.jar.has("SESSDATA") ||
        !/^\d+$/.test(p.jar.get("DedeUserID"))
      )
        throw Error("登录未完成，请重新扫码");
      cookie = serialize(p.jar);
      return { phase: "success" };
    } finally {
      p.busy = false;
    }
  }
  return {
    begin,
    poll,
    status,
    cancel,
    clear() {
      pending = null;
      cookie = "";
    },
    credentials() {
      return cookie;
    },
  };
}
