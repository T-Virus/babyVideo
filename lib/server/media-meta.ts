// ============================================================
// 视频元数据解析（纯 JS，无外部依赖）
// - MP4 / MOV / M4V（ISO BMFF）：moov/mvhd，缺失时回退各 trak/mdia/mdhd
// - WebM / Matroska（EBML）：Segment/Info 的 TimecodeScale + Duration
// - 其余容器返回 null，由调用方保留手动填写的时长
// ============================================================

interface BoxHeader {
  type: string;
  size: number;
  header: number;
}

function readBoxHeader(buf: Buffer, offset: number, end: number): BoxHeader | null {
  if (offset + 8 > end) return null;
  let size = buf.readUInt32BE(offset);
  const type = buf.toString("latin1", offset + 4, offset + 8);
  let header = 8;
  if (size === 1) {
    if (offset + 16 > end) return null;
    const big = buf.readBigUInt64BE(offset + 8);
    if (big > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    size = Number(big);
    header = 16;
  } else if (size === 0) {
    size = end - offset;
  }
  if (size < header || offset + size > end) return null;
  return { type, size, header };
}

function eachBox(
  buf: Buffer,
  start: number,
  end: number,
  cb: (box: BoxHeader, payload: number, boxEnd: number) => void
): void {
  let o = start;
  while (o + 8 <= end) {
    const box = readBoxHeader(buf, o, end);
    if (!box) break;
    cb(box, o + box.header, o + box.size);
    o += box.size;
  }
}

// mvhd 与 mdhd 的时间字段布局一致：version/flags(4) + 时间戳 + timescale + duration
function parseTimeBox(buf: Buffer, payload: number, boxEnd: number): number | null {
  if (payload >= boxEnd) return null;
  const version = buf[payload];
  let timescale = 0;
  let duration = 0;
  if (version === 1) {
    if (payload + 32 > boxEnd) return null;
    timescale = buf.readUInt32BE(payload + 20);
    const hi = buf.readUInt32BE(payload + 24);
    const lo = buf.readUInt32BE(payload + 28);
    duration = hi * 4294967296 + lo;
  } else {
    if (payload + 20 > boxEnd) return null;
    timescale = buf.readUInt32BE(payload + 12);
    duration = buf.readUInt32BE(payload + 16);
  }
  if (timescale <= 0 || duration <= 0) return null;
  const sec = duration / timescale;
  return Number.isFinite(sec) && sec > 0 ? sec : null;
}

function parseMp4Duration(buf: Buffer): number | null {
  let movieSec: number | null = null;
  const trackSecs: number[] = [];

  eachBox(buf, 0, buf.length, (box, payload, boxEnd) => {
    if (box.type !== "moov") return;
    eachBox(buf, payload, boxEnd, (inner, p, e) => {
      if (inner.type === "mvhd") {
        const sec = parseTimeBox(buf, p, e);
        if (sec && movieSec === null) movieSec = sec;
      } else if (inner.type === "trak") {
        eachBox(buf, p, e, (leaf, lp, le) => {
          if (leaf.type !== "mdia") return;
          eachBox(buf, lp, le, (media, mp, me) => {
            if (media.type !== "mdhd") return;
            const sec = parseTimeBox(buf, mp, me);
            if (sec) trackSecs.push(sec);
          });
        });
      }
    });
  });

  if (movieSec !== null) return movieSec;
  if (trackSecs.length > 0) return Math.max(...trackSecs);
  return null;
}

interface Vint {
  value: number;
  length: number;
}

// EBML 变长整数：keepMarker=true 保留 ID 的标记位；否则去掉长度标记并识别未知长度(-1)
function readVint(buf: Buffer, offset: number, end: number, keepMarker: boolean): Vint | null {
  if (offset >= end) return null;
  const first = buf[offset];
  if (first === 0) return null;
  let length = 1;
  let mask = 0x80;
  while (length <= 8 && (first & mask) === 0) {
    mask >>= 1;
    length += 1;
  }
  if (length > 8 || offset + length > end) return null;
  let value = keepMarker ? first : first & (mask - 1);
  for (let i = 1; i < length; i += 1) {
    value = value * 256 + buf[offset + i];
  }
  if (!keepMarker) {
    const allOnes = Math.pow(2, 7 * length) - 1;
    if (value === allOnes) return { value: -1, length };
  }
  return { value, length };
}

function readUnsigned(buf: Buffer, start: number, end: number): number {
  let v = 0;
  for (let i = start; i < end && i < start + 6; i += 1) v = v * 256 + buf[i];
  return v;
}

function parseWebmDuration(buf: Buffer): number | null {
  // 顶层跳过 EBML Header，定位 Segment 数据范围
  let segStart = -1;
  let segEnd = buf.length;
  let o = 0;
  while (o < buf.length) {
    const id = readVint(buf, o, buf.length, true);
    if (!id) break;
    const size = readVint(buf, o + id.length, buf.length, false);
    if (!size) break;
    const dataStart = o + id.length + size.length;
    const dataEnd = size.value < 0 ? buf.length : Math.min(buf.length, dataStart + size.value);
    if (id.value === 0x18538067) {
      segStart = dataStart;
      segEnd = dataEnd;
      break;
    }
    if (dataEnd <= o) break;
    o = dataEnd;
  }
  if (segStart < 0) return null;

  let timecodeScale = 1_000_000; // 默认 1ms（纳秒单位）
  let rawDuration: number | null = null;
  let pos = segStart;
  while (pos < segEnd) {
    const id = readVint(buf, pos, segEnd, true);
    if (!id) break;
    const size = readVint(buf, pos + id.length, segEnd, false);
    if (!size) break;
    const dataStart = pos + id.length + size.length;
    const dataEnd = size.value < 0 ? segEnd : Math.min(segEnd, dataStart + size.value);
    if (id.value === 0x1549a966) {
      // Segment > Info
      let p = dataStart;
      while (p < dataEnd) {
        const cid = readVint(buf, p, dataEnd, true);
        if (!cid) break;
        const csz = readVint(buf, p + cid.length, dataEnd, false);
        if (!csz) break;
        const cStart = p + cid.length + csz.length;
        const cEnd = csz.value < 0 ? dataEnd : Math.min(dataEnd, cStart + csz.value);
        if (cid.value === 0x2ad7b1) {
          const v = readUnsigned(buf, cStart, cEnd);
          if (v > 0) timecodeScale = v;
        } else if (cid.value === 0x4489) {
          const len = cEnd - cStart;
          if (len === 4) rawDuration = buf.readFloatBE(cStart);
          else if (len === 8) rawDuration = buf.readDoubleBE(cStart);
        }
        if (cEnd <= p) break;
        p = cEnd;
      }
    }
    if (dataEnd <= pos) break;
    pos = dataEnd;
  }

  if (rawDuration === null || !Number.isFinite(rawDuration) || rawDuration <= 0) return null;
  const sec = (rawDuration * timecodeScale) / 1e9;
  return Number.isFinite(sec) && sec > 0 ? sec : null;
}

export function probeVideoDuration(buf: Buffer): number | null {
  try {
    if (buf.length >= 12 && buf.toString("latin1", 4, 8) === "ftyp") {
      return parseMp4Duration(buf);
    }
    if (buf.length >= 4 && buf.readUInt32BE(0) === 0x1a45dfa3) {
      return parseWebmDuration(buf);
    }
    return null;
  } catch {
    return null;
  }
}
