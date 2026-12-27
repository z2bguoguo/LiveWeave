export default {
  simulate: true,
  id: "log",
  label: "输出日志",
  defaults: { template: "{{e.user}}  {{e.text}}" },
  ports: ["next"],
  hint: "将内容写入运行台和本地日志，请勿输出登录凭据。",
  order: 19,
  run({ get, output }) {
    output("log", String(get("template")));
  },
};
