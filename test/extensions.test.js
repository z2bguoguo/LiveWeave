import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once, EventEmitter } from "node:events";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { catalog, discover, failures, widgetFiles } from "../extensions.js";
import { modules, hasSocket, spec, eventPorts } from "../public/schema.js";
import { engine, empty } from "../engine.js";
import { variableLabel } from "../variables.js";

test("分类目录与插件清单，密码和运行函数不进入前端描述", () => {
  assert.deepEqual(failures, []);
  for (const category of Object.keys(modules))
    assert.ok(catalog.some((p) => p.category === category));
  for (const p of catalog) {
    assert.ok(p.tag.startsWith(p.category + "/"));
    assert.equal(p.run, undefined);
    assert.equal(p.create, undefined);
    if (p.category === "widgets")
      assert.ok(widgetFiles.has("/widget/" + p.id + ".js"));
  }
  assert.equal(modules.devices.ha.settings.token.type, "password");
  assert.equal(variableLabel("devices.ha.state"), "Home Assistant · 最近状态");
  assert.equal(hasSocket("device", { family: "ha" }, "entity"), false);
  assert.deepEqual(eventPorts("rgbStatus"), ["next", "online", "controllers"]);
});

test("从独立文件夹发现六类第三方模块，模拟不运行本地输出", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "plugin-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, "package.json"), '{"type":"module"}');
  const types = {
    triggers: 'ports:["sample"]',
    outputs:
      'defaults:{sample:"0"},fields:{sample:{socket:true,type:"number"}},ports:["next"],run({readInput,c}){c.v.result=readInput("sample")}',
    logic: 'defaults:{num:"21"},ports:["out"],run({get}){return get("num")*2}',
    widgets: 'render(){return "测试"}',
    devices: "actions:{点亮:[]},create(){return {}}",
    platforms: "create(){return {}}",
  };
  for (const [type, code] of Object.entries(types)) {
    const dir = join(root, "plugins", type, "example");
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, "index.js"),
      'export default {label:"样例",id:"example' + type + '",' + code + "}",
    );
  }
  const before = catalog.length;
  await discover(root);
  await discover(root);
  assert.equal(catalog.length, before + 6);
  const nodes = ["event", "examplelogic", "exampleoutputs"].map((type, id) => ({
    id,
    type,
    data: spec[type][2],
  }));
  const f = {
    nodes,
    edges: [
      { source: 0, sourceHandle: "next", target: 2, targetHandle: "in" },
      { source: 1, sourceHandle: "out", target: 2, targetHandle: "sample" },
    ],
  };
  const state = empty(),
    signal = new AbortController().signal;
  await engine(state, () => {}, undefined, true)(f, nodes[0], {}, signal);
  assert.equal(state.v.result, undefined);
  await engine(state, () => {})(f, nodes[0], {}, signal);
  assert.equal(state.v.result, 42);
  assert.equal(hasSocket("exampleoutputs", {}, "sample"), true);
  assert.equal(hasSocket("device", { family: "ha" }, "sample"), false);
});

test("Home Assistant 本地服务测试，读取状态、调色和清除会话", async (t) => {
  const calls = [];
  const server = createServer(async (req, res) => {
    let data = "";
    for await (const chunk of req) data += chunk;
    calls.push([req.url, req.headers.authorization, data && JSON.parse(data)]);
    res.end(JSON.stringify({ state: "on" }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const driver = modules.devices.ha.create({ emit() {}, log() {} });
  t.after(() => {
    driver.disconnect();
    server.close();
  });
  await driver.connect({
    url: "http://127.0.0.1:" + server.address().port,
    token: "test",
    watch: "light.desk",
  });
  assert.equal(driver.status().state, "on");
  await driver.execute({
    action: "设置灯色",
    entity: "light.desk",
    hex: "#33bbff",
  });
  assert.deepEqual(calls.at(-1), [
    "/api/services/light/turn_on",
    "Bearer test",
    { entity_id: "light.desk", rgb_color: [51, 187, 255] },
  ]);
  await assert.rejects(
    driver.execute({
      entity: "light.desk",
      action: "设置亮度",
      brightness: 150,
    }),
  );
  driver.disconnect();
  await assert.rejects(
    driver.execute({ entity: "light.desk", action: "打开" }),
  );
});

test("OpenRGB 枚举、整机调色、灯珠越界与断开事件", async () => {
  const calls = [],
    events = [];
  class Mock extends EventEmitter {
    connect() {}
    disconnect() {}
    getControllerCount() {
      return 1;
    }
    getControllerData() {
      return { name: "test", colors: [{}, {}] };
    }
    setCustomMode() {}
    updateLeds(i, v) {
      calls.push([i, v]);
    }
  }
  const driver = modules.devices.openrgb.create(
    { emit: (e) => events.push(e) },
    Mock,
  );
  await driver.connect({ host: "127.0.0.1", port: 6742 });
  driver.execute({ action: "设置灯色", controller: -1, hex: "#102030" });
  assert.deepEqual(
    calls[0][1],
    Array(2).fill({ red: 16, green: 32, blue: 48 }),
  );
  assert.throws(() =>
    driver.execute({
      action: "单灯颜色",
      controller: 0,
      led: 2,
      hex: "#123456",
    }),
  );
  driver.disconnect();
  assert.deepEqual(
    events.map((e) => e.online),
    [true, false],
  );
});

test("通知保留本次事件、音量校验和横移动画", async () => {
  const calls = [];
  const nodes = [
    { type: "event", id: "a", data: { event: "manual" } },
    {
      type: "notify",
      id: "b",
      data: { noticeId: "box", template: "收到{{e.value}}" },
    },
    {
      type: "sound",
      id: "c",
      data: { volume: "75", soundId: "file", destination: "overlay" },
    },
  ];
  const f = {
    nodes,
    edges: ["a", "b"].map((source, i) => ({
      source,
      sourceHandle: "next",
      target: nodes[i + 1].id,
      targetHandle: "in",
    })),
  };
  const run = engine(empty(), (k, v) => calls.push([k, v]));
  const fire = () =>
    run(
      f,
      nodes[0],
      { value: 9, raw: { secret: true } },
      new AbortController().signal,
    );
  await fire();
  assert.equal(calls[0][1].text, "收到9");
  assert.equal(calls[0][1].event.raw, undefined);
  assert.deepEqual(calls[1], [
    "sound",
    { id: "file", volume: 75, destination: "overlay" },
  ]);
  nodes[2].data.volume = "101";
  await assert.rejects(fire(), /音量/);
  const notice = modules.widgets.notice;
  const [frames, opts] = notice.animation(
    {
      ...notice.defaults,
      x: 30,
      y: 20,
      w: 200,
      motion: "从左到右",
      duration: 3,
    },
    { width: 1920, height: 1080 },
  );
  assert.equal(opts.duration, 3000);
  assert.deepEqual(
    frames.map((f) => f.translate),
    ["-230px 0px", "1890px 0px"],
  );
});
