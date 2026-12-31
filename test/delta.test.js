import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  existsSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { crc32 } from "node:zlib";
import { downloadDelta } from "../delivery.js";

// Stored ZIP entries, built in memory so the test also runs on Windows.
function archive(files) {
  const parts = [],
    index = [];
  let pos = 0;
  for (const [key, body] of Object.entries(files)) {
    const name = Buffer.from(key),
      local = Buffer.alloc(30),
      central = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc32(body), 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(body.length, 22);
    local.writeUInt16LE(name.length, 26);
    central.writeUInt32LE(0x02014b50);
    local.copy(central, 6, 4, 30);
    central.writeUInt32LE(pos, 42);
    parts.push(local, name, body);
    index.push(central, name);
    pos += 30 + name.length + body.length;
  }
  const end = Buffer.alloc(22),
    dir = Buffer.concat(index);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(index.length / 2, 8);
  end.writeUInt16LE(index.length / 2, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(pos, 16);
  return Buffer.concat([...parts, dir, end]);
}
function source(zip) {
  return async (url, { headers }) => {
    assert.ok(url.endsWith("build-47/LiveWeave-Windows-x64.zip"));
    const [a, b] = headers.Range.slice(6).split("-").map(Number);
    return new Response(zip.subarray(a, b + 1), {
      status: 206,
      headers: { "Content-Range": "bytes " + a + "-" + b + "/" + zip.length },
    });
  };
}
test("跨版差异更新复用运行环境，替换同长度文件，新增和删除，原目录不变", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "liveweave-")),
    dir = root + "-next";
  t.after(() =>
    [root, dir].forEach((p) => rmSync(p, { recursive: true, force: true })),
  );
  const runtime = Buffer.alloc(1024 * 1024, 12);
  const zip = archive({
    "node.exe": runtime,
    "server.js": Buffer.from("new"),
    "public/new.txt": Buffer.from("added"),
  });
  writeFileSync(join(root, "build.json"), '{"number":24,"bundledPlugins":[]}');
  writeFileSync(join(root, "node.exe"), runtime);
  writeFileSync(join(root, "server.js"), "old");
  writeFileSync(join(root, "deleted"), "old");
  const stats = await downloadDelta(source(zip), "", 47, root, dir);
  assert.equal(stats.reused, 1);
  assert.equal(stats.changed, 2);
  assert.ok(stats.bytes < 1024);
  assert.deepEqual(readFileSync(join(dir, "node.exe")), runtime);
  assert.equal(readFileSync(join(dir, "server.js"), "utf8"), "new");
  assert.equal(readFileSync(join(dir, "public/new.txt"), "utf8"), "added");
  assert.equal(readFileSync(join(root, "server.js"), "utf8"), "old");
  assert.equal(existsSync(join(dir, "deleted")), false);
});
test("差异更新拒绝整包响应、错误范围、截断和越界路径", async () => {
  for (const fetcher of [
    async () => new Response("full"),
    async () =>
      new Response("x", {
        status: 206,
        headers: { "Content-Range": "bytes 1-1/500" },
      }),
    async () =>
      new Response(null, {
        status: 206,
        headers: { "Content-Range": "bytes 0-0/500" },
      }),
    source(archive({ "../escape": Buffer.from("bad") })),
  ])
    await assert.rejects(
      downloadDelta(fetcher, "", 47, "missing", "missing"),
      /分段|invalid relative path/,
    );
});
