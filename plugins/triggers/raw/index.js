export default {
  source: "live",
  wildcard: true,
  id: "raw",
  label: "原始命令",
  group: "通用事件",
  ports: ["cmd", "raw"],
  fields: ["cmd"],
  order: 18,
  match: ({ e, d, kind, emergency }) =>
    (!!e.platform || kind === "bili") && (!d.cmd || d.cmd === e.cmd),
};
