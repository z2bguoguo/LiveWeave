export default {
  id: "list",
  label: "列表",
  defaults: { text: "{{index}}   {{row.text}}", h: 320 },
  properties: {},
  render({ h, w, data, rich, content, preview, trigger, fire, clock }) {
    const rows = data.lists[w.list];
    return Array.isArray(rows)
      ? rows.map((row, i) =>
          h(
            "div",
            { key: i, style: { paddingBottom: w.gap } },
            rich({ ...data, row, index: i + 1 }),
          ),
        )
      : null;
  },
};
