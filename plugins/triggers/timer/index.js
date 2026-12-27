export default {
  id: "timer",
  label: "定时器",
  group: "本地控制",
  ports: ["time", "interval"],
  fields: ["ms"],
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
        emit({ time, interval });
      }
    }, 200);
    return () => clearInterval(timer);
  },
};
