import { createHash, createHmac, randomUUID } from "node:crypto";
import { BilibiliApiClient, LiveWS } from "bilibili-live-danmaku";
const aliases = {
  DANMU_MSG: "chat",
  DM: "chat",
  SEND_GIFT: "gift",
  SUPER_CHAT_MESSAGE: "sc",
  SUPER_CHAT: "sc",
  SUPER_CHAT_MESSAGE_DELETE: "scDelete",
  SUPER_CHAT_DEL: "scDelete",
  GUARD_BUY: "guard",
  GUARD: "guard",
  LIKE: "like",
  LIKE_INFO_V3_CLICK: "like",
  LIVE_ROOM_ENTER: "enter",
  LIVE: "live",
  LIVE_START: "live",
  PREPARING: "end",
  LIVE_END: "end",
};
export function mediaURL(value) {
  if (typeof value !== "string") return "";
  try {
    const u = new URL(value.startsWith("//") ? "https:" + value : value);
    if (
      !["http:", "https:"].includes(u.protocol) ||
      (!u.hostname.endsWith(".hdslb.com") &&
        !u.hostname.endsWith(".biliimg.com")) ||
      u.username ||
      u.password ||
      u.port
    )
      return "";
    u.protocol = "https:";
    return u.href;
  } catch {
    return "";
  }
}
export function normalize(raw) {
  const cmd = String(raw.cmd || "").split(":")[0],
    k = cmd.replace(/^LIVE_OPEN_PLATFORM_/, "");
  const d = raw.decoded || raw.data || {},
    i = raw.info || [],
    u = d.user_info || d.userInfo || {};
  const type = k.startsWith("INTERACT_WORD")
    ? { 1: "enter", 2: "follow", 3: "share" }[d.msg_type ?? d.msgType] ||
      "other"
    : aliases[k] || "other";
  return {
    type,
    cmd,
    avatar: mediaURL(
      d.uface ||
        d.face ||
        u.face ||
        u.uface ||
        d.uinfo?.base?.face ||
        i[0]?.[15]?.user?.base?.face ||
        i[0]?.[15]?.uinfo?.base?.face,
    ),
    giftImage: mediaURL(
      d.gift_icon ||
        d.gift_info?.img_basic ||
        d.gift_info?.img_dynamic ||
        d.giftIcon,
    ),
    giftId: d.gift_id ?? d.giftId,
    guardLevel: d.guard_level ?? i[7] ?? 0,
    medal: d.fans_medal_level ?? i[3]?.[0] ?? 0,
    messageId: d.message_id ?? d.id,
    ids: d.message_ids ?? d.ids ?? [],
    duration: d.time ?? d.duration,
    room: d.room_id ?? d.roomid ?? raw.roomid,
    time: d.timestamp ?? d.start_time ?? Math.floor(Date.now() / 1000),
    user:
      i[2]?.[1] ??
      d.uname ??
      u.uname ??
      d.uname_str ??
      d.uinfo?.base?.name ??
      "",
    uid: String(i[2]?.[0] ?? d.open_id ?? u.open_id ?? d.uid ?? u.uid ?? ""),
    text: i[1] ?? d.msg ?? d.message ?? "",
    gift: d.gift_name ?? d.giftName ?? "",
    count: Number(
      d.gift_num ?? d.num ?? d.like_count ?? d.likeCount ?? d.guard_num ?? 1,
    ),
    price: Number(d.rmb ?? d.price ?? 0),
    value: d.guard_level ?? d.fans_medal_level ?? 0,
    raw,
  };
}
export function signed(data, opts) {
  const body = JSON.stringify(data);
  const headers = {
    "x-bili-accesskeyid": opts.id,
    "x-bili-content-md5": createHash("md5").update(body).digest("hex"),
    "x-bili-signature-method": "HMAC-SHA256",
    "x-bili-signature-nonce": randomUUID().replaceAll("-", ""),
    "x-bili-signature-version": "1.0",
    "x-bili-timestamp": String(Math.floor(Date.now() / 1000)),
  };
  headers.Authorization = createHmac("sha256", opts.secret)
    .update(
      Object.keys(headers)
        .sort()
        .map((k) => k + ":" + headers[k])
        .join("\n"),
    )
    .digest("hex");
  return {
    method: "POST",
    headers: {
      ...headers,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body,
    signal: AbortSignal.timeout(9000),
    redirect: "error",
  };
}
async function api(path, data, o) {
  const res = await (o.request || fetch)(
    "https://live-open.biliapi.com/v2/app/" + path,
    signed(data, o),
  );
  const json = await res.json();
  if (json.code !== 0)
    throw Error("开放平台 " + json.code + " " + json.message);
  return json.data;
}
export async function web(o, stage = () => {}) {
  const client = new BilibiliApiClient({
    cookie: o.cookie || "",
    fetch: (url, params) => {
      const path = new URL(url).pathname;
      stage(
        path.endsWith("/GenWebTicket")
          ? "申请网页票据"
          : path.endsWith("/getDanmuInfo")
            ? "获取弹幕地址"
            : path.endsWith("/room_init")
              ? "查询直播间"
              : "获取访客标识",
      );
      return (o.request || fetch)(url, {
        ...params,
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
    },
  });
  if (!client.cookies.get("buvid3")) {
    const { data } = await client.xapiSpi().catch(() => ({}));
    if (data?.b_3) client.cookies.set("buvid3", data.b_3);
    else if (!o.cookie) await client.wwwBilibili();
  }
  const room = (await client.liveRoomInit({ id: Number(o.room) })).data.room_id;
  const { token, host_list } = (await client.xliveGetDanmuInfo({ id: room }))
    .data;
  const host = host_list[0];
  if (!token || !host) throw Error("未获得弹幕地址，请检查房间和登录状态");
  return [
    room,
    {
      address: "wss://" + host.host + ":" + host.wss_port + "/sub",
      key: token,
      uid: Number(client.cookies.get("DedeUserID") || 0),
      buvid: client.cookies.get("buvid3"),
      protover: 3,
    },
  ];
}
export function connector(emit, status, journal) {
  let active;
  async function close(s) {
    if (!s || s.dead) return;
    s.dead = true;
    journal?.info("bili.stop", { mode: s.o.mode });
    clearInterval(s.beat);
    clearInterval(s.watch);
    s.ws?.close();
    if (s.game)
      await api("end", { app_id: s.o.app, game_id: s.game }, s.o).catch(
        () => {},
      );
  }
  async function stop() {
    const s = active;
    active = null;
    clearTimeout(s?.retry);
    status("未连接");
    await close(s);
  }
  async function start(o, attempt = 0) {
    o = { ...o, request: journal?.request };
    journal?.info("bili.connect", { mode: o.mode, attempt });
    if (o.mode === "open") {
      if (!o.id || !o.secret || !o.code || !/^\d{1,19}$/.test(o.app))
        throw Error("请填写完整开放平台参数");
      o = { ...o, app: JSON.rawJSON(String(o.app)) };
    } else if (!/^[1-9]\d{0,14}$/.test(o.room)) throw Error("请输入直播间号");
    await stop();
    const s = (active = { o });
    status("连接中");
    let stage = "连接直播间";
    async function fail(reason) {
      if (s !== active || s.dead) return;
      const delay = Math.min(60, 3 * 2 ** attempt);
      status(reason + " · " + delay + " 秒后重连");
      await close(s);
      if (active === s)
        s.retry = setTimeout(
          () =>
            start({ ...o, app: o.app?.rawJSON ?? o.app }, attempt + 1).catch(
              (err) => status(err.message),
            ),
          delay * 1000,
        );
    }
    try {
      let args;
      if (o.mode === "open") {
        const d = await api("start", { code: o.code, app_id: o.app }, o);
        s.game = d.game_info.game_id;
        if (active !== s) {
          await api("end", { game_id: s.game, app_id: o.app }, o);
          return;
        }
        s.beat = setInterval(
          () =>
            api("heartbeat", { game_id: s.game }, o).catch(() =>
              fail("项目心跳异常"),
            ),
          20000,
        );
        args = [
          Number(d.anchor_info.room_id),
          {
            address: d.websocket_info.wss_link[0],
            authBody: JSON.parse(d.websocket_info.auth_body),
          },
        ];
      } else
        args = await web(o, (v) => {
          stage = v;
        });
      stage = "弹幕长连接";
      if (active !== s) return;
      const ws = (s.ws = new LiveWS(args[0], {
        ...args[1],
        decodeProtobuf: true,
      }));
      let last = Date.now(),
        ok = false;
      s.watch = setInterval(() => {
        if (Date.now() - last > (ok ? 75000 : 15000)) fail("握手或心跳超时");
      }, 5000);
      ws.addEventListener("CONNECT_SUCCESS", ({ data }) => {
        if (s.dead) return;
        if (data?.code) return fail("弹幕鉴权失败");
        ok = true;
        journal?.trace("bili.ws.authenticated", { room: args[0] });
        attempt = 0;
        status("在线 · " + args[0]);
      });
      ws.addEventListener("HEARTBEAT_REPLY", ({ data }) => {
        last = Date.now();
        journal?.trace("bili.ws.heartbeat", { value: data });
        if (!s.dead) emit({ type: "popularity", value: data });
      });
      ws.addEventListener("MESSAGE", ({ data }) => {
        if (!s.dead) {
          const event = normalize(data);
          event.room ??= args[0];
          emit(event);
          if (data.cmd === "LIVE_OPEN_PLATFORM_GAME_END") stop();
        }
      });
      ws.addEventListener("close", (ev) => {
        journal?.info("bili.ws.close", { code: ev.code });
        fail("弹幕断开");
      });
      ws.addEventListener("error", () => fail("连接失败"));
    } catch (err) {
      journal?.fail("bili.error", { kind: err.name, code: err.code, stage });
      if (active !== s || s.dead) return;
      const code = Number(err.code);
      if (
        o.mode === "web" &&
        [-111, -101, -400, -403, -404, -412, -352].includes(code)
      ) {
        const tip =
          code === -111 || code === -101
            ? o.auth === "manual"
              ? "请更新完整的本人 Cookie"
              : "请退出本地登录后重新登录"
            : code === -404 || code === -400
              ? "请核对直播间号"
              : "请在官网确认访问状态后稍后重试";
        status(stage + "失败（" + code + "） · " + tip);
        await close(s);
        if (active === s) active = null;
        return;
      }
      await fail(
        o.mode === "open"
          ? "开放平台连接失败 " + String(err.code || err.message).slice(0, 100)
          : stage +
              "失败" +
              (Number.isFinite(code) ? "（" + code + "）" : "") +
              "，请检查房间号和网络",
      );
    }
  }
  return { start, stop };
}
import { loginSession } from "./login.js";
export default {
  id: "bili",
  liveEvents: [
    "chat",
    "gift",
    "like",
    "enter",
    "follow",
    "share",
    "live",
    "end",
    "popularity",
    "any",
    "raw",
    "guard",
    "sc",
    "scDelete",
  ],
  order: 0,
  label: "哔哩哔哩直播",
  create({ emit, status, journal }) {
    const login = loginSession(undefined, journal),
      client = connector(emit, status, journal);
    const instance = {
      ...client,
      dispose: () => login.clear(),
      routes: {
        "/login/status": () => login.status(),
        "/login/begin": () => login.begin(),
        "/login/poll": (b) => login.poll(b.id),
        "/login/cancel": (b) => login.cancel(b.id),
        "/login/logout": async () => {
          await login.clear();
          await client.stop();
        },
        "/connect": (b) => instance.start(b),
        "/disconnect": () => client.stop(),
      },
      async start(b) {
        if (b.mode === "web" && b.auth === "browser") {
          if (!login.status().loggedIn) throw Error("请先完成 B 站网页登录");
          b.cookie = login.credentials();
        }
        if (b.mode === "web" && b.auth === "guest") b.cookie = "";
        await client.start(b);
      },
    };

    return instance;
  },
};
