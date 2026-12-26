import { randomUUID } from "node:crypto";

const loginUrl =
  "https://passport.bilibili.com/login?gourl=https%3A%2F%2Fwww.bilibili.com%2F";
const liveUrl = "https://api.live.bilibili.com/";
const allowed = new Set([
  "SESSDATA",
  "bili_jct",
  "DedeUserID",
  "buvid3",
  "buvid4",
]);

async function launch() {
  const { chromium } = await import("playwright-core");
  for (const channel of ["msedge", "chrome"]) {
    try {
      return await chromium.launch({
        channel,
        headless: false,
        chromiumSandbox: true,
        timeout: 15000,
        handleSIGINT: false,
        handleSIGTERM: false,
      });
    } catch {}
  }
  throw Error("无法启动 Edge 或 Chrome，请安装或更新浏览器后重试");
}

// Only cookies applicable to live requests from this new, non-persistent context.
function sessionHeader(items) {
  const jar = new Map();
  for (const { name, value, domain } of items) {
    if (
      !allowed.has(name) ||
      ![
        ".bilibili.com",
        "bilibili.com",
        "api.live.bilibili.com",
        ".live.bilibili.com",
      ].includes(domain) ||
      !/^[!-~]+$/.test(value) ||
      value.includes(";")
    )
      continue;
    jar.set(name, value);
  }
  if (
    !jar.has("SESSDATA") ||
    !jar.has("bili_jct") ||
    !/^\d+$/.test(jar.get("DedeUserID") || "")
  )
    return "";
  return Array.from(jar, ([name, value]) => name + "=" + value).join("; ");
}
export function loginSession(open = launch, journal) {
  let current,
    cookie = "";
  async function finish(p, phase) {
    if (!p || p.phase !== "waiting") return;
    p.phase = phase;
    clearTimeout(p.timer);
    journal?.info("bili.login." + phase);
    await p.browser?.close().catch(() => {});
    p.context = null;
    p.browser = null;
  }
  async function begin() {
    if (cookie) throw Error("请先退出当前本地登录");
    if (current?.phase === "waiting")
      throw Error("已有登录窗口，请先完成登录或取消");
    const p = (current = { id: randomUUID(), phase: "waiting" });
    p.timer = setTimeout(() => finish(p, "expired"), 600000);
    p.timer.unref();
    let opened = false;
    try {
      const browser = await open();
      if (p.phase !== "waiting") {
        await browser.close();
        throw Error();
      }
      p.browser = browser;
      opened = true;
      const context = (p.context = await browser.newContext({
        acceptDownloads: false,
        viewport: null,
      }));
      const page = await context.newPage();
      browser.once("disconnected", () => finish(p, "closed"));
      page.once("close", () => finish(p, "closed"));
      await page.goto(loginUrl, { waitUntil: "commit", timeout: 30000 });
      if (p.phase !== "waiting") throw Error();
      journal?.info("bili.login.open");
      return { id: p.id };
    } catch {
      await finish(p, "failed");
      throw Error(
        opened
          ? "无法打开 B 站官方登录页，请检查网络或重新打开窗口"
          : "无法启动独立登录窗口，请确认本机已安装 Edge 或 Chrome",
      );
    }
  }
  async function poll(id) {
    const p = current;
    if (!p || p.id !== id) return { phase: "expired" };
    if (p.phase === "waiting" && !p.checking) {
      p.checking = true;
      try {
        const items = await p.context.cookies(liveUrl);
        const value = sessionHeader(items);
        if (!value && items.some((c) => c.name === "SESSDATA")) {
          p.partialSince ??= Date.now();
          if (Date.now() - p.partialSince > 20000)
            await finish(p, "incomplete");
        }
        if (value && p === current && p.phase === "waiting") {
          cookie = value;
          await finish(p, "success");
        }
      } catch {
        await finish(p, "closed");
      } finally {
        p.checking = false;
      }
    }
    return { phase: p === current ? p.phase : "expired" };
  }
  return {
    begin,
    poll,
    status: () => ({ loggedIn: !!cookie }),
    async cancel(id) {
      if (current?.id === id) await finish(current, "closed");
    },
    async clear() {
      cookie = "";
      const p = current;
      current = null;
      await finish(p, "closed");
    },
    credentials: () => cookie,
  };
}
