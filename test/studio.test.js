import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  emergencySources,
  eventGroups,
  events,
  eventPorts,
  hints,
  initial,
  inputFields,
  migrate,
  operatorNames,
  ops,
  outputFields,
  spec,
  validEdge,
} from "../public/schema.js";
import { empty, engine, validate } from "../engine.js";
import { normalize } from "../plugins/platforms/bilibili/index.js";
import { parts } from "../variables.js";
import { release, verify, selectBuild } from "../update.js";

test("每个事件唯一归类，提示、中文运算和端口与选项一致", () => {
  assert.deepEqual(
    Object.values(eventGroups).flat().sort(),
    Object.keys(events).sort(),
  );
  for (const type in spec) assert.ok(hints[type]);
  for (const op of ops) assert.ok(operatorNames[op]);
  assert.equal(parts("e.count >= 2", "expression")[2].label, "大于或等于");
  assert.deepEqual(eventPorts("key"), ["next", "key"]);
  assert.ok(eventPorts("gift").includes("giftImage"));
  assert.ok(!eventPorts("chat").includes("gift"));
  assert.deepEqual(inputFields("fn", { func: "random" }), ["func"]);
  for (const [action, fields] of Object.entries({
    波形: ["channel", "wave", "ms"],
    设置: ["channel", "value", "ms"],
    归零: ["channel"],
    清除: ["channel"],
    急停: [],
  })) {
    const d = { family: "dg", action };
    assert.deepEqual(inputFields("device", d), ["family", "action", ...fields]);
    assert.deepEqual(
      outputFields("device", d),
      action === "急停" ? [] : ["next"],
    );
  }
});
test("迁移旧版隐藏事件连线，保留原字段读取语义", () => {
  const c = structuredClone(initial),
    f = c.flows[0];
  f.edges[0].sourceHandle = "raw";
  assert.equal(validEdge(f.nodes, f.edges[0]), false);
  migrate(c);
  validate(c);
  assert.equal(f.nodes.at(-1).data.path, "e.raw");
  assert.equal(f.edges[0].sourceHandle, "out");
});
test("快捷键经分支急停，不能使用隐藏输入或后续输出", async () => {
  const c = structuredClone(initial),
    f = c.flows[0];
  f.nodes = [
    ["event", { event: "key", key: "Ctrl+Alt+F9" }],
    ["branch", { condition: "true" }],
    ["stop", { value: "invalid(", ms: "invalid(" }],
    ["dg", { action: "归零" }],
  ].map(([type, data], i) => ({
    type,
    data,
    id: String(i),
    position: { x: 0, y: 0 },
  }));
  f.edges = [
    { source: "0", sourceHandle: "next", target: "1", targetHandle: "in" },
    { source: "1", sourceHandle: "yes", target: "2", targetHandle: "in" },
    { source: "0", sourceHandle: "value", target: "2", targetHandle: "ms" },
  ];
  migrate(c);
  validate(c);
  assert.equal(f.nodes[3].type, "device");
  assert.ok(emergencySources(f).has("0"));
  assert.equal(f.edges.length, 2);
  const out = [];
  await engine(empty(), (k, v) => out.push([k, v]))(
    f,
    f.nodes[0],
    { type: "key" },
    {},
  );
  assert.deepEqual(out, [["device", { family: "dg", action: "急停" }]]);
});
test("头像和礼物图片随列表行保留", async () => {
  const avatar = "https://i0.hdslb.com/a.png",
    giftImage = "https://i0.hdslb.com/b.png";
  const e = normalize({
    cmd: "SEND_GIFT",
    data: { face: avatar, gift_icon: giftImage },
  });
  const state = empty(),
    f = initial.flows[0];
  await engine(state, () => {})(f, f.nodes[3], e, {});
  assert.equal(state.lists.queue[0].avatar, avatar);
  assert.equal(state.lists.queue[0].giftImage, giftImage);
  assert.equal(
    normalize({ cmd: "SEND_GIFT", data: { face: "file:///a" } }).avatar,
    "",
  );
});
test("更新包校验和启动时版本选择", (t) => {
  const buf = Buffer.from("abc"),
    name = "LiveWeave-Windows-x64.zip";
  const item = {
    name,
    size: 3,
    digest: "sha256:" + createHash("sha256").update(buf).digest("hex"),
    browser_download_url:
      "https://github.com/z2bguoguo/LiveWeave/releases/download/build-7/" +
      name,
  };
  const asset = release({ tag_name: "build-7", assets: [item] });
  verify(buf, asset);
  assert.throws(() => verify(Buffer.from("abd"), asset));
  assert.throws(() => release({ tag_name: "build-8", assets: [item] }));
  const root = mkdtempSync(join(tmpdir(), "studio-")),
    next = join(root, ".updates", "build-7");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(next, "public"), { recursive: true });
  writeFileSync(join(root, "build.json"), '{"number":6}');
  for (const file of [
    join(next, "build.json"),
    join(root, ".updates", "next.json"),
  ])
    writeFileSync(file, '{"number":7}');
  assert.equal(selectBuild(root), root);
  for (const file of [
    "node.exe",
    "server.js",
    "public/app.js",
    "public/app.css",
    "Hotkeys.exe",
    "update.js",
  ])
    writeFileSync(join(next, file), "");
  assert.equal(selectBuild(root), root, "不能启用未签名的暂存版本");
});
import { fieldHelp, optionHelp } from "../help.js";
import { peripherals, functionNames, manualButtons } from "../public/schema.js";
import { waves } from "../plugins/devices/dg/index.js";
test("每个节点字段、端口与下拉选项均具备专属说明", () => {
  for (const type in spec) {
    const d = spec[type][2];
    const variants =
      type === "event"
        ? Object.keys(events).map((event) => ({ event }))
        : type === "device"
          ? Object.keys(peripherals.dg.actions).map((action) => ({
              ...d,
              action,
            }))
          : [d];
    for (const data of variants) {
      for (const key of inputFields(type, data))
        assert.ok(fieldHelp(type, data, key), type + " " + key);
      for (const key of outputFields(type, data))
        assert.doesNotMatch(
          String(fieldHelp(type, data, key, true)),
          /undefined/,
          type + " " + key,
        );
    }
  }
  for (const [k, items] of Object.entries({
    group: eventGroups,
    event: events,
    func: functionNames,
    op: operatorNames,
    wave: waves,
    action: peripherals.dg.actions,
    family: peripherals,
    scope: { page: 1, global: 1 },
    channel: { A: 1, B: 1 },
    method: { 移除首行: 1, 移除尾行: 1, 清空: 1, 反转: 1 },
  }))
    for (const [v, label] of Object.entries(items))
      assert.ok(optionHelp(k, v, label), k + " " + v);
});
test("旧手动按钮迁移后重命名、蓝图换序保持独立绑定", () => {
  const c = structuredClone(initial);
  c.flows.push(structuredClone(c.flows[0]));
  for (const f of c.flows) f.nodes[0].data.event = "manual";
  migrate(c);
  validate(c);
  const [a, b] = manualButtons(c);
  assert.notEqual(a.id, b.id);
  a.node.data.buttonName = "下一位";
  c.flows.reverse();
  assert.equal(manualButtons(c).find((x) => x.id === a.id).name, "下一位");
});

test("旧 DG-LAB 节点与副本不执行，保留下游急停，新节点可传入 -1", async () => {
  const c = structuredClone(initial),
    f = c.flows[0];
  const data = {
    family: "dg",
    action: "强度与波形",
    wave: "BUBBLE",
    ms: "-1",
    channel: "A",
    value: "1",
  };
  f.nodes = ["dg", "device", "device"].map((type, i) => ({
    id: String(i),
    type,
    position: { x: i * 200, y: 0 },
    data: i === 2 ? { family: "dg", action: "急停" } : { ...data },
  }));
  f.edges = [0, 1].map((i) => ({
    id: "e" + i,
    source: String(i),
    sourceHandle: "next",
    target: String(i + 1),
    targetHandle: "in",
  }));
  migrate(c);
  validate(c);
  const out = [];
  const run = engine(empty(), (k, v) => out.push([k, v]));
  await run(f, f.nodes[0], {}, {});
  assert.deepEqual(
    out.map(([k, v]) => [k, v.action]),
    [
      ["log", undefined],
      ["log", undefined],
      ["device", "急停"],
    ],
  );
  out.length = 0;
  const fresh = { ...f.nodes[0], data: { ...spec.device[2], ...data } };
  await run({ nodes: [fresh], edges: [] }, fresh, {}, {});
  assert.deepEqual(out, [["device", { ...data, ms: -1, value: 1 }]]);
});
