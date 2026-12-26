const v2uuid = (n) => "955a" + n.toString(16) + "-0fe2-f5aa-a094-84b8d4f3e8ad";
const le = (n) => Uint8Array.of(n, n >> 8, n >> 16);
export const strength2 = (a, b) => le(((a * 10) << 11) | (b * 10));
export function wave2(frame) {
  const f = frame[0],
    period =
      f <= 100 ? f : f <= 200 ? (f - 100) * 5 + 100 : (f - 200) * 10 + 600;
  const x = Math.max(1, Math.floor(Math.sqrt(period / 1000) * 15));
  const z = Math.min(20, Math.floor(Math.min(...frame.slice(4)) / 5));
  return le(x | ((period - x) << 5) | (z << 15));
}
export const packet3 = ([a, b], [x, y]) =>
  Uint8Array.of(176, 15, a, b, ...x, ...y);
const quiet = [10, 10, 10, 10, 0, 0, 0, 0];
export async function bluetooth(v, report) {
  if (!navigator.bluetooth)
    throw Error("请在电脑上使用支持 Web Bluetooth 的 Chrome 或 Edge");
  const old = v === 2,
    uuid = (n) => (old ? v2uuid(n) : n),
    service = uuid(old ? 0x180b : 0x180c);
  const dev = await navigator.bluetooth.requestDevice({
    filters: [{ namePrefix: old ? "D-LAB ESTIM01" : "47L121000" }],
    optionalServices: [service, uuid(0x180a)],
  });
  let socket,
    closing = false,
    pending = Promise.resolve(),
    zero = async () => {};
  async function close() {
    if (closing) return;
    closing = true;
    socket?.close();
    try {
      await pending.catch(() => {});
      await zero();
    } catch {
    } finally {
      dev.gatt.disconnect();
      report("蓝牙已断开");
    }
  }
  try {
    const gatt = await dev.gatt.connect(),
      svc = await gatt.getPrimaryService(service);
    const get = (n) => svc.getCharacteristic(uuid(n));
    const write = (ch, v) =>
      ch.properties.write
        ? ch.writeValueWithResponse(v)
        : ch.writeValueWithoutResponse(v);
    const ch = await get(old ? 0x1504 : 0x150a),
      notify = old ? ch : await get(0x150b);
    zero = () =>
      write(ch, old ? strength2(0, 0) : packet3([0, 0], [quiet, quiet]));
    await zero();
    let a, b, power;
    if (old) {
      await write(await get(0x1507), Uint8Array.of(10, 208, 7));
      a = await get(0x1506);
      b = await get(0x1505);
    }
    try {
      power = (
        await (
          await (
            await gatt.getPrimaryService(uuid(0x180a))
          ).getCharacteristic(uuid(0x1500))
        ).readValue()
      ).getUint8(0);
    } catch {}
    await notify.startNotifications();
    socket = new WebSocket("ws://" + location.host + "/ble" + v);
    const send = (data) => {
      if (socket.readyState === 1) socket.send(JSON.stringify(data));
    };
    notify.oncharacteristicvaluechanged = (e) => {
      const buf = e.target.value;
      if (old && buf.byteLength >= 3) {
        const n = buf.getUint16(0, true) + (buf.getUint8(2) << 16);
        send({ a: ((n >> 11) & 2047) / 10, b: (n & 2047) / 10, power });
      } else if (!old && buf.byteLength >= 4 && buf.getUint8(0) === 177)
        send({ a: buf.getUint8(2), b: buf.getUint8(3), power });
    };
    socket.onopen = () => {
      send({ a: 0, b: 0, power });
      report("已直连 " + dev.name);
    };
    socket.onmessage = ({ data }) => {
      const { levels, frames, at } = JSON.parse(data);
      pending = pending.then(async () => {
        if (closing) return;
        if (Date.now() - at > 350) throw Error("蓝牙写入超时");
        if (old) {
          await write(ch, strength2(...levels));
          await write(a, wave2(frames[0]));
          await write(b, wave2(frames[1]));
        } else await write(ch, packet3(levels, frames));
        send({ ack: at });
      });
      pending.catch(close);
    };
    socket.onclose = close;
    dev.ongattserverdisconnected = close;
    window.addEventListener("pagehide", close, { once: true });
    return close;
  } catch (err) {
    await close();
    throw err;
  }
}
