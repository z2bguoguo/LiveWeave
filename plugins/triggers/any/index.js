export default {
  source: "live",
  wildcard: true,
  id: "any",
  label: "全部直播事件",
  group: "通用事件",
  ports: ["type", "cmd", "raw"],
  fields: [],
  order: 19,
  match: ({ e, d, kind, emergency }) => !!e.platform || kind === "bili",
};
