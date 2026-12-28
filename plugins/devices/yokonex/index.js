import { randomUUID } from "node:crypto";
import QRCode from "qrcode";
import { post, openIM } from "./transport.js";

function parseCode(value) {
  const parts = String(value ?? "")
    .trim()
    .split(/\s+/);
  if (parts.length !== 2)
    throw Error("请粘贴 App 中完整的连接码（用户编号 空格 令牌）");
  const uid = parts[0].replace(/^game_/, ""),
    token = parts[1];
  if (!/^[1-9]\d{0,19}$/.test(uid) || !token || token.length > 2048)
    throw Error("连接码格式无效");
  return { uid, token };
}
function command(mode, value) {
  const id = String(value ?? "").trim();
  if (mode === "游戏序号" && /^(0|[1-9]\d{0,5})$/.test(id))
    return { code: "game_info", data: Number(id) };
  if (mode === "指令 ID" && /^[\p{L}\p{N}][\p{L}\p{N}_.-]{0,63}$/u.test(id))
    return { code: "game_cmd", id };
  throw Error("指令 ID 须以文字或数字开头，游戏序号须为从 0 开始的整数");
}
export function create(
  { emit, log },
  { request = post, open = openIM, now = Date.now } = {},
) {
  let current;
  let status = { connected: false, armed: false, phase: "未连接" };
  function update(fields) {
    const previous = status.connected;
    status = { ...status, ...fields };
    if (previous !== status.connected)
      emit({
        type: "yokonexStatus",
        yokonexOnline: status.connected,
        yokonexState: status.phase,
      });
  }
  function clear(s, phase) {
    if (!s || s !== current) return;
    current = null;
    clearTimeout(s.timer);
    s.controller.abort();
    update({
      connected: false,
      armed: false,
      phase,
      account: "",
      session: "",
      grant: null,
      allowed: [],
      mode: "",
      last: "",
      expires: 0,
    });
    log("役次元 · " + phase);
  }
  function begin(phase) {
    if (current) throw Error("请先断开当前会话或取消扫码");
    const s = (current = {
      controller: new AbortController(),
      session: randomUUID(),
      next: 0,
    });
    update({
      phase,
      session: s.session,
      connected: false,
      armed: false,
      allowed: [],
      last: "",
      count: 0,
    });
    return s;
  }
  function check(s) {
    if (current !== s) throw Error("本次配对已取消");
  }
  async function login(s, { uid, token }, scan) {
    check(s);
    update({ phase: "正在登录腾讯 IM", expires: 0 });
    const auth = (body) => request("user/game_sign", body, s.controller.signal);
    let result = await auth(
      scan ? { uid, token } : { connect_code: uid + " " + token },
    );
    check(s);
    if (result.code === 0) result = await auth({ uid: "game_" + uid, token });
    check(s);
    const appid = Number(result.data?.appid),
      sign = result.data?.sign;
    if (
      result.code !== 1 ||
      !Number.isSafeInteger(appid) ||
      appid <= 0 ||
      typeof sign !== "string" ||
      !sign
    )
      throw Error("登录签名获取失败，请在役次元 App 启动游戏后重新配对");
    s.im = await open({ uid, token, appid, sign }, s.controller.signal, () =>
      clear(s, "连接中断，已锁定"),
    );
    check(s);
    update({
      phase: "IM 已连接，等待本机授权",
      connected: true,
      account: "尾号 " + uid.slice(-4),
    });
    log("役次元 · 腾讯 IM 已连接，输出锁定");
  }
  async function connect({ code }) {
    const credentials = parseCode(code);
    const s = begin("连接中");
    try {
      await login(s, credentials, false);
    } catch (e) {
      clear(s, "连接失败");
      throw e;
    }
  }
  async function scan({ gameCode }) {
    const game_code = String(gameCode ?? "").trim();
    if (!game_code || game_code.length > 128 || /\s/.test(game_code))
      throw Error("请填写 App 内创建的游戏唯一码");
    const s = begin("正在注册二维码");
    const body = { game_code, connect_id: randomUUID() };
    const end = now() + 180000;
    async function poll() {
      check(s);
      if (now() >= end) return clear(s, "二维码已过期");
      const { code, data } = await request(
        "game_auth/query",
        body,
        s.controller.signal,
      );
      check(s);
      if (code !== 1)
        throw Error("扫码接口不可用或游戏不存在，请检查游戏唯一码或使用连接码");
      if (data?.status === "expired") return clear(s, "二维码已过期");
      if (data?.status === "connected")
        return login(
          s,
          parseCode(String(data.uid ?? "") + " " + String(data.token ?? "")),
          true,
        );
      if (data?.status !== "pending") throw Error("扫码响应无效");
      const expires = Math.min(
        end,
        now() + 1000 * Number(data.expires_in ?? 180),
      );
      if (!Number.isFinite(expires) || expires <= now())
        return clear(s, "二维码已过期");
      update({ phase: "等待 App 扫码", expires });
      s.timer = setTimeout(
        () => poll().catch((e) => clear(s, e.message)),
        Math.min(
          expires - now(),
          Math.max(1000, Number(data.retry_after_ms) || 2000),
        ),
      );
    }
    try {
      await poll();
      check(s);
      if (status.expires)
        return {
          session: s.session,
          qr: await QRCode.toDataURL(
            JSON.stringify({ type: "game_connect", ...body }),
            { width: 300, margin: 2 },
          ),
        };
    } catch (e) {
      clear(s, "二维码注册失败");
      throw e;
    }
  }
  function arm({ session, mode, ids, interval }) {
    const s = current;
    if (!s?.im || session !== s.session || s.stopping || status.armed)
      throw Error("请核对当前连接状态");
    const allowed = [
      ...new Set(
        String(ids ?? "")
          .trim()
          .split(/[\s,，]+/),
      ),
    ];
    if (!allowed.length || allowed.length > 64)
      throw Error("请填写 1 到 64 个指令");
    for (const id of allowed) command(mode, id);
    if (!Number.isInteger(interval) || interval < 1 || interval > 3600)
      throw Error("间隔应为 1 到 3600 秒");
    s.interval = interval * 1000;
    update({
      phase: "已授权",
      grant: randomUUID(),
      armed: true,
      allowed,
      mode,
      interval,
    });
    log(
      "役次元 · 已授权 " + allowed.length + " 项，最短间隔 " + interval + " 秒",
    );
  }
  async function stop() {
    const s = current;
    if (!s?.im) {
      clear(s, "已取消连接");
      return;
    }
    if (s.stopping) return s.stopping;
    update({
      armed: false,
      grant: null,
      allowed: [],
      phase: "输出锁定，正在请求停止",
    });
    s.stopping = (async () => {
      try {
        await s.im.send({ code: "game_cmd", id: "_stop_all" });
        check(s);
        update({ phase: "已锁定，停止请求已发送，请在 App 确认" });
      } catch {
        clear(s, "停止未确认，请在 App 或设备端停止");
        throw Error("本地已锁定，停止未确认，请直接操作设备");
      } finally {
        s.stopping = null;
      }
    })();
    return s.stopping;
  }
  async function disconnect() {
    const s = current;
    try {
      if (s?.im && (status.armed || s.stopping)) await stop();
    } finally {
      clear(s, "已断开");
    }
  }
  async function execute(op, signal, initial) {
    if (op.action === "急停") return stop();
    const s = current;
    if (!s?.im || !status.armed || signal?.aborted)
      throw Error("役次元未授权或任务已取消");
    if (initial !== undefined && initial?.grant !== status.grant)
      throw Error("本次执行早于当前授权，已跳过");
    const id = String(
      (op.action === "游戏序号" ? op.gameIndex : op.commandId) ?? "",
    ).trim();
    if (status.mode !== op.action || !status.allowed.includes(id))
      throw Error("役次元指令未获本机授权");
    const payload = command(op.action, id);
    if (s.busy || now() < s.next)
      throw Error("役次元发送中或处于冷却期，已跳过");
    s.busy = true;
    s.next = now() + s.interval;
    try {
      await s.im.send(payload);
      check(s);
      if (status.armed) update({ last: id, count: status.count + 1 });
    } catch {
      clear(s, "发送未确认，已断开并锁定");
      throw Error("役次元发送未确认，请检查 App 和设备");
    } finally {
      s.busy = false;
    }
  }
  return {
    execute,
    disconnect,
    status: () => status,
    routes: {
      "/yokonex/connect": connect,
      "/yokonex/scan": scan,
      "/yokonex/arm": arm,
      "/yokonex/stop": stop,
      "/yokonex/disconnect": disconnect,
      "/yokonex/manual": ({ session, id, grant }) => {
        if (!current || current.session !== session || status.grant !== grant)
          throw Error("会话已改变");
        return execute({ action: status.mode, commandId: id, gameIndex: id });
      },
    },
  };
}
export default {
  id: "yokonex",
  label: "役次元",
  order: 3,
  description:
    "通过役次元 App 配对，使用腾讯 IM 在线发送 App 内配置的游戏指令。连接后需在本机授权。",
  actions: { "指令 ID": ["commandId"], 游戏序号: ["gameIndex"], 急停: [] },
  fields: {
    commandId: {
      type: "text",
      label: "指令 ID",
      hint: "与开发游戏中配置的指令 ID 完全一致，需在外设页授权。",
    },
    gameIndex: {
      type: "text",
      label: "游戏序号",
      hint: "游戏连接页从 0 开始的序号，仅可执行已授权的序号。",
    },
  },
  defaults: { commandId: "", gameIndex: "0" },
  variables: {
    connected: "IM 已连接",
    armed: "已授权",
    phase: "远控状态",
    last: "最近发送指令",
    count: "已发送次数",
    mode: "指令模式",
  },
  create,
};
