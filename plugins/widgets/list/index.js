const modes = ["关闭", "固定间隔", "列表变化时", "变化后延迟"];
const settings = {
  followMode: "关闭",
  followInterval: 5000,
  followDelay: 500,
  followSpeed: 0,
  browseMode: "关闭",
  browseInterval: 30000,
  browseDelay: 2000,
  browseSpeed: 80,
  browsePause: 1000,
};
const duration = (n) => Math.min(2147483647, Math.max(0, Number(n) || 0));
export function targetOffset(el, target, position) {
  const max = Math.max(0, el.scrollHeight - el.clientHeight);
  if (target === "底部") return max;
  if (target === "顶部") return 0;
  if (target === "列表项 ID") {
    const item = Array.from(el.children).find(
      (row) => row.dataset.rowId === String(position),
    );
    if (!item) return null;
    position = item.offsetTop;
  }
  return Math.max(0, Math.min(max, Number(position) || 0));
}
// A single animator owns scrollTop. Repeated automatic requests coalesce by mode.
export function controller(el, options, clock = globalThis) {
  const w = { ...settings, ...options },
    pending = new Set(),
    timers = [],
    delays = {};
  let raf, hold, active;
  const cancel = () => {
    clock.cancelAnimationFrame(raf);
    clock.clearTimeout(hold);
    active = null;
  };
  function move({ target, position, speed }, done) {
    const from = el.scrollTop;
    let start;
    function tick(now) {
      const to = targetOffset(el, target, position);
      if (to === null) return done();
      start ??= now;
      const distance = speed > 0 ? ((now - start) * speed) / 1000 : Infinity;
      if (distance >= Math.abs(to - from)) {
        el.scrollTop = to;
        done();
        return;
      }
      el.scrollTop = from + Math.sign(to - from) * distance;
      raf = clock.requestAnimationFrame(tick);
    }
    raf = clock.requestAnimationFrame(tick);
  }
  function finish() {
    active = null;
    drain();
  }
  function drain() {
    if (active || !pending.size) return;
    active = pending.values().next().value;
    pending.delete(active);
    if (active === "follow")
      move({ target: "底部", speed: w.followSpeed }, finish);
    else {
      const speed = Math.max(1, +w.browseSpeed || 80);
      move({ target: "顶部", speed }, () => {
        hold = clock.setTimeout(
          () => move({ target: "底部", speed }, finish),
          duration(w.browsePause),
        );
      });
    }
  }
  function enqueue(key) {
    pending.add(key);
    drain();
  }
  const keys = ["follow", "browse"];
  for (const key of keys) {
    if (w[key + "Mode"] === "固定间隔")
      timers.push(
        clock.setInterval(
          () => enqueue(key),
          Math.max(100, duration(w[key + "Interval"])),
        ),
      );
  }
  return {
    changed() {
      for (const key of keys) {
        const mode = w[key + "Mode"];
        if (mode === "列表变化时") enqueue(key);
        if (mode === "变化后延迟") {
          clock.clearTimeout(delays[key]);
          delays[key] = clock.setTimeout(
            () => enqueue(key),
            duration(w[key + "Delay"]),
          );
        }
      }
    },
    command(v) {
      if (v.id !== w.id) return;
      cancel();
      pending.clear();
      for (const timeout of Object.values(delays)) clock.clearTimeout(timeout);
      active = "manual";
      move(v, finish);
    },
    dispose() {
      cancel();
      pending.clear();
      for (const t of timers) clock.clearInterval(t);
      for (const t of Object.values(delays)) clock.clearTimeout(t);
    },
  };
}
function ListView({ React, h, w, data, rich, rows }) {
  const el = React.useRef(),
    runner = React.useRef(),
    previous = React.useRef();
  const signature = React.useMemo(() => JSON.stringify(rows), [rows]);
  const config = JSON.stringify([
    w.id,
    w.list,
    ...Object.keys(settings).map((k) => w[k]),
  ]);
  React.useLayoutEffect(() => {
    const api = (runner.current = controller(el.current, w));
    const receive = (e) => api.command(e.detail);
    window.addEventListener("studio-scroll", receive);
    if (w.followMode === "列表变化时")
      api.command({ id: w.id, target: "底部", speed: 0 });
    return () => {
      window.removeEventListener("studio-scroll", receive);
      api.dispose();
    };
  }, [config]);
  React.useLayoutEffect(() => {
    if (previous.current !== undefined && previous.current !== signature)
      runner.current.changed();
    previous.current = signature;
  }, [signature]);
  return h(
    "div",
    {
      ref: el,
      style: {
        height: "100%",
        overflow: "hidden",
        position: "relative",
        overflowAnchor: "none",
      },
    },
    rows.map((row, i) =>
      h(
        "div",
        {
          key: row.id ?? i,
          "data-row-id": row.id,
          style: { paddingBottom: w.gap },
        },
        rich({ ...data, row, index: i + 1 }),
      ),
    ),
  );
}
export default {
  id: "list",
  label: "列表",
  defaults: { text: "{{index}}   {{row.text}}", h: 320, ...settings },
  properties: {
    followMode: { label: "自动滚到底", options: modes },
    followInterval: {
      label: "触发间隔（毫秒）",
      when: ["followMode", "固定间隔"],
    },
    followDelay: {
      label: "变化后等待（毫秒）",
      when: ["followMode", "变化后延迟"],
    },
    followSpeed: { label: "到底速度（像素/秒，0 立即）", when: ["followMode"] },
    browseMode: { label: "上下翻阅", options: modes },
    browseInterval: {
      label: "翻阅间隔（毫秒）",
      when: ["browseMode", "固定间隔"],
    },
    browseDelay: {
      label: "变化后等待（毫秒）",
      when: ["browseMode", "变化后延迟"],
    },
    browseSpeed: { label: "翻阅速度（像素/秒）", when: ["browseMode"] },
    browsePause: { label: "顶部停留（毫秒）", when: ["browseMode"] },
  },
  render(props) {
    const rows = props.data.lists[props.w.list];
    return props.h(ListView, {
      ...props,
      rows: Array.isArray(rows) ? rows : [],
    });
  },
};
