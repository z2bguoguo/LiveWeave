import { checkDirectory, trustFor, signatureFile } from "./integrity.js";
import { mirrors, latest, downloadDelta } from "./delivery.js";
import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  mkdirSync,
  rmSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

import { fileURLToPath } from "node:url";

import {
  archiveName,
  archiveUrl,
  maxArchiveSize,
  releaseApi,
} from "./release-config.js";
const read = (file, fallback) => {
  try {
    return JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  } catch {
    return fallback;
  }
};
function save(file, value) {
  const temp = file + "." + randomUUID();
  writeFileSync(temp, JSON.stringify(value));
  renameSync(temp, file);
}
export function build(dir) {
  const n = read(join(dir, "build.json"), {}).number;
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}
export function release(r) {
  if (!/^build-[1-9]\d*$/.test(r.tag_name) || r.draft || r.prerelease)
    throw Error("无有效正式版本");
  const number = Number(r.tag_name.slice(6));
  const a = r.assets.find((a) => a.name === archiveName);
  const url = archiveUrl(number);
  if (
    !Number.isSafeInteger(a?.size) ||
    a?.browser_download_url !== url ||
    !/^sha256:[a-f0-9]{64}$/.test(a.digest) ||
    a.size <= 0 ||
    a.size > maxArchiveSize
  )
    throw Error("更新包地址、大小或摘要无效");
  return { number, url, hash: a.digest.slice(7), size: a.size };
}
export function verify(buf, a) {
  if (
    buf.length !== a.size ||
    createHash("sha256").update(buf).digest("hex") !== a.hash
  )
    throw Error("更新包校验失败");
}
export function updater(
  journal,
  root = process.env.APP_ROOT || process.cwd(),
  fetcher = fetch,
) {
  const current = build(process.cwd()),
    dir = join(root, ".updates"),
    settings = join(dir, "settings.json");
  const installed = process.cwd();
  const signed = !!current && existsSync(join(installed, signatureFile));
  const enabled = !!(
    signed &&
    process.env.APP_ROOT &&
    process.platform === "win32"
  );
  let prefixes = [];
  try {
    prefixes = mirrors(read(settings, {}).mirrors || []);
  } catch {}
  const state = {
    mirrors: prefixes,
    signed,
    current,
    version: current
      ? "第 " + current + " 版"
      : "开发版 " + read("package.json", {}).version,
    enabled,
    auto: enabled && read(settings, {}).auto !== false,
    phase: "idle",
    latest: 0,
    message: "",
  };
  let task;
  function report(phase, message) {
    Object.assign(state, { phase, message });
    journal?.info("update." + phase, {
      current,
      latest: state.latest,
      message,
    });
  }
  async function check(download = false) {
    if (task) return task;
    task = (async () => {
      try {
        report("checking", "检查 GitHub 发布版本…");
        const trust = signed ? trustFor(installed) : null;
        const found = trust
          ? await latest(fetcher, state.mirrors, trust, current)
          : null;
        const asset =
          found?.record ||
          release(
            await (
              await fetcher(releaseApi, {
                signal: AbortSignal.timeout(12000),
                redirect: "error",
              })
            ).json(),
          );
        state.latest = asset.number;
        if (asset.number < current) throw Error("更新源版本落后于已安装版本");
        if (asset.number === current) {
          report("current", "已是最新版本");
          return;
        }
        if (!download || !enabled || !trust) {
          report("available", "可更新到第 " + asset.number + " 版");
          return;
        }
        const stats = await stageUpdate({
          installed,
          dir,
          found,
          trust,
          current,
          fetcher,
          prefixes: state.mirrors,
          report,
        });
        const summary = stats
          ? "差异下载 " +
            (stats.bytes / 1048576).toFixed(2) +
            " MB，复用 " +
            stats.reused +
            " 个文件。"
          : "复用已验证的暂存版本。";
        report(
          "ready",
          summary + "已校验第 " + asset.number + " 版，下次启动生效",
        );
      } catch (e) {
        report("error", "更新失败，已保留当前版本 · " + e.message);
      }
    })().finally(() => {
      task = null;
    });
    return task;
  }
  return {
    state,
    check,
    setMirrors(input) {
      if (task) throw Error("正在检查更新，请稍后再保存");
      const list = mirrors(input);
      mkdirSync(dir, { recursive: true });
      save(settings, { ...read(settings, {}), mirrors: list });
      state.mirrors = list;
      report(
        "idle",
        list.length
          ? "已保存镜像，依次尝试，失败后直连 GitHub"
          : "已恢复 GitHub 直连",
      );
    },
    configure(auto) {
      if (!enabled || typeof auto !== "boolean")
        throw Error("仅 Windows 便携包支持自动更新");
      mkdirSync(dir, { recursive: true });
      save(settings, { ...read(settings, {}), auto });
      state.auto = auto;
      if (auto) check(true);
    },
    start() {
      if (enabled) {
        if (state.auto) check(true);
        setInterval(() => {
          if (state.auto && state.phase !== "ready") check(true);
        }, 6 * 3600000).unref();
      }
    },
  };
}
// Write the pointer only after the complete extracted tree passes offline verification.
export async function stageUpdate({
  installed = process.cwd(),
  dir,
  found,
  trust,
  current,
  fetcher,
  prefixes,
  report,
}) {
  const asset = found.record;
  if (asset.number <= current) throw Error("拒绝安装同版或旧版");
  mkdirSync(dir, { recursive: true });
  const staged = join(dir, "build-" + asset.number);
  const validateStage = (path) => {
    if (!complete(path)) throw Error("便携包文件不完整");
    const record = checkDirectory(path, trust, asset.number);
    if (record.digest !== asset.digest) throw Error("更新包与签名信息不一致");
  };
  let valid = false,
    stats;
  if (existsSync(staged)) {
    try {
      validateStage(staged);
      valid = true;
    } catch {
      renameSync(staged, staged + ".invalid-" + randomUUID());
    }
  }
  if (!valid) {
    let error;
    for (const prefix of new Set([found.prefix, ...prefixes, ""])) {
      const id = randomUUID(),
        temp = join(dir, id);
      try {
        report(
          "downloading",
          "正在通过 " +
            (prefix ? new URL(prefix).hostname : "GitHub") +
            " 下载第 " +
            asset.number +
            " 版并验证签名",
        );
        mkdirSync(temp);
        stats = await downloadDelta(
          fetcher,
          prefix,
          asset.number,
          installed,
          temp,
          (message) => report("downloading", message),
        );
        validateStage(temp);
        renameSync(temp, staged);
        valid = true;
        break;
      } catch (e) {
        error = e;
      } finally {
        rmSync(temp, { recursive: true, force: true });
      }
    }
    if (!valid) throw error;
  }
  save(join(dir, "next.json"), { number: asset.number });
  return stats;
}
function complete(dir) {
  return [
    "node.exe",
    "server.js",
    "public/app.js",
    "public/app.css",
    "Hotkeys.exe",
    "update.js",
    "release-config.js",
    "integrity.js",
    "delivery.js",
    "trust-root.json",
    signatureFile,
  ].every((k) => existsSync(join(dir, k)));
}
export function selectBuild(root) {
  const folder = join(root, ".updates"),
    file = join(folder, "next.json");
  const next = read(file, {}).number;
  if (!Number.isSafeInteger(next) || next <= build(root)) return root;
  const dir = join(folder, "build-" + next);
  if (build(dir) !== next || !complete(dir)) return root;
  try {
    checkDirectory(dir, trustFor(root), next);
    return dir;
  } catch (e) {
    console.error("新版校验失败，保留原版", e.message);
    return root;
  }
}
if (
  process.argv[2] === "--verify" &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const dir = process.cwd();
  const record = checkDirectory(dir, trustFor(dir), build(dir), true);
  console.log(
    "Sigstore 离线验签通过，第 " +
      record.number +
      " 版，SHA-256 " +
      record.digest,
  );
}
if (
  process.argv[2] === "--launch" &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const root = process.cwd();
  checkDirectory(root, trustFor(root), build(root), true);
  const current = selectBuild(root);
  const env = {
    ...process.env,
    APP_ROOT: root,
    DATA_DIR: resolve(process.env.DATA_DIR || "data"),
    LOG_DIR: resolve(process.env.LOG_DIR || "logs"),
  };
  const result = spawnSync(join(current, "node.exe"), ["server.js", "--open"], {
    env,
    cwd: current,
    stdio: "inherit",
  });
  process.exitCode = result.status ?? 1;
}
