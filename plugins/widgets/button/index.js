export default {
  id: "button",
  label: "手动按钮",
  defaults: {
    text: "",
    align: "center",
    w: 260,
    h: 80,
    bg: "#5c47bb",
    alpha: 100,
    triggerValue: 1,
  },
  properties: {},
  render({ h, w, data, rich, content, preview, trigger, fire, clock }) {
    const caption = trigger ? content || trigger.name : "未绑定按钮";
    return preview
      ? caption
      : h(
          "button",
          {
            className: "stageTrigger",
            disabled: !trigger?.enabled,
            onClick: () => fire(trigger.id, w.triggerValue ?? 1),
          },
          caption,
        );
  },
};
