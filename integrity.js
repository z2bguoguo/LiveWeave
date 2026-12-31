// The only content digest is a framed stream of all files, in UTF-8 byte order.
import { createHash } from "node:crypto";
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
import {
  repository,
  repositoryId,
  signatureFile,
  signerIdentity,
} from "./release-config.js";
export { signatureFile };
const read = (dir, name) => readFileSync(join(dir, name), "utf8");
const metadata = (dir) =>
  JSON.parse(read(dir, "build.json").replace(/^\uFEFF/, ""));
export function releaseFiles(dir, installed = false) {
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
  return paths;
}
export function aggregate(dir, installed = false) {
  const hash = createHash("sha256").update("LiveWeave:files:v2\0");
  const paths = releaseFiles(dir, installed);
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
export function message({ number, digest }) {
  if (
    !Number.isSafeInteger(number) ||
    number < 1 ||
    typeof digest !== "string" ||
    !/^[a-f0-9]{64}$/.test(digest)
  )
    throw Error("签名信息格式错误");
  return Buffer.from(
    JSON.stringify([repository + ":win-x64:sigstore-v2", number, digest]),
  );
}
// Verification is synchronous and uses only local material. Never initialize
// a TUF client, identity provider or transparency-log client on this path.
export function verifySignature(record, trust) {
  const payload = message(record);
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
  const entity = toSignedEntity(bundle, payload);
  if (entity.key.$case !== "certificate") throw Error("缺少 Sigstore 签名证书");
  const verifier = new Verifier(toTrustMaterial(TrustedRoot.fromJSON(trust)), {
    ctlogThreshold: 1,
    tlogThreshold: 1,
    timestampThreshold: 1,
  });
  verifier.verify(entity, {
    subjectAlternativeName: signerIdentity,
    // Fulcio Source Repository Identifier pins the numeric GitHub repository.
    oids: [
      {
        oid: { id: [1, 3, 6, 1, 4, 1, 57264, 1, 15] },
        value: Buffer.from(repositoryId),
      },
    ],
    extensions: { issuer: "https://token.actions.githubusercontent.com" },
  });
  return record;
}
export function trustFor(dir) {
  return JSON.parse(read(dir, "trust-root.json"));
}
export function checkDirectory(dir, trust, expected, installed = false) {
  const record = JSON.parse(read(dir, signatureFile));
  if (record.number !== expected || metadata(dir).number !== expected)
    throw Error("发布版本不匹配");
  if (aggregate(dir, installed) !== record.digest)
    throw Error("程序文件总哈希不匹配，请重新下载完整便携包");
  return verifySignature(record, trust);
}
