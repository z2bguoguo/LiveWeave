// Only the release job uses online Sigstore services.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  aggregate,
  message,
  signatureFile,
  trustFor,
  checkDirectory,
} from "./integrity.js";
import { sign } from "sigstore";
import { getTrustedRoot } from "@sigstore/tuf";
import { TrustedRoot } from "@sigstore/protobuf-specs";
const dir = "release";
if (
  process.env.GITHUB_WORKFLOW_REF !==
    "z2bguoguo/bilidglab/.github/workflows/build.yml@refs/heads/main" ||
  process.env.GITHUB_EVENT_NAME !== "push"
)
  throw Error("仅允许主分支发布任务签名");
const info = JSON.parse(
  readFileSync(join(dir, "build.json"), "utf8").replace(/^\uFEFF/, ""),
);
if (
  info.number !== Number(process.env.GITHUB_RUN_NUMBER) ||
  info.commit !== process.env.GITHUB_SHA
)
  throw Error("构建来源错误");
// Identify bundled plugin directories so user-installed siblings can coexist.
info.bundledPlugins = readdirSync(join(dir, "plugins")).flatMap((type) =>
  readdirSync(join(dir, "plugins", type), { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => "plugins/" + type + "/" + e.name),
);
writeFileSync(join(dir, "build.json"), JSON.stringify(info));
const root = TrustedRoot.toJSON(
  await getTrustedRoot({ timeout: 30000, retry: 3 }),
);
writeFileSync(join(dir, "trust-root.json"), JSON.stringify(root));
const record = { number: info.number, digest: aggregate(dir) };
record.proof = await sign(message(record), { timeout: 30000, retry: 3 });
writeFileSync(join(dir, signatureFile), JSON.stringify(record));
checkDirectory(dir, trustFor(dir), info.number);
console.log("Sigstore 已签署发行包总哈希", record.digest);
