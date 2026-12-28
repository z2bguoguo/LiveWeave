// A self-contained device panel loaded by the management page at runtime.
export default function createPanel(React) {
  const { createElement: h, useState, useEffect } = React;
  return function YokonexPanel({ api, live }) {
    const s = live.state.devices?.yokonex || {};
    const [code, setCode] = useState(""),
      [game, setGame] = useState(""),
      [scan, setScan] = useState(false),
      [qr, picture] = useState(null),
      [pending, wait] = useState(false),
      [message, notice] = useState(""),
      [mode, select] = useState("指令 ID"),
      [ids, allow] = useState(""),
      [interval, delay] = useState(3),
      [clock, tick] = useState(Date.now());
    useEffect(() => {
      if (!s.expires) return;
      tick(Date.now());
      const id = setInterval(() => tick(Date.now()), 1000);
      return () => clearInterval(id);
    }, [s.expires]);
    useEffect(() => {
      if (s.connected || !s.session) picture(null);
    }, [s.connected, s.session]);
    async function run(action, data = {}) {
      const urgent = action === "stop" || action === "disconnect";
      if (!urgent) wait(true);
      notice("");
      try {
        const result = await api("yokonex/" + action, data);
        if (action === "scan") picture(result);
        if (action === "manual") notice("消息已发送，请在 App 确认设备状态。");
      } catch (err) {
        notice(err.message);
      } finally {
        if (!urgent) wait(false);
      }
    }
    const button = (label, onClick, style = "", disabled = pending) =>
      h(
        "button",
        { type: "button", className: style, onClick, disabled },
        label,
      );
    const field = (label, value, onChange, attrs = {}) =>
      h(
        "label",
        null,
        label,
        h("input", {
          value,
          autoComplete: "off",
          onChange: (e) => onChange(e.target.value),
          ...attrs,
        }),
      );
    const row = (...items) =>
      h("div", { className: "line", style: { flexWrap: "wrap" } }, ...items);
    const text = (v) => h("p", null, v);
    const section = (...items) => h("article", null, ...items);
    const pairing = section(
      h("h2", null, "役次元 · 远程控制"),
      row(
        button("急停并锁定", () => run("stop"), "red", false),
        (s.session || pending) &&
          button(
            s.connected ? "断开" : "取消连接",
            () => run("disconnect"),
            "",
            false,
          ),
      ),
      h("h3", null, s.phase || "未连接"),
      s.account && text("账号" + s.account),
      text(
        "急停会立即锁定本地输出，并尝试发送停止请求。App 的全局停止功能仍在开发，请保留设备端停止方式。",
      ),
      !s.session &&
        h(
          React.Fragment,
          null,
          row(
            button("粘贴连接码", () => setScan(false), scan ? "" : "purple"),
            button(
              "扫码配对（联调）",
              () => setScan(true),
              scan ? "purple" : "",
            ),
          ),
          scan
            ? h(
                React.Fragment,
                null,
                text(
                  "先在役次元 App 中创建游戏，再填写游戏唯一码。扫码接口处于联调阶段，如不可用请使用连接码。",
                ),
                field("游戏唯一码", game, setGame, {
                  placeholder: "填写 App 中的 game_code",
                }),
                button(
                  "生成二维码",
                  () => run("scan", { gameCode: game }),
                  "purple",
                  pending || !game.trim(),
                ),
              )
            : h(
                React.Fragment,
                null,
                text(
                  "在 App 连接自己的设备，打开联动游戏并启动，将完整连接码粘贴到下方。旧版可填写用户编号、空格和游戏令牌。",
                ),
                field("连接码", code, setCode, {
                  type: "password",
                  placeholder: "仅用于本次连接，不会保存",
                }),
                button(
                  "连接役次元",
                  () => {
                    run("connect", { code });
                    setCode("");
                  },
                  "purple",
                  pending || !code.trim(),
                ),
              ),
        ),
      s.expires > 0 &&
        s.session === qr?.session &&
        qr?.qr &&
        h(
          React.Fragment,
          null,
          h("img", {
            src: qr.qr,
            alt: "役次元扫码配对",
            style: { maxWidth: "100%" },
          }),
          text(
            "请用役次元 App 扫码 · 剩余 " +
              Math.max(0, Math.ceil((s.expires - clock) / 1000)) +
              " 秒",
          ),
        ),
      message && h("p", { role: "status" }, message),
    );
    const auth = section(
      h("h2", null, "远控授权"),
      text(
        "仅在设备使用者知情同意并能随时停止时授权。请先在手机上核对动作和限制。IM 在线不代表硬件在线。",
      ),
      s.armed
        ? h(
            React.Fragment,
            null,
            h("h3", null, "已允许的" + s.mode),
            text(
              "每次点击都会实际发送一条指令。最短间隔 " + s.interval + " 秒。",
            ),
            row(
              ...s.allowed.map((id) =>
                button("发送 " + id, () => {
                  if (confirm("向当前役次元会话发送「" + id + "」？"))
                    run("manual", { id, session: s.session, grant: s.grant });
                }),
              ),
            ),
            text(
              "本次已发送 " + s.count + " 条 · 最近指令 " + (s.last || "无"),
            ),
            text("更换指令前请先急停并锁定。"),
          )
        : h(
            React.Fragment,
            null,
            h(
              "label",
              null,
              "指令模式",
              h(
                "select",
                {
                  value: mode,
                  onChange: (e) => {
                    select(e.target.value);
                    allow("");
                  },
                },
                h("option", { value: "指令 ID" }, "指令连接页 · 指令 ID"),
                h("option", { value: "游戏序号" }, "游戏连接页 · 游戏序号"),
              ),
            ),
            field("允许的" + mode + "（多个用逗号分开）", ids, allow, {
              placeholder:
                mode === "指令 ID"
                  ? "填写 App 已配置的指令 ID"
                  : "序号从 0 开始",
            }),
            field("最短发送间隔（秒）", interval, delay, {
              type: "number",
              min: 1,
              max: 3600,
            }),
            button(
              "授权本次连接",
              () => {
                if (
                  confirm(
                    "确认设备使用者已同意，并核对了账号、动作与设备端限制？",
                  )
                )
                  run("arm", {
                    session: s.session,
                    mode,
                    ids,
                    interval: Number(interval),
                  });
              },
              "purple",
              pending || !s.connected || !ids.trim(),
            ),
          ),
      h("hr"),
      text(
        "蓝图中添加「设备 → 役次元」，选择相同模式，填写已获授权的 ID 或序号。超出授权范围或冷却期内的请求会被丢弃。",
      ),
    );
    return h("div", { className: "cards" }, pairing, auth);
  };
}
