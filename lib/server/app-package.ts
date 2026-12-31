// ============================================================
// 安装包真实版本号读取：从 APK 的二进制 AndroidManifest.xml 解析
// versionCode / versionName，避免后台手填版本号与安装包不一致导致
// /api/app/version 的 hasUpdate 判定失效。
// ============================================================

import zlib from "node:zlib";

export interface AppPackageVersion {
  versionCode: number | null;
  versionName: string | null;
}

const EOCD_SIG = 0x06054b50;
const CENTRAL_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;
const RES_XML_TYPE = 0x0003;
const RES_STRING_POOL_TYPE = 0x0001;
const RES_XML_START_ELEMENT_TYPE = 0x0102;
const TYPE_STRING = 0x03;
const TYPE_INT_DEC = 0x10;
const TYPE_INT_HEX = 0x11;

/** 从 ZIP 中读取指定条目并解压（支持 stored / deflate） */
export function readZipEntry(buf: Buffer, wanted: string): Buffer | null {
  if (buf.length < 22) return null;
  const minEocd = Math.max(0, buf.length - 22 - 65535);
  let eocd = -1;
  for (let i = buf.length - 22; i >= minEocd; i--) {
    if (buf.readUInt32LE(i) === EOCD_SIG) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;

  const total = buf.readUInt16LE(eocd + 10);
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  if (cdOffset >= buf.length || cdSize > buf.length) return null;

  let pos = cdOffset;
  const end = Math.min(buf.length, cdOffset + cdSize);
  for (let i = 0; i < total && pos + 46 <= end; i++) {
    if (buf.readUInt32LE(pos) !== CENTRAL_SIG) break;
    const method = buf.readUInt16LE(pos + 10);
    const compSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localOffset = buf.readUInt32LE(pos + 42);
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");
    if (name === wanted) {
      if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== LOCAL_SIG) {
        return null;
      }
      const localNameLen = buf.readUInt16LE(localOffset + 26);
      const localExtraLen = buf.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      const dataEnd = dataStart + compSize;
      if (dataEnd > buf.length) return null;
      const raw = buf.subarray(dataStart, dataEnd);
      if (method === 0) return raw;
      if (method === 8) {
        try {
          return zlib.inflateRawSync(raw);
        } catch {
          return null;
        }
      }
      return null;
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

/** 解析 AXML 字符串池（UTF-8 / UTF-16） */
function parseStringPool(chunk: Buffer, headerSize: number): string[] {
  if (chunk.length < 28) return [];
  const count = chunk.readUInt32LE(8);
  const flags = chunk.readUInt32LE(16);
  const stringsStart = chunk.readUInt32LE(20);
  if (count > 20000 || stringsStart >= chunk.length) return [];
  const utf8 = Boolean(flags & 0x100);
  const offsets: number[] = [];
  for (let i = 0; i < count; i++) {
    const off = 28 + i * 4;
    if (off + 4 > chunk.length) return [];
    offsets.push(chunk.readUInt32LE(off));
  }
  const out: string[] = [];
  for (const rel of offsets) {
    let p = stringsStart + rel;
    if (p >= chunk.length) {
      out.push("");
      continue;
    }
    if (utf8) {
      let len = chunk.readUInt16LE(p);
      p += 2;
      if (len & 0x8000) {
        len = ((len & 0x7fff) << 8) | chunk.readUInt8(p);
        p += 1;
      }
      let byteLen = chunk.readUInt8(p);
      p += 1;
      if (byteLen & 0x80) {
        byteLen = ((byteLen & 0x7f) << 8) | chunk.readUInt8(p);
        p += 1;
      }
      out.push(chunk.subarray(p, Math.min(chunk.length, p + byteLen)).toString("utf8"));
    } else {
      let len = chunk.readUInt16LE(p);
      p += 2;
      if (len & 0x8000) {
        len = ((len & 0x7fff) << 16) | chunk.readUInt16LE(p);
        p += 2;
      }
      const end = Math.min(chunk.length, p + len * 2);
      out.push(chunk.subarray(p, end).toString("utf16le"));
    }
  }
  return out;
}

/** 解析编译后的 AndroidManifest.xml，提取 manifest 根节点上的版本属性 */
export function readApkVersion(data: Buffer): AppPackageVersion {
  const xml = readZipEntry(data, "AndroidManifest.xml");
  if (!xml || xml.length < 16) return { versionCode: null, versionName: null };

  let strings: string[] = [];
  let foundCode: number | null = null;
  let foundName: string | null = null;

  const scan = (start: number, end: number) => {
    let pos = start;
    while (pos + 8 <= end) {
      const type = xml.readUInt16LE(pos);
      const headerSize = xml.readUInt16LE(pos + 2);
      const size = xml.readUInt32LE(pos + 4);
      if (size < 8 || headerSize < 8 || pos + size > end) break;

      if (type === RES_XML_TYPE) {
        scan(pos + headerSize, pos + size);
      } else if (type === RES_STRING_POOL_TYPE) {
        strings = parseStringPool(xml.subarray(pos, pos + size), headerSize);
      } else if (type === RES_XML_START_ELEMENT_TYPE && headerSize >= 16) {
        // ResXMLTree_node(8) + line/comment(8) + ResXMLTree_attrExt:
        // ns(4) name(4) attributeStart(2) attributeSize(2) attributeCount(2)
        const ext = pos + headerSize;
        const attrStart = xml.readUInt16LE(ext + 8);
        const attrSize = xml.readUInt16LE(ext + 10);
        const attrCount = xml.readUInt16LE(ext + 12);
        if (attrStart >= 20 && attrSize >= 20 && attrCount <= 256) {
          const attrsBase = ext + attrStart;
          for (let i = 0; i < attrCount; i++) {
            const a = attrsBase + i * attrSize;
            if (a + 20 > pos + size) break;
            const nameIdx = xml.readUInt32LE(a + 4);
            const dataType = xml.readUInt8(a + 15);
            const value = xml.readUInt32LE(a + 16);
            const key = strings[nameIdx];
            if (key === "versionCode" && (dataType === TYPE_INT_DEC || dataType === TYPE_INT_HEX)) {
              const code = value | 0;
              if (code > 0) foundCode = code;
            } else if (key === "versionName" && dataType === TYPE_STRING) {
              foundName = strings[value] || null;
            }
          }
          if (foundCode !== null || foundName !== null) return;
        }
      }
      pos += size;
    }
  };

  scan(0, xml.length);
  return { versionCode: foundCode, versionName: foundName };
}

/** 从上传的 APK 文件读取真实版本；非 APK / 解析失败返回空值 */
export async function readApkVersionFromFile(file: File): Promise<AppPackageVersion> {
  try {
    const buf = Buffer.from(await file.arrayBuffer());
    return readApkVersion(buf);
  } catch {
    return { versionCode: null, versionName: null };
  }
}
