export default {
  simulate: true,
  id: "push",
  label: "列表入队",
  defaults: {
    name: "queue",
    template: "{{e.user}}  ·  {{e.text}}",
    limit: "10",
  },
  ports: ["next"],
  hint: "把内容和当前用户信息加入列表尾部，超出最大行数时移除最早记录。",
  order: 15,
  run({ get, c, e, name, read, check }) {
    const list = read(c.lists, name) || [];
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
    });
    c.lists[name] = list.slice(
      -Math.max(1, Math.min(500, check(Math.floor(get("limit"))))),
    );
  },
};
