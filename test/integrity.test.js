import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  writeFileSync,
  rmSync,
  mkdirSync,
  renameSync,
} from "node:fs";
import { generateKeyPairSync, sign } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  message,
  keyFile,
  signatureFile,
  publicId,
  aggregate,
  checkDirectory,
  trustFor,
  verifySignature,
} from "../integrity.js";
import { mirrors, latest } from "../delivery.js";
import { selectBuild } from "../update.js";
function setup(t) {
  const root = mkdtempSync(join(tmpdir(), "signed-"));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  function pack(dir, number) {
    mkdirSync(join(dir, "public"), { recursive: true });
    mkdirSync(join(dir, "plugins/logic/math"), { recursive: true });
    writeFileSync(
      join(dir, "build.json"),
      JSON.stringify({
        number,
        pinned: true,
        bundledPlugins: ["plugins/logic/math"],
      }),
    );
    writeFileSync(
      join(dir, keyFile),
      publicKey.export({ type: "spki", format: "pem" }),
    );
    for (const p of [
      "node.exe",
      "server.js",
      "public/app.js",
      "public/app.css",
      "Hotkeys.exe",
      "update.js",
      "plugins/logic/math/index.js",
    ])
      writeFileSync(join(dir, p), p);
    const rec = {
      number,
      key: publicId(publicKey),
      pinned: true,
      digest: aggregate(dir),
    };
    rec.signature = sign(null, message(rec), privateKey).toString("base64");
    writeFileSync(join(dir, signatureFile), JSON.stringify(rec));
    return rec;
  }
  const rec = pack(root, 7);
  return { root, pack, rec, trust: trustFor(root) };
}
test("单一总哈希覆盖路径、长度和内容，拒绝改名、增加、删除与改写", (t) => {
  const { root, rec, trust } = setup(t);
  const check = () => checkDirectory(root, trust, 7);
  assert.deepEqual(check(), rec);
  const file = join(root, "server.js");
  renameSync(file, file + "x");
  assert.throws(check);
  renameSync(file + "x", file);
  writeFileSync(file + "x", "");
  assert.throws(check);
  rmSync(file + "x");
  assert.deepEqual(check(), rec);
  writeFileSync(file, "Server.js");
  assert.throws(check);
  rmSync(file);
  assert.throws(check);
  assert.throws(() => verifySignature({ ...rec, number: 8 }, trust));
  assert.throws(() =>
    verifySignature(
      { ...rec, key: publicId(generateKeyPairSync("ed25519").publicKey) },
      trust,
    ),
  );
});
test("启动时校验暂存包，本地新增插件与用户数据不覆盖内置插件", (t) => {
  const { root, pack, trust } = setup(t),
    stage = join(root, ".updates", "build-8");
  pack(stage, 8);
  writeFileSync(join(root, ".updates", "next.json"), '{"number":8}');
  assert.equal(selectBuild(root), stage);
  writeFileSync(join(stage, "server.js"), "unexpected");
  assert.equal(selectBuild(root), root);
  mkdirSync(join(root, "plugins/logic/demo"));
  writeFileSync(join(root, "plugins/logic/demo/index.js"), "custom");
  checkDirectory(root, trust, 7, true);
  assert.throws(() => checkDirectory(root, trust, 7));
  writeFileSync(join(root, "plugins/logic/math/extra.js"), "unexpected");
  assert.throws(() => checkDirectory(root, trust, 7, true));
});
test("镜像不可信时回退直连，拒绝伪造签名与非 HTTPS 地址", async (t) => {
  const { trust, rec } = setup(t);
  const urls = [];
  const result = await latest(
    async (url) => {
      urls.push(url);
      return Response.json(
        url.startsWith("https://github.com/") ? rec : { ...rec, number: 99999 },
      );
    },
    mirrors(["https://mirror.example/prefix"]),
    trust,
  );
  assert.equal(result.record.number, 7);
  assert.equal(urls.length, 2);
  assert.equal(urls[0], "https://mirror.example/prefix/" + urls[1]);
  assert.throws(() => mirrors(["http://mirror.example"]));
  assert.throws(() => mirrors(["https://user:password@mirror.example"]));
});
