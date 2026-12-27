export default {
  id: "ha",
  label: "Home Assistant",
  order: 1,
  description:
    "填写服务器根地址和长期访问令牌。可指定一个监控实体，每 3 秒检查状态。令牌仅在本次连接有效。",
  settings: {
    url: { label: "服务器地址", default: "http://homeassistant.local:8123" },
    token: { label: "长期访问令牌", type: "password" },
    watch: { label: "监控实体（可选）" },
  },
  actions: {
    打开: ["entity"],
    关闭: ["entity"],
    切换: ["entity"],
    设置亮度: ["entity", "brightness"],
    设置灯色: ["entity", "hex"],
    调用服务: ["entity", "service", "payload"],
    读取状态: ["entity"],
  },
  defaults: {
    entity: "light.studio",
    brightness: "70",
    hex: "#8855ff",
    service: "light.turn_on",
    payload: "{}",
  },
  fields: {
    entity: {
      label: "实体编号",
      type: "text",
      hint: "例如 light.studio。使用固定目标，避免弹幕指定其他设备。",
    },
    brightness: { label: "亮度百分比", type: "number", socket: true },
    hex: {
      label: "颜色",
      type: "template",
      socket: true,
      hint: "输入颜色，例如 #ff8800，或插入颜色变量。",
    },
    service: {
      label: "服务名称",
      type: "text",
      hint: "域名和服务名，如 scene.turn_on。",
    },
    payload: {
      label: "参数 JSON",
      type: "text",
      hint: "固定服务参数对象，实体编号单独填写。",
    },
  },
  variables: { connected: "已连接", entityId: "最近实体", state: "最近状态" },
  create({ emit, log }) {
    let session,
      timer,
      info = { connected: false };
    function entity(s) {
      if (!/^[a-z0-9_]+\.[a-z0-9_]+$/.test(s))
        throw Error("请检查实体或服务名");
      return s;
    }
    async function request(s, path, data) {
      const response = await fetch(s.url + "/api/" + path, {
        method: data ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + s.token,
          "Content-Type": "application/json",
        },
        body: data ? JSON.stringify(data) : undefined,
        signal: AbortSignal.any([
          s.controller.signal,
          AbortSignal.timeout(6000),
        ]),
        redirect: "error",
      });
      if (!response.ok)
        throw Error("Home Assistant 请求失败 HTTP " + response.status);
      return response.json();
    }
    async function read(s, key, monitor = false) {
      const result = await request(s, "states/" + entity(key));
      if (s !== session) return;
      info = { connected: true, entityId: key, state: result.state };
      if (monitor) {
        const old = s.previous;
        s.previous = result.state;
        if (old !== undefined && old !== result.state)
          emit({
            type: "haState",
            entityId: key,
            oldState: old,
            newState: result.state,
          });
      }
    }
    function disconnect() {
      session?.controller.abort();
      session = null;
      clearInterval(timer);
      info = { connected: false };
    }
    async function connect({ url, token, watch }) {
      disconnect();
      const u = new URL(url);
      if (
        !["http:", "https:"].includes(u.protocol) ||
        u.username ||
        u.password ||
        !token?.trim()
      )
        throw Error("请填写服务器地址和令牌");
      const s = (session = {
        url: u.origin,
        token: token.trim(),
        controller: new AbortController(),
      });
      try {
        await request(s, "");
        if (s !== session) return;
        info = { connected: true };
        if (watch) {
          await read(s, watch, true);
          if (s !== session) return;
          timer = setInterval(async () => {
            if (s.busy || s !== session) return;
            s.busy = true;
            try {
              await read(s, watch, true);
            } catch {
              if (s === session) log("Home Assistant 状态读取失败");
            } finally {
              s.busy = false;
            }
          }, 3000);
          timer.unref();
        }
      } catch (e) {
        if (s === session) disconnect();
        throw e;
      }
    }
    async function execute(op) {
      const s = session;
      if (!s || !info.connected) throw Error("请先连接 Home Assistant");
      const id = entity(op.entity);
      if (op.action === "读取状态") return read(s, id);
      let service = {
        打开: "homeassistant.turn_on",
        关闭: "homeassistant.turn_off",
        切换: "homeassistant.toggle",
        设置亮度: "light.turn_on",
        设置灯色: "light.turn_on",
      }[op.action];
      let body = {};
      if (op.action === "调用服务") {
        service = entity(op.service);
        try {
          body = JSON.parse(op.payload || "{}");
        } catch {
          throw Error("服务参数不是有效的 JSON");
        }
        if (!body || Array.isArray(body) || typeof body !== "object")
          throw Error("服务参数应为 JSON 对象");
      }
      if (op.action === "设置亮度") {
        if (!(op.brightness >= 0 && op.brightness <= 100))
          throw Error("亮度范围为 0 至 100");
        body.brightness_pct = Math.round(op.brightness);
      }
      if (op.action === "设置灯色") {
        if (!/^#[a-f0-9]{6}$/i.test(op.hex)) throw Error("请输入六位颜色");
        body.rgb_color = op.hex
          .slice(1)
          .match(/../g)
          .map((t) => parseInt(t, 16));
      }
      await request(s, "services/" + service.replace(".", "/"), {
        ...body,
        entity_id: id,
      });
    }
    return { connect, disconnect, execute, status: () => info };
  },
};
