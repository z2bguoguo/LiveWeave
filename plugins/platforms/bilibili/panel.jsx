import React, {
  useState as use,
  useRef as ref,
  useEffect as effect,
} from "react";
import { Keyboard, Radio } from "lucide-react";
export function createPanel({ api, field, toast }) {
  function BrowserLogin({ room, ready, setReady }) {
    const [ticket, setTicket] = use(null),
      [message, setMessage] = use(""),
      [busy, setBusy] = use(false);
    const mounted = ref(true);
    effect(() => {
      mounted.current = true;
      return () => {
        mounted.current = false;
      };
    }, []);
    const roomRef = ref(room);
    roomRef.current = room;
    effect(() => {
      if (!ticket) return;
      let disposed = false,
        timer;
      async function poll() {
        try {
          const { phase } = await api("login/poll", { id: ticket.id });
          if (disposed) return;
          if (phase === "success") {
            setReady(true);
            setTicket(null);
            setMessage("登录成功");
            const room = roomRef.current.trim();
            if (room)
              await api("connect", { mode: "web", auth: "browser", room });
            return;
          }
          if (phase !== "waiting") {
            setTicket(null);
            setMessage(
              phase === "incomplete"
                ? "B 站未提供完整的网页登录校验信息，请重新登录。"
                : phase === "closed"
                  ? "登录窗口已关闭，尚未完成登录。"
                  : "本次登录已过期，请重新打开登录页。",
            );
            return;
          }
          timer = setTimeout(poll, 2200);
        } catch (err) {
          if (!disposed) {
            setTicket(null);
            setMessage(err.message);
          } else toast(err.message);
        }
      }
      timer = setTimeout(poll, 2000);
      return () => {
        disposed = true;
        clearTimeout(timer);
        api("login/cancel", { id: ticket.id }).catch(() => {});
      };
    }, [ticket]);
    async function begin() {
      setBusy(true);
      setTicket(null);
      setMessage("正在打开 B 站官方登录页…");
      try {
        const session = await api("login/begin");
        if (!mounted.current) {
          await api("login/cancel", { id: session.id });
          return;
        }
        setTicket(session);
        setMessage("请在新窗口完成登录和人机验证。登录成功后窗口会自动关闭。");
      } catch (err) {
        setMessage(err.message);
      } finally {
        setBusy(false);
      }
    }
    return (
      <div className="passport">
        {ready ? (
          <>
            <p>已登录 · 仅本次运行有效</p>
            <button
              onClick={async () => {
                await api("login/logout");
                setReady(false);
                setMessage("已断开直播并清除本地登录状态");
              }}
            >
              退出本地登录
            </button>
          </>
        ) : (
          <>
            <p>
              {message ||
                "使用独立的 Edge 或 Chrome 窗口登录。工作台会自动使用本次登录的 Cookie 连接直播间，仅保存在当前进程内。"}
            </p>
            <div className="line">
              <button disabled={busy || !!ticket} onClick={begin}>
                {ticket ? "等待网页登录" : "打开 B 站官方登录页"}
              </button>
              {ticket && (
                <button
                  onClick={() => {
                    setTicket(null);
                    setMessage("已取消登录");
                  }}
                >
                  取消
                </button>
              )}
            </div>
            <p>请勿在直播中展示登录窗口。登录期间请保留当前页面。</p>
          </>
        )}
      </div>
    );
  }
  function BiliConnect({ info, live }) {
    const [ready, setReady] = use(false);
    effect(() => {
      api("login/status").then((r) => setReady(r.loggedIn));
    }, []);
    const [o, form] = use({
      mode: "web",
      auth: "browser",
      room: "",
      cookie: "",
      app: "",
      code: "",
      id: "",
      secret: "",
    });
    const f = (k, l, t) => field(o, form, k, l, null, t);
    return (
      <main className="scroll">
        <div className="cards liveConnect">
          <article>
            <h2>
              <Radio />
              哔哩哔哩直播
            </h2>
            <p>{live.sources?.bili || "未连接"}</p>
            {field(o, form, "mode", "连接方式", {
              web: "网页弹幕 · 无需开发者 Token",
              open: "直播开放平台",
            })}
            {o.mode === "web" ? (
              <>
                {f("room", "直播间号")}
                {field(o, form, "auth", "登录方式", {
                  browser: "B 站官方网页登录",
                  guest: "游客 · 自动获取访客 Cookie",
                  manual: "手动填写 Cookie",
                })}
                {o.auth === "browser" && (
                  <BrowserLogin
                    room={o.room}
                    ready={ready}
                    setReady={setReady}
                  />
                )}
                {o.auth === "manual" && f("cookie", "本人 Cookie", "password")}
                {o.auth === "guest" && (
                  <p>自动获取访客标识，部分房间可能限制访问或隐藏用户名。</p>
                )}
              </>
            ) : (
              <>
                {f("app", "项目 ID")}
                {f("code", "主播身份码", "password")}
                {f("id", "Access Key ID")}
                {f("secret", "Access Key Secret", "password")}
              </>
            )}
            <div className="line">
              <button
                className="purple"
                disabled={
                  o.mode === "web" &&
                  ((o.auth === "browser" && !ready) ||
                    (o.auth === "manual" && !o.cookie.trim()))
                }
                onClick={() =>
                  api(
                    "connect",
                    o.mode === "web"
                      ? {
                          mode: o.mode,
                          auth: o.auth,
                          room: o.room.trim(),
                          cookie: o.auth === "manual" ? o.cookie.trim() : "",
                        }
                      : { ...o, cookie: "" },
                  )
                }
              >
                连接直播间
              </button>
              <button onClick={() => api("disconnect")}>断开</button>
            </div>
            <hr />
            <h3>
              <Keyboard /> 快捷键服务
            </h3>
            <p>
              {live.keys.length
                ? "全局已注册 " + live.keys.join("、")
                : "网页前台可用 · Windows 全局注册状态见日志"}
            </p>
            <p>
              在蓝图的事件节点中选择快捷键，点击键位框后按组合键。可选择仅管理页或系统全局。连接到急停的快捷键仅在管理页响应。
            </p>
          </article>
        </div>
      </main>
    );
  }
  return BiliConnect;
}
