export default {
  simulate: true,
  id: "push",
  label: "列表入队",
  defaults: {
    name: "queue",
    template: "{{e.user}}  ·  {{e.text}}",
    limit: "0",
    itemId: "",
  },
  fields: {
    limit: {
      label: "行数（0 不限）",
      socket: true,
      hint: "填写正整数保留最近若干行，0 表示无限制。",
    },
    itemId: {
      label: "列表项 ID",
      type: "template",
      socket: true,
      hint: "留空自动生成唯一编号，指定编号在同一列表中不可重复。",
    },
  },
  ports: ["next", "rowId"],
  portNames: { rowId: "列表项 ID" },
  hint: "把内容和当前用户信息加入列表尾部，最大行数为 0 时不限行数。",
  order: 15,
  run({ get, c, e, name, read, check, readInput, publish }) {
    const list = read(c.lists, name) || [];
    const limit = Number(get("limit"));
    if (!Number.isSafeInteger(limit) || limit < 0)
      throw Error("最大行数须为非负整数");
    const custom = String(readInput("itemId") ?? "").trim();
    if (
      custom &&
      (custom.length > 128 || list.some((r) => String(r.id) === custom))
    )
      throw Error("列表项 ID 重复或超过 128 字符");
    const id = custom || crypto.randomUUID();
    list.push({
      text: check(String(get("template"))),
      platform: e.platform,
      platformName: e.platformName,
      user: e.user,
      uid: e.uid,
      avatar: e.avatar,
      giftImage: e.giftImage,
      count: e.count,
      price: e.price,
      gift: e.gift,
      time: c.now,
      ...c.local,
      id,
    });
    if (limit && list.length > limit) list.splice(0, list.length - limit);
    c.lists[name] = list;
    publish({ rowId: id });
  },
};
