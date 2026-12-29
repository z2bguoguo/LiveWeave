export default {
  id: "timer",
  label: "定时触发器",
  group: "本地控制",
  ports: ["time", "interval"],
  fields: ["timerMode", "ms"],
  defaults: { timerMode: "重复", ms: "5000" },
  parameters: {
    timerMode: {
      label: "定时模式",
      options: ["重复", "仅一次"],
      hint: "仅一次在启用或保存蓝图后计时，触发后停止。",
    },
    ms: { label: "间隔毫秒", hint: "可使用变量，最短 500 毫秒。" },
  },
  order: 15,
  bind({ d, expr, state, emit }) {
    let last = Date.now();
    const timer = setInterval(() => {
      let interval;
      try {
        interval = Math.max(
          500,
          Number(
            expr(d.ms || "1000", { ...state, e: state.last, now: Date.now() }),
          ) || 1000,
        );
      } catch {
        return;
      }
      const time = Date.now();
      if (time - last >= interval) {
        last = time;
        if (d.timerMode === "仅一次") clearInterval(timer);
        emit({ time, interval });
      }
    }, 50);
    return () => clearInterval(timer);
  },
};
