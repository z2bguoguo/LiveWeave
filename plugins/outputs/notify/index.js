export default {
  id: "notify",
  label: "通知弹窗",
  hint: "触发展示设计中指定的通知组件，保留本次事件与局部变量。",
  defaults: { noticeId: "", template: "" },
  fields: {
    noticeId: {
      label: "目标弹窗",
      type: "notice",
      hint: "先在展示设计添加通知弹窗。",
    },
    template: {
      label: "替换文字",
      type: "template",
      socket: true,
      hint: "留空使用弹窗的富文本模板。",
    },
  },
  ports: ["next"],
  simulate: true,
  run({ c, d, get, output }) {
    const { raw, ...event } = c.e;
    output("notify", {
      id: d.noticeId,
      text: String(get("template") ?? ""),
      event,
      local: c.local,
      v: c.v,
    });
  },
};
