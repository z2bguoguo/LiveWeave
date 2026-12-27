// CI-only. No private key is written to disk or to the build output.
import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign,
} from "node:crypto";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  aggregate,
  publicId,
  message,
  keyFile,
  signatureFile,
  trustFor,
  checkDirectory,
} from "./integrity.js";
import { sign as attest } from "sigstore";
import { getTrustedRoot } from "@sigstore/tuf";
import { TrustedRoot } from "@sigstore/protobuf-specs";
const dir = "release";
if (
  process.env.GITHUB_WORKFLOW_REF !==
    "z2bguoguo/bilidglab/.github/workflows/build.yml@refs/heads/main" ||
  process.env.GITHUB_EVENT_NAME !== "push"
)
  throw Error("仅允许主分支发布任务签名");
const secret = process.env.UPDATE_SIGNING_KEY?.trim();
delete process.env.UPDATE_SIGNING_KEY;
const privateKey = secret
  ? createPrivateKey(secret)
  : generateKeyPairSync("ed25519").privateKey;
if (privateKey.asymmetricKeyType !== "ed25519")
  throw Error("UPDATE_SIGNING_KEY 必须是 Ed25519 PKCS#8 PEM");
const publicKey = createPublicKey(privateKey);
const info = JSON.parse(
  readFileSync(join(dir, "build.json"), "utf8").replace(/^\uFEFF/, ""),
);
if (
  info.number !== Number(process.env.GITHUB_RUN_NUMBER) ||
  info.commit !== process.env.GITHUB_SHA
)
  throw Error("构建来源错误");
info.pinned = !!secret;
// Identify bundled plugin directories so user-installed siblings can coexist.
info.bundledPlugins = readdirSync(join(dir, "plugins")).flatMap((type) =>
  readdirSync(join(dir, "plugins", type), { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => "plugins/" + type + "/" + e.name),
);
writeFileSync(join(dir, "build.json"), JSON.stringify(info));
writeFileSync(
  join(dir, keyFile),
  publicKey.export({ type: "spki", format: "pem" }),
);
const root = TrustedRoot.toJSON(
  await getTrustedRoot({ timeout: 30000, retry: 3 }),
);
writeFileSync(join(dir, "trust-root.json"), JSON.stringify(root));
const record = {
  number: info.number,
  pinned: info.pinned,
  key: publicId(publicKey),
  digest: aggregate(dir),
};
const payload = message(record);
record.signature = sign(null, payload, privateKey).toString("base64");
// Existing ephemeral-key installations can authenticate a transition to a fixed key.
record.proof = await attest(payload, { timeout: 30000, retry: 3 });
writeFileSync(join(dir, signatureFile), JSON.stringify(record));
checkDirectory(dir, { root }, info.number);
checkDirectory(dir, trustFor(dir), info.number, true);
console.log(
  "已验证发行包总哈希",
  record.digest,
  info.pinned ? "仓库固定密钥" : "Actions 身份认证的临时密钥",
);
