export default {
  id: "loop",
  label: "条件循环",
  hint: "每轮先判断条件，成立则执行循环体。无需回接，循环体结束自动更新变量。达到次数或条件不成立后走完成。",
  defaults: {
    counter: "循环变量",
    start: "0",
    step: "1",
    iterations: "10",
    condition: "true",
  },
  fields: {
    counter: {
      label: "局部变量名",
      type: "text",
      hint: "循环体可读写此变量。嵌套时请使用不同名称。",
    },
    start: { label: "初始值", socket: true, hint: "进入循环时计算一次。" },
    step: {
      label: "每轮增量",
      socket: true,
      hint: "每轮结束后重新计算，可使用负数。",
    },
    iterations: {
      label: "最多次数",
      socket: true,
      hint: "非负整数，最多 10000 次。",
    },
    condition: {
      label: "继续条件",
      socket: true,
      hint: "每轮执行前重新计算，条件为假时退出。",
    },
  },
  ports: ["body", "next", "counterValue", "iteration"],
  portNames: {
    body: "循环体",
    next: "完成",
    counterValue: "循环变量",
    iteration: "轮次",
  },
  async run({ d, c, get, check, body, publish, signal }) {
    const key = d.counter?.trim();
    if (
      !key ||
      key.length > 128 ||
      ["constructor", "prototype", "__proto__"].includes(key)
    )
      throw Error("循环变量名无效");
    const max = +get("iterations");
    if (!Number.isInteger(max) || max < 0 || max > 10000)
      throw Error("循环次数须为 0 到 10000 的整数");
    c.local[key] = check(+get("start"));
    let iteration = 0;
    publish({ counterValue: c.local[key], iteration });
    while (iteration < max && !signal.aborted && get("condition")) {
      publish({ counterValue: c.local[key], iteration: ++iteration });
      await body();
      if (signal.aborted) return false;
      c.local[key] = check(+c.local[key] + Number(get("step")));
      publish({ counterValue: c.local[key], iteration });
    }
  },
};
