import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  mkdirSync,
  rmSync,
  readdirSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync, execFile } from "node:child_process";
import { promisify } from "node:util";
import { writeFile } from "node:fs/promises";
const execute = promisify(execFile);
import { fileURLToPath } from "node:url";

const repo = "z2bguoguo/bilidglab",
  filename = "BiliDG-Windows-x64.zip";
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
  const a = r.assets.find((a) => a.name === filename);
  const url =
    "https://github.com/" +
    repo +
    "/releases/download/" +
    r.tag_name +
    "/" +
    filename;
  if (
    !Number.isSafeInteger(number) ||
    a?.browser_download_url !== url ||
    !/^sha256:[a-f0-9]{64}$/.test(a.digest) ||
    a.size <= 0 ||
    a.size > 256 * 1024 * 1024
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
  const enabled = !!(
    current &&
    process.env.APP_ROOT &&
    process.platform === "win32"
  );
  const state = {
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
        const res = await fetcher(
          "https://api.github.com/repos/" + repo + "/releases/latest",
          {
            signal: AbortSignal.timeout(12000),
            redirect: "error",
            headers: {
              Accept: "application/vnd.github+json",
              "User-Agent": "BiliDG-Studio",
            },
          },
        );
        if (!res.ok) throw Error("GitHub HTTP " + res.status);
        const asset = release(await res.json());
        state.latest = asset.number;
        if (asset.number <= current) {
          report("current", "已是最新版本");
          return;
        }
        if (!download || !enabled) {
          report("available", "可更新到第 " + asset.number + " 版");
          return;
        }
        mkdirSync(dir, { recursive: true });
        const staged = join(dir, "build-" + asset.number);
        if (!existsSync(staged)) {
          report("downloading", "正在下载并校验第 " + asset.number + " 版");
          const response = await fetcher(asset.url, {
            signal: AbortSignal.timeout(180000),
          });
          if (!response.ok) throw Error("下载失败 HTTP " + response.status);
          const buf = Buffer.from(await response.arrayBuffer());
          verify(buf, asset);
          const id = randomUUID(),
            zip = join(dir, id + ".zip"),
            temp = join(dir, id);
          try {
            await writeFile(zip, buf);
            mkdirSync(temp);
            const tar = join(process.env.SystemRoot, "System32", "tar.exe");
            await execute(tar, ["-xf", zip, "-C", temp], {
              windowsHide: true,
              timeout: 60000,
            });
            if (build(temp) !== asset.number || !complete(temp))
              throw Error("解压或文件检查失败");
            await execute(
              join(temp, "node.exe"),
              [
                "--input-type=module",
                "-e",
                'await Promise.all(["device","engine","bili","login","journal","update"].map(n=>import("./"+n+".js")))',
              ],
              { cwd: temp, windowsHide: true, timeout: 15000 },
            );

            renameSync(temp, staged);
          } finally {
            rmSync(zip, { force: true });
            rmSync(temp, { recursive: true, force: true });
          }
        }
        save(join(dir, "next.json"), { number: asset.number });
        report("ready", "已校验第 " + asset.number + " 版，下次启动生效");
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
    configure(auto) {
      if (!enabled || typeof auto !== "boolean")
        throw Error("仅 Windows 便携包支持自动更新");
      mkdirSync(dir, { recursive: true });
      save(settings, { auto });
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
function complete(dir) {
  return [
    "node.exe",
    "server.js",
    "public/app.js",
    "public/app.css",
    "Hotkeys.exe",
    "update.js",
  ].every((k) => existsSync(join(dir, k)));
}
export function selectBuild(root) {
  const folder = join(root, ".updates"),
    file = join(folder, "next.json");
  const next = read(file, {}).number;
  if (!Number.isSafeInteger(next) || next <= build(root)) return root;
  const dir = join(folder, "build-" + next);
  return build(dir) === next && complete(dir) ? dir : root;
}
if (
  process.argv[2] === "--launch" &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const root = process.cwd(),
    current = selectBuild(root);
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
