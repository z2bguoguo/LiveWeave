import { parentPort as port, workerData } from "node:worker_threads";
if (port) {
  const { default: Chat } = await import("@tencentcloud/chat");
  await startIM(Chat, workerData, port);
}
export async function startIM(Chat, credentials, channel) {
  const { appid, sign, uid, token } = credentials;
  const client = Chat.create({ SDKAppID: appid });
  client.setLogLevel(4);
  let authenticated = false,
    ready = false;
  function notify() {
    if (authenticated && client.isReady() && !ready) {
      ready = true;
      channel.postMessage({ type: "ready" });
    }
  }
  const lost = () => channel.postMessage({ type: "lost" });
  client.on(Chat.EVENT.SDK_READY, notify);
  client.on(Chat.EVENT.SDK_NOT_READY, () => {
    if (ready) lost();
  });
  client.on(Chat.EVENT.KICKED_OUT, lost);
  client.on(Chat.EVENT.NET_STATE_CHANGE, ({ data }) => {
    if (ready && data.state !== Chat.TYPES.NET_STATE_CONNECTED) lost();
  });
  channel.on("message", async ({ id, command }) => {
    let ok = false;
    try {
      if (ready && client.isReady()) {
        const msg = client.createTextMessage({
          to: uid,
          conversationType: Chat.TYPES.CONV_C2C,
          payload: { text: JSON.stringify({ ...command, token }) },
        });
        const result = await client.sendMessage(msg, { onlineUserOnly: true });
        ok = result?.code === 0;
      }
    } catch {}
    channel.postMessage({ type: "result", id, ok });
  });
  try {
    await client.login({ userID: "game_" + uid, userSig: sign });
    authenticated = true;
    notify();
  } catch {
    lost();
  }
}
