import sdk from "openrgb-sdk";
export default {
  id: "openrgb",
  label: "OpenRGB",
  order: 2,
  description:
    "先启动 OpenRGB 的 SDK Server。连接后可查看设备编号，整机灯色需要设备支持直接控制。",
  settings: {
    host: { label: "主机", default: "127.0.0.1" },
    port: { label: "端口", default: 6742, type: "number" },
  },
  actions: {
    设置灯色: ["controller", "hex"],
    关闭灯光: ["controller"],
    单灯颜色: ["controller", "led", "hex"],
    加载配置: ["profile"],
  },
  fields: {
    controller: {
      label: "设备编号",
      type: "number",
      socket: true,
      hint: "从 0 开始，-1 表示全部设备。",
    },
    hex: {
      label: "颜色",
      type: "template",
      socket: true,
      hint: "六位颜色，例如 #33bbff。",
    },
    led: {
      label: "灯珠编号",
      type: "number",
      socket: true,
      hint: "从 0 开始。",
    },
    profile: { label: "配置文件名", type: "text" },
  },
  defaults: { controller: "0", led: "0", hex: "#33bbff", profile: "" },
  variables: { connected: "已连接", count: "控制器数量", color: "最近灯色" },
  create({ emit }, Client = sdk.Client) {
    let client,
      info = { connected: false, count: 0 },
      generation = 0;
    function disconnect() {
      generation++;
      const c = client;
      client = undefined;
      const notify = info.connected;
      info = { connected: false, count: 0 };
      c?.disconnect();
      c?.socket?.destroy();
      if (notify) emit({ type: "rgbStatus", online: false, controllers: 0 });
    }
    async function connect({ host, port }) {
      disconnect();
      const gen = generation;
      if (!host || !Number.isInteger(+port) || port < 1 || port > 65535)
        throw Error("地址或端口无效");
      const c = (client = new Client("Bili Live", +port, host));
      const lost = () => {
        if (client === c) disconnect();
      };
      c.on("error", lost);
      c.on("disconnect", lost);
      let timeout;
      try {
        const devices = await Promise.race([
          (async () => {
            await c.connect(3000);
            const count = await c.getControllerCount();
            if (count > 256) throw Error();
            const items = [];
            for (let i = 0; i < count; i++) {
              const d = await c.getControllerData(i);
              items.push({ name: d.name, leds: d.colors.length });
            }
            return items;
          })(),
          new Promise((_, reject) => {
            timeout = setTimeout(reject, 12000);
          }),
        ]);
        if (gen !== generation) return;
        info = { connected: true, count: devices.length, devices };
        emit({ type: "rgbStatus", online: true, controllers: devices.length });
      } catch {
        lost();
        throw Error("无法连接 OpenRGB，请检查 SDK Server 与端口");
      } finally {
        clearTimeout(timeout);
      }
    }
    function execute(op) {
      if (!info.connected) throw Error("请先连接 OpenRGB");
      if (op.action === "加载配置") {
        if (!op.profile?.trim() || /[\\/\0]/.test(op.profile))
          throw Error("请填写配置文件名");
        return client.loadProfile(op.profile);
      }
      const hex = op.action === "关闭灯光" ? "#000000" : op.hex;
      if (!/^#[0-9a-f]{6}$/i.test(hex)) throw Error("颜色格式应为 #rrggbb");
      const [red, green, blue] = hex
          .slice(1)
          .match(/../g)
          .map((v) => parseInt(v, 16)),
        color = { red, green, blue };
      const ids =
        op.controller === -1 ? info.devices.map((_, i) => i) : [op.controller];
      if (
        !ids.length ||
        ids.some((i) => !Number.isInteger(i) || !info.devices[i]?.leds)
      )
        throw Error("设备不存在或没有可写灯珠");
      if (
        op.action === "单灯颜色" &&
        ids.some(
          (i) =>
            !Number.isInteger(op.led) ||
            op.led < 0 ||
            op.led >= info.devices[i].leds,
        )
      )
        throw Error("灯珠编号超出范围");
      for (const i of ids) {
        client.setCustomMode(i);
        if (op.action === "单灯颜色") client.updateSingleLed(i, op.led, color);
        else client.updateLeds(i, Array(info.devices[i].leds).fill(color));
      }
      info.color = hex;
    }
    return { connect, disconnect, execute, status: () => info };
  },
};
