export function parseTime(time) {
  if (!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time))
    throw Error("定点时间请按 24 小时制填写，如 20:30:00");
  return time.split(":").map(Number);
}
export default {
  id: "daily",
  label: "每天定时触发",
  group: "本地控制",
  hint: "按工作台电脑的本地时间每天触发一次。",
  fields: ["atTime"],
  defaults: { atTime: "20:00:00" },
  parameters: {
    atTime: {
      label: "每日时间",
      type: "text",
      hint: "按电脑本地时间，填写时:分或时:分:秒。",
    },
  },
  ports: ["time"],
  validate(d) {
    parseTime(d.atTime);
  },
  bind({ d, emit }) {
    const [h, m, s = 0] = parseTime(d.atTime);
    let timer;
    function schedule() {
      const now = new Date(),
        next = new Date(now);
      next.setHours(h, m, s, 0);
      if (next <= now) next.setDate(next.getDate() + 1);
      timer = setTimeout(() => {
        emit({ time: Date.now() });
        schedule();
      }, next - now);
    }
    schedule();
    return () => clearTimeout(timer);
  },
};
