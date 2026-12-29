import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  rmSync,
  mkdirSync,
  renameSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  message,
  signatureFile,
  aggregate,
  checkDirectory,
  trustFor,
  verifySignature,
} from "../integrity.js";
import { mirrors, latest } from "../delivery.js";
import { selectBuild } from "../update.js";

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), "studio-verify-"));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  function pack(dir, number) {
    mkdirSync(join(dir, "public"), { recursive: true });
    mkdirSync(join(dir, "plugins/logic/math"), { recursive: true });
    writeFileSync(
      join(dir, "build.json"),
      JSON.stringify({ number, bundledPlugins: ["plugins/logic/math"] }),
    );
    writeFileSync(join(dir, "trust-root.json"), "{}");
    for (const p of [
      "node.exe",
      "server.js",
      "public/app.js",
      "public/app.css",
      "Hotkeys.exe",
      "update.js",
      "release-config.js",
      "delivery.js",
      "integrity.js",
      "plugins/logic/math/index.js",
    ])
      writeFileSync(join(dir, p), p);
    const rec = { number, digest: aggregate(dir), proof: {} };
    writeFileSync(join(dir, signatureFile), JSON.stringify(rec));
    return rec;
  }
  const rec = pack(root, 7);
  return { root, pack, rec, trust: trustFor(root) };
}

test("单一总哈希覆盖路径、长度和内容，改名、增加、删除与改写均改变摘要", (t) => {
  const { root, rec } = setup(t);
  assert.equal(aggregate(root), rec.digest);
  const file = join(root, "server.js");
  renameSync(file, file + "x");
  assert.notEqual(aggregate(root), rec.digest);
  renameSync(file + "x", file);
  writeFileSync(file + "x", "");
  assert.notEqual(aggregate(root), rec.digest);
  rmSync(file + "x");
  assert.equal(aggregate(root), rec.digest);
  writeFileSync(file, "Server.js");
  assert.notEqual(aggregate(root), rec.digest);
  rmSync(file);
  assert.notEqual(aggregate(root), rec.digest);
});

test("签名内容绑定版本和摘要，空白证明不能通过本地验签或启用暂存包", (t) => {
  const { root, pack, rec, trust } = setup(t);
  assert.notDeepEqual(message(rec), message({ ...rec, number: 8 }));
  assert.throws(() => message({ ...rec, digest: "abc" }));
  assert.throws(() => verifySignature(rec, trust));
  const stage = join(root, ".updates", "build-8");
  pack(stage, 8);
  writeFileSync(join(root, ".updates", "next.json"), '{"number":8}');
  assert.equal(selectBuild(root), root);
  writeFileSync(join(stage, "server.js"), "unexpected");
  assert.throws(() => checkDirectory(stage, trust, 8), /总哈希/);
});

test("用户安装目录不影响总哈希，严格验包与内置插件不允许附加文件", (t) => {
  const { root, rec } = setup(t);
  mkdirSync(join(root, "plugins/logic/demo"));
  writeFileSync(join(root, "plugins/logic/demo/index.js"), "custom");
  assert.equal(aggregate(root, true), rec.digest);
  assert.notEqual(aggregate(root), rec.digest);
  writeFileSync(join(root, "plugins/logic/math/extra.js"), "unexpected");
  assert.notEqual(aggregate(root, true), rec.digest);
});

test("镜像与直连都必须通过验签，拒绝凭据及非 HTTPS 地址", async (t) => {
  const { trust, rec } = setup(t),
    urls = [];
  await assert.rejects(
    latest(
      async (url) => {
        urls.push(url);
        return Response.json(rec);
      },
      mirrors(["https://mirror.example/prefix"]),
      trust,
    ),
  );
  assert.equal(urls.length, 2);
  assert.equal(
    urls[1],
    "https://github.com/z2bguoguo/LiveWeave/releases/latest/download/release.sig",
  );
  assert.equal(urls[0], "https://mirror.example/prefix/" + urls[1]);
  assert.throws(() => mirrors(["http://mirror.example"]));
  assert.throws(() => mirrors(["https://user:password@mirror.example"]));
});

import {
  archiveUrl,
  assertPublisher,
  signerIdentity,
  workflowRef,
  repositoryId,
  releaseApi,
} from "../release-config.js";
import { fetchZip } from "../delivery.js";
import { stageUpdate } from "../update.js";

test("LiveWeave 仅允许指定仓库的主分支推送发布，证书身份严格匹配", () => {
  const ref = "z2bguoguo/LiveWeave/.github/workflows/build.yml@refs/heads/main";
  const env = {
    GITHUB_REPOSITORY_ID: repositoryId,
    GITHUB_EVENT_NAME: "push",
    GITHUB_WORKFLOW_REF: ref,
  };
  assert.equal(workflowRef, ref);
  assert.doesNotThrow(() => assertPublisher(env));
  assert.throws(() => assertPublisher({ ...env, GITHUB_REPOSITORY_ID: "42" }));
  assert.throws(() =>
    assertPublisher({ ...env, GITHUB_EVENT_NAME: "pull_request" }),
  );
  const origin = "https://github.com/";
  assert.ok(signerIdentity.test(origin + ref));
  for (const other of [
    ref.replace("LiveWeave", "other"),
    ref.replace("build.yml", "buildXyml"),
    ref.replace("heads/main", "heads/dev"),
    ref + "-test",
  ]) {
    assert.throws(() =>
      assertPublisher({ ...env, GITHUB_WORKFLOW_REF: other }),
    );
    assert.equal(signerIdentity.test(origin + other), false);
  }
  assert.equal(signerIdentity.test("https://githubXcom/" + ref), false);
  assert.equal(
    JSON.parse(message({ number: 22, digest: "a".repeat(64) }))[0],
    "z2bguoguo/LiveWeave:win-x64:sigstore-v2",
  );
});
test("版本 API、镜像与直连均指向 LiveWeave 的固定下载地址", async () => {
  assert.equal(
    releaseApi,
    "https://api.github.com/repos/z2bguoguo/LiveWeave/releases/latest",
  );
  const url =
    "https://github.com/z2bguoguo/LiveWeave/releases/download/build-22/LiveWeave-Windows-x64.zip";
  assert.equal(archiveUrl(22), url);
  for (const n of [0, -1, "22", 2.5]) assert.throws(() => archiveUrl(n));
  for (const prefix of ["", "https://cache.example/"]) {
    const buf = await fetchZip(
      async (actual) => {
        assert.equal(actual, prefix + url);
        return new Response("abc");
      },
      prefix,
      22,
    );
    assert.equal(buf.toString(), "abc");
  }
});
test("同版、旧版、损坏包均不能覆盖原有启动指针", async (t) => {
  const { root, rec, trust } = setup(t);
  const dir = join(root, ".updates"),
    pointer = join(dir, "next.json");
  mkdirSync(dir);
  writeFileSync(pointer, '{"number":7}');
  const urls = [];
  const args = {
    dir,
    trust,
    current: 7,
    fetcher: async (url) => {
      urls.push(url);
      return new Response("invalid");
    },
    report: () => {},
    prefixes: [],
  };
  for (const number of [6, 7, 8]) {
    await assert.rejects(
      stageUpdate({
        ...args,
        found: { record: { ...rec, number }, prefix: "" },
      }),
    );
  }
  assert.equal(urls.length, 1);
  assert.equal(readFileSync(pointer, "utf8"), '{"number":7}');
  assert.deepEqual(readdirSync(dir), ["next.json"]);
});
