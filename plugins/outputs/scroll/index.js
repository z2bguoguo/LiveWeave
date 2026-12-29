export default {
  id: "scroll",
  label: "列表视图滚动",
  simulate: true,
  hint: "指定展示页列表组件。蓝图指令优先于正在进行的自动滚动。",
  defaults: {
    listId: "",
    destination: "底部",
    pixels: "0",
    itemId: "",
    speed: "0",
  },
  fields: {
    listId: {
      label: "列表组件",
      type: "text",
      hint: "在展示设计中创建列表后按组件名选择。",
    },
    destination: {
      label: "滚动到",
      options: ["底部", "顶部", "像素", "列表项 ID"],
      hint: "像素从顶部开始，列表项按稳定编号定位。",
    },
    pixels: {
      label: "像素位置",
      socket: true,
      hint: "超出范围将停在最近的边界。",
    },
    itemId: {
      label: "列表项 ID",
      type: "template",
      socket: true,
      hint: "可连接入队输出的编号。找不到该行时保持原位。",
    },
    speed: { label: "像素每秒", socket: true, hint: "设为 0 时立即跳转。" },
  },
  ports: ["next"],
  run({ d, get, readInput, check, output }) {
    const target = d.destination;
    if (!["顶部", "底部", "像素", "列表项 ID"].includes(target))
      throw Error("列表滚动目标无效");
    const position =
      target === "像素"
        ? check(+get("pixels"))
        : target === "列表项 ID"
          ? String(readInput("itemId") ?? "")
          : 0;
    if (position === "") throw Error("列表项 ID 不能为空");
    output("scroll", {
      id: d.listId,
      target,
      position,
      speed: Math.max(0, check(+get("speed"))),
    });
  },
};
