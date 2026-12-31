import React, {
  useState as use,
  useRef as ref,
  useEffect as effect,
} from "react";
import { Square } from "lucide-react";
import { bluetooth } from "./ble.js";
let disconnectBLE;
export function createPanel({ api, Input, field, json }) {
  function DgPanel({ info, live }) {
    const [ip, net] = use(info.ips[0]),
      [v, ver] = use(4),
      [qr, image] = use(""),
      [id, choose] = use(""),
      [cap, limit] = use(live.state.devices?.dg?.cap || 5),
      [sending, setSending] = use(false),
      [feedback, setFeedback] = use(""),
      [ble, report] = use("");
    const d = live.state.devices?.dg || live.state.device;
    const target = d.slots?.find((s) => s.id === id);
    const isBLE = target?.ble;
    const props = d.slots?.find((s) => s.id === d.target)?.props;
    const a = props?.intensityA ?? props?.a ?? "—";
    const b = props?.intensityB ?? props?.b ?? "—";
    effect(() => {
      if (!target && d.slots?.length)
        choose(d.target || d.slots.find((x) => x.ble)?.id || d.slots[0].id);
    }, [target, d.target, d.slots]);

    const refresh = () => api("qr", { ip, v }).then((r) => image(r.qr));
    effect(() => {
      refresh();
    }, [ip, v]);
    return (
      <>
        <div className="devicebar">
          <div>
            <h2>DG-LAB</h2>
            {d.slots?.find((s) => s.id === d.target)?.name || "当前未授权设备"}
          </div>
          {d.armed && (
            <div>
              软件目标 A/B {d.levels?.join("/")} · 最近上报 A/B {a}/{b}
              <small>（上报值不代表实测输出）</small>
              {d.holding?.some(Boolean) && (
                <div style={{ color: "#ffb591" }}>
                  持续保持中　
                  {["A", "B"].filter((_, i) => d.holding[i]).join("、")} 通道
                </div>
              )}
            </div>
          )}
          <button className="red" onClick={() => api("devices/dg/stop")}>
            <Square />
            急停并锁定
          </button>
        </div>
        {d.resend?.map((op) => {
          const summary =
            op.channel +
            " 通道 · 目标 " +
            op.value +
            " · " +
            (info.waves?.[op.wave]?.label || op.wave) +
            " · " +
            (op.ms === -1 ? "持续保持" : op.ms + " 毫秒");
          return (
            <p key={op.id}>
              已确认归零　{summary}　
              <button
                disabled={sending}
                title="仅重发这次组合动作，30 秒内有效，不重跑蓝图"
                onClick={async () => {
                  if (!confirm("确认设备已停止并手动重发一次？\n" + summary))
                    return;
                  setSending(true);
                  setFeedback("正在重新检查通道…");
                  try {
                    await api("devices/dg/resend", { id: op.id });
                    setFeedback("已重发，请核对设备上报");
                  } catch (e) {
                    setFeedback(e.message);
                  } finally {
                    setSending(false);
                  }
                }}
              >
                重发一次
              </button>
            </p>
          );
        })}
        {feedback && <p role="status">{feedback}</p>}
        <div className="cards">
          <article>
            <h2>DG-LAB · 手机扫码</h2>
            {field({ ip }, (x) => net(x.ip), "ip", "局域网网卡", info.ips)}
            <label>
              连接协议
              <Input
                value={v}
                options={{ 3: "V3 兼容模式", 4: "V4 多设备" }}
                on={(x) => ver(+x)}
              />
            </label>
            {qr && <img src={qr} width="235" />}
            <p>
              手机和电脑连接同一局域网。在 App 中扫描，勿将二维码展示给观众。
            </p>
            <button
              onClick={async () => {
                await api("rotate");
                refresh();
              }}
            >
              断开配对并更换二维码
            </button>
          </article>
          <article>
            <h2>蓝牙直连</h2>
            <p>
              请使用 Edge / Chrome，关闭手机对设备的占用，并保持本管理页打开。
            </p>
            <div className="line">
              {[2, 3].map((k) => (
                <button
                  key={k}
                  onClick={async () => {
                    if (disconnectBLE) await disconnectBLE();
                    disconnectBLE = await bluetooth(k, report);
                  }}
                >
                  郊狼 {k}.0
                </button>
              ))}
              <button onClick={() => disconnectBLE?.()}>断开</button>
            </div>
            <p>
              {d.slots?.some((s) => s.ble)
                ? d.bleSession
                  ? "蓝牙已连接 · 已授权，无倒计时"
                  : "蓝牙已连接 · 未授权"
                : ble}
            </p>
            <hr />
            <h2>设备授权</h2>
            <label>
              目标设备
              <Input
                value={id}
                options={{
                  "": "选择已连接的设备",
                  ...Object.fromEntries(
                    (d.slots || []).map((x) => [x.id, x.name]),
                  ),
                }}
                on={choose}
              />
            </label>
            <label>
              软件强度上限
              <Input type="number" value={cap} on={limit} />
            </label>
            <p>
              {isBLE
                ? "蓝牙直连不计时。授权在当前连接内持续有效，急停、超限保护或断开连接后需重新授权。"
                : "扫码只建立连接。选择目标并授权后，蓝图才能控制设备。本次连接授权不限时，急停、换码或断线后需重新授权。"}
            </p>
            <p>
              单独调整强度不会发送波形。要同时发送，请在设备节点选择「强度与波形」。请先在设备端设置限制，保持物理开关可用。软件急停依赖连接，断线时请立即在设备端停止。
            </p>
            <button
              className="red"
              onClick={() => {
                if (
                  confirm(
                    isBLE
                      ? "允许已启用的蓝图在本次蓝牙连接期间控制所选设备？授权不计时，保存蓝图仍保留授权。"
                      : "允许已启用的蓝图在本次扫码连接内控制所选设备？不限时，保存后新蓝图也能使用该授权。急停、换码或断线后失效。",
                  )
                )
                  api("arm", { id, cap });
              }}
            >
              {isBLE
                ? d.target === id
                  ? "更新蓝牙授权"
                  : "授权本次蓝牙连接"
                : "授权本次扫码连接"}
            </button>
            {d.links?.map((link) => (
              <p key={link.ref}>
                {link.protocol} · {link.ref}　收 / 发 {link.rx} / {link.tx}
                <br />
                探测应答 {link.replies} / {link.probes}　传输层应答 {link.pongs}
                <br />
                往返 {link.latency ?? "—"} 毫秒
              </p>
            ))}
            {d.lastClose && (
              <p>
                上次断开 · {d.lastClose.code} · {d.lastClose.reason} ·{" "}
                {(d.lastClose.ms / 1000).toFixed(1)} 秒<br />
                探测应答 {d.lastClose.replies} / {d.lastClose.probes}
                　传输层应答 {d.lastClose.pongs}
              </p>
            )}
            {d.slots?.some((s) => s.hasDevice === false) && (
              <p>手机已连接，设备槽位报告未就绪。请在 App 中核对硬件状态。</p>
            )}
            <pre>{json(d.slots)}</pre>
          </article>
        </div>
      </>
    );
  }
  return DgPanel;
}
