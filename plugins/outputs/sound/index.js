export default {
  id: "sound",
  label: "播放音效",
  hint: "选择已上传的音效和播放端。音量为 0 到 100。",
  defaults: { soundId: "", volume: "80", destination: "overlay" },
  ports: ["next"],
  fields: {
    soundId: {
      label: "音效文件",
      type: "sound",
      hint: "在音效库上传或试听本地文件。",
    },
    volume: {
      label: "音量",
      type: "number",
      socket: true,
      hint: "百分比，0 静音，100 原始音量。",
    },
    destination: {
      label: "播放位置",
      options: { overlay: "展示页 / OBS", desk: "管理页" },
      hint: "仅向指定类型的页面发送一次播放请求。",
    },
  },
  simulate: true,
  run({ d, readInput, output }) {
    const volume = Number(readInput("volume"));
    if (!Number.isFinite(volume) || volume < 0 || volume > 100)
      throw Error("音量须为 0 至 100");
    output("sound", { id: d.soundId, destination: d.destination, volume });
  },
};
