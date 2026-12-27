// The only content digest is a framed stream of all files, in UTF-8 byte order.
import { createHash, createPublicKey, verify } from "node:crypto";
import {
  readdirSync,
  readFileSync,
  lstatSync,
  openSync,
  readSync,
  closeSync,
} from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
export const signatureFile = "release.sig";
export const keyFile = "update-public.pem";
const read = (dir, name) => readFileSync(join(dir, name), "utf8");
const metadata = (dir) =>
  JSON.parse(read(dir, "build.json").replace(/^\uFEFF/, ""));
export function aggregate(dir, installed = false) {
  const hash = createHash("sha256").update("bilidglab:files:v1\0");
  const paths = [];
  const bundled = installed ? metadata(dir).bundledPlugins : null;
  function walk(base) {
    for (const item of readdirSync(join(dir, base), { withFileTypes: true })) {
      const path = base + item.name;
      if (path === signatureFile) continue;
      if (
        installed &&
        ["data", "logs", ".updates"].includes(path) &&
        item.isDirectory()
      )
        continue;
      if (item.isSymbolicLink()) throw Error("不允许链接文件 " + path);
      if (item.isDirectory()) {
        // Only new, separately installed plugin folders are outside the shipped code.
        if (
          bundled &&
          /^plugins\/[^/]+\/[^/]+$/.test(path) &&
          !bundled.includes(path)
        )
          continue;
        walk(path + "/");
      } else if (item.isFile()) paths.push(path);
      else throw Error("非普通文件 " + path);
    }
  }
  walk("");
  const buf = Buffer.allocUnsafe(256 * 1024);
  for (const path of paths.sort((a, b) =>
    Buffer.compare(Buffer.from(a), Buffer.from(b)),
  )) {
    const file = join(dir, path),
      size = lstatSync(file).size;
    const prefix = Buffer.alloc(12);
    prefix.writeUInt32BE(Buffer.byteLength(path));
    prefix.writeBigUInt64BE(BigInt(size), 4);
    hash.update(prefix).update(path);
    const fd = openSync(file, "r");
    try {
      let count = 0,
        n;
      while ((n = readSync(fd, buf, 0, buf.length, null)) > 0) {
        hash.update(buf.subarray(0, n));
        count += n;
      }
      if (count !== size) throw Error("校验期间文件发生变化");
    } finally {
      closeSync(fd);
    }
  }
  return hash.digest("hex");
}
export function message({ number, digest, key, pinned }) {
  if (
    !Number.isSafeInteger(number) ||
    number < 1 ||
    typeof pinned !== "boolean" ||
    typeof digest !== "string" ||
    !/^[a-f0-9]{64}$/.test(digest) ||
    typeof key !== "string" ||
    !/^MCowBQYDK2VwAyEA[A-Za-z0-9+/]{43}=$/.test(key)
  )
    throw Error("签名信息格式错误");
  return Buffer.from(
    JSON.stringify([
      "z2bguoguo/bilidglab:win-x64:v1",
      number,
      digest,
      key,
      pinned,
    ]),
  );
}
export const publicId = (key) =>
  key.export({ type: "spki", format: "der" }).toString("base64");
export function verifySignature(record, trust) {
  const payload = message(record);
  const key = createPublicKey({
    key: Buffer.from(record.key, "base64"),
    type: "spki",
    format: "der",
  });
  if (
    key.asymmetricKeyType !== "ed25519" ||
    !verify(null, payload, key, Buffer.from(record.signature, "base64"))
  )
    throw Error("更新签名无效");
  if (trust.key) {
    if (record.key !== trust.key || record.pinned !== trust.pinned)
      throw Error("签名公钥不匹配");
  } else {
    // Offline verification uses only the trust root from the installed version.
    const { bundleFromJSON } = require("@sigstore/bundle");
    const {
      toSignedEntity,
      toTrustMaterial,
      Verifier,
    } = require("@sigstore/verify");
    const { TrustedRoot } = require("@sigstore/protobuf-specs");
    const bundle = bundleFromJSON(record.proof);
    if (bundle.content.$case !== "messageSignature")
      throw Error("签名凭据类型不匹配");
    const verifier = new Verifier(
      toTrustMaterial(TrustedRoot.fromJSON(trust.root)),
    );
    verifier.verify(toSignedEntity(bundle, payload), {
      subjectAlternativeName:
        "^https://github[.]com/z2bguoguo/bilidglab/[.]github/workflows/build[.]yml@refs/heads/main$",
      extensions: { issuer: "https://token.actions.githubusercontent.com" },
    });
  }
  return record;
}
export function trustFor(dir) {
  const build = metadata(dir);
  return build.pinned
    ? { key: publicId(createPublicKey(read(dir, keyFile))), pinned: true }
    : { root: JSON.parse(read(dir, "trust-root.json")) };
}
export function checkDirectory(dir, trust, expected, installed = false) {
  const record = JSON.parse(read(dir, signatureFile));
  const info = metadata(dir);
  if (
    record.number !== expected ||
    info.number !== expected ||
    record.pinned !== info.pinned ||
    record.key !== publicId(createPublicKey(read(dir, keyFile)))
  )
    throw Error("发布版本或公钥不匹配");
  if (aggregate(dir, installed) !== record.digest)
    throw Error("程序文件总哈希不匹配，请重新下载完整便携包");
  verifySignature(record, trust);
  return record;
}
