import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { verifySignature, signatureFile } from "./integrity.js";
import { releases, archiveUrl, maxArchiveSize } from "./release-config.js";
export function mirrors(value) {
  if (!Array.isArray(value) || value.length > 5)
    throw Error("最多设置 5 个镜像站");
  return [
    ...new Set(
      value.map((raw) => {
        const u = new URL(raw);
        if (
          u.protocol !== "https:" ||
          u.username ||
          u.password ||
          u.search ||
          u.hash ||
          u.href.length > 300
        )
          throw Error("请填写 HTTPS 镜像前缀，不含凭据、参数或片段");
        return u.href.replace(/\/+$/, "") + "/";
      }),
    ),
  ];
}
async function download(fetcher, url, max, timeout) {
  const res = await fetcher(url, {
    signal: AbortSignal.timeout(timeout),
    headers: { "User-Agent": "LiveWeave" },
  });
  if (!res.ok || (res.url && !res.url.startsWith("https:")))
    throw Error("更新站点请求失败 " + res.status);
  if (+res.headers.get("content-length") > max) throw Error("更新文件过大");
  const chunks = [];
  let size = 0;
  for await (const part of res.body) {
    size += part.length;
    if (size > max) throw Error("超出下载限制");
    chunks.push(part);
  }
  return Buffer.concat(chunks);
}
export async function latest(fetcher, prefixes, trust, current = 0) {
  let last, cached;
  for (const prefix of [...prefixes, ""]) {
    try {
      const data = await download(
        fetcher,
        prefix + releases + "latest/download/" + signatureFile,
        65536,
        12000,
      );
      const record = verifySignature(JSON.parse(data), trust);
      // A signed but stale mirror must not suppress checks at the origin.
      if (record.number > current || !prefix) return { record, prefix };
      if (!cached || cached.record.number < record.number)
        cached = { record, prefix };
    } catch (e) {
      last = e;
    }
  }
  if (cached) return cached;
  throw last;
}
export async function fetchZip(fetcher, prefix, number) {
  return download(fetcher, prefix + archiveUrl(number), maxArchiveSize, 180000);
}
export async function unpack(file, dir) {
  const { default: yauzl } = await import("yauzl");
  const archive = await yauzl.openPromise(file, { strictFileNames: true });
  let size = 0;
  try {
    if (archive.entryCount > 50000) throw Error("文件数量超限");
    for await (const entry of archive.eachEntry()) {
      const name = entry.fileName.replace(/^\.\//, "");
      if (!name) continue;
      const mode = (entry.externalFileAttributes >>> 16) & 0xf000;
      if (mode && mode !== 0x8000 && mode !== 0x4000)
        throw Error("压缩包存在链接或特殊文件");
      const parts = name.replace(/\/$/, "").split("/");
      if (
        parts.some(
          (p) =>
            !p ||
            /[. ]$|[<>:"\\|?*\x00-\x1f]|^(?:con|aux|nul|prn|com\d|lpt\d)(?:\.|$)/i.test(
              p,
            ),
        )
      )
        throw Error("压缩包路径无效");
      if (name.endsWith("/")) continue;
      size += entry.uncompressedSize;
      if (size > 768 * 1024 * 1024) throw Error("解压体积超限");
      const path = join(dir, ...parts);
      await mkdir(dirname(path), { recursive: true });
      await pipeline(
        await archive.openReadStreamPromise(entry),
        createWriteStream(path, { flags: "wx" }),
      );
    }
  } finally {
    archive.close();
  }
}
