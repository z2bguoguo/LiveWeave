import { createWriteStream } from "node:fs";
import { mkdir, copyFile, open } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { crc32 } from "node:zlib";
import { constants } from "node:fs";
import { verifySignature, signatureFile, releaseFiles } from "./integrity.js";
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
      const parts = safePath(entry, name);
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

function safePath(entry, name) {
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
  return parts;
}

// CRC is a reuse hint only. stageUpdate checks the signed whole-tree digest
// before the staged directory can become a launch target.
async function matches(path, entry, scratch) {
  const file = await open(path, "r");
  try {
    if ((await file.stat()).size !== entry.uncompressedSize) return false;
    let sum = 0,
      n = 0;
    while (n < entry.uncompressedSize) {
      const { bytesRead } = await file.read(
        scratch,
        0,
        Math.min(scratch.length, entry.uncompressedSize - n),
        null,
      );
      if (!bytesRead) return false;
      sum = crc32(scratch.subarray(0, bytesRead), sum);
      n += bytesRead;
    }
    return sum === entry.crc32;
  } finally {
    await file.close();
  }
}

// The release workflow uses a single-volume, comment-free Info-ZIP archive.
// Its central directory doubles as the differential index across any two builds.
export async function downloadDelta(
  fetcher,
  prefix,
  number,
  installed,
  dir,
  report = () => {},
) {
  const { default: yauzl } = await import("yauzl");
  let url = prefix + archiveUrl(number);
  let total = 0,
    bytes = 0,
    reused = 0;
  async function range(start, end, dest) {
    const res = await fetcher(url, {
      headers: {
        Range: "bytes=" + start + "-" + (end - 1),
        "Accept-Encoding": "identity",
        "User-Agent": "LiveWeave",
      },
      signal: AbortSignal.timeout(90000),
    });
    const h = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(
      res.headers.get("content-range"),
    );
    if (
      res.status !== 206 ||
      !res.body ||
      (res.url && !res.url.startsWith("https:")) ||
      !h ||
      +h[1] !== start ||
      +h[2] !== end - 1 ||
      +h[3] < end ||
      +h[3] > maxArchiveSize ||
      (total && total !== +h[3])
    ) {
      await res.body?.cancel();
      throw Error("更新源不支持有效的分段下载，请更换镜像或从发布页手动下载");
    }
    total = +h[3];
    if (res.url) url = res.url;
    let pos = start;
    for await (const part of res.body) {
      if (pos + part.length > end) throw Error("更新分段超长");
      dest.set(part, pos);
      pos += part.length;
      bytes += part.length;
    }
    if (pos !== end) throw Error("更新分段不完整");
  }
  await range(0, 1, Buffer.alloc(1));
  if (total < 22) throw Error("更新文件过小");
  const data = Buffer.alloc(total);
  const tail = total - 22;
  await range(tail, total, data);
  const index = data.readUInt32LE(tail + 16);
  if (
    data.readUInt32LE(tail) !== 0x06054b50 ||
    data.readUInt16LE(tail + 20) !== 0 ||
    index < 1 ||
    index >= tail ||
    tail - index > 16 * 1024 * 1024 ||
    index + data.readUInt32LE(tail + 12) !== tail
  )
    throw Error("差异索引无效");
  await range(index, tail, data);
  const zip = await yauzl.fromBufferPromise(data, { strictFileNames: true });
  try {
    if (zip.entryCount > 50000) throw Error("文件数量超限");
    const items = [];
    let size = 0;
    for await (const entry of zip.eachEntry()) {
      const name = entry.fileName.replace(/^\.\//, "");
      const start = entry.relativeOffsetOfLocalHeader;
      if (
        !Number.isSafeInteger(start) ||
        start < 0 ||
        start >= index ||
        entry.isEncrypted() ||
        !Number.isSafeInteger(entry.uncompressedSize) ||
        (size += entry.uncompressedSize) > 768 * 1024 * 1024
      )
        throw Error("差异文件无效或过大");
      if (!name || name.endsWith("/")) continue;
      const path = join(dir, ...safePath(entry, name));
      items.push({ entry, name, start, path });
    }
    items.sort((a, b) => a.start - b.start);
    report("正在比对本机文件与新版目录…");
    const available = new Set(releaseFiles(installed, true));
    const scratch = Buffer.alloc(256 * 1024),
      ranges = [],
      changed = [];
    for (const [i, item] of items.entries()) {
      const { entry, name, start, path } = item,
        end = items[i + 1]?.start ?? index;
      if (start + 30 + entry.compressedSize > end)
        throw Error("更新文件位置无效");
      await mkdir(dirname(path), { recursive: true });
      const src = join(installed, name);
      if (available.has(name) && (await matches(src, entry, scratch))) {
        await copyFile(src, path, constants.COPYFILE_EXCL);
        reused++;
        continue;
      }
      changed.push(item);
      const last = ranges.at(-1);
      if (last && last.end === start) last.end = end;
      else ranges.push({ start, end });
    }
    const planned = bytes + ranges.reduce((n, r) => n + r.end - r.start, 0);
    report(
      "复用 " +
        reused +
        " 个文件，差异下载 " +
        (planned / 1048576).toFixed(2) +
        " MB，完整包 " +
        (total / 1048576).toFixed(2) +
        " MB",
    );
    if (ranges.length > 2048) throw Error("更新分段过多，请手动下载");
    for (let i = 0; i < ranges.length; i += 4) {
      const batch = await Promise.allSettled(
        ranges.slice(i, i + 4).map((r) => range(r.start, r.end, data)),
      );
      const failure = batch.find((x) => x.status === "rejected");
      if (failure) throw failure.reason;
    }
    for (const { entry, path } of changed) {
      await pipeline(
        await zip.openReadStreamPromise(entry),
        createWriteStream(path, { flags: "wx" }),
      );
    }
    report("已复用 " + reused + " 个文件，正在离线验证整包签名…");
    return { bytes, total, reused, changed: changed.length };
  } finally {
    zip.close();
  }
}
