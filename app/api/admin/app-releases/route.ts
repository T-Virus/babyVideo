import { requireAdmin } from "@/lib/server/auth";
import { guardRequest } from "@/lib/server/ai-guard";
import { fail, ok, readJson } from "@/lib/server/api";
import {
  createAppRelease,
  findAppReleaseByVersion,
  listAppReleases,
} from "@/lib/server/db";
import {
  MAX_APP_BYTES,
  deleteAppPackageFile,
  sanitizeFileName,
  saveAppPackage,
  validateAppFileName,
  validateAppSize,
} from "@/lib/server/app-releases";
import { readApkVersionFromFile } from "@/lib/server/app-package";
import { isAppPlatform, type AppPlatform } from "@/lib/app-release";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function boolField(v: unknown, fallback: boolean): boolean {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    if (["1", "true", "yes", "on"].includes(s)) return true;
    if (["0", "false", "no", "off"].includes(s)) return false;
  }
  return fallback;
}

function httpUrl(v: string, max = 2048): string | null {
  const s = v.trim().slice(0, max);
  if (!s) return "";
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:" ? s : null;
  } catch {
    return null;
  }
}

type ValidatedMeta = {
  platform: AppPlatform;
  versionName: string;
  versionCode: number;
  notes: string;
  forceUpdate: boolean;
  published: boolean;
  storeUrl: string;
};

function parseMeta(body: Record<string, unknown>): { meta: ValidatedMeta } | { error: string } {
  const platform = body.platform;
  if (!isAppPlatform(platform)) return { error: "platform 必须为 android 或 harmony" };

  const versionName = typeof body.versionName === "string" ? body.versionName.trim() : "";
  if (!versionName || versionName.length > 32 || !/^[0-9A-Za-z][0-9A-Za-z._+-]*$/.test(versionName)) {
    return { error: "版本名称（versionName）需为 1~32 位字母、数字或 . _ + -" };
  }

  const rawCode = typeof body.versionCode === "string" ? body.versionCode.trim() : body.versionCode;
  const versionCode = Number(rawCode);
  if (
    rawCode === "" ||
    rawCode === undefined ||
    rawCode === null ||
    !Number.isInteger(versionCode) ||
    versionCode <= 0 ||
    versionCode > 2_000_000_000
  ) {
    return { error: "版本号（versionCode）必须为 1~2000000000 的整数，且需大于旧版本" };
  }

  const notes =
    typeof body.notes === "string" ? body.notes.replace(/\r\n?/g, "\n").trim() : "";
  if (notes.length > 2000) return { error: "更新说明不能超过 2000 字" };

  const storeUrlRaw = typeof body.storeUrl === "string" ? body.storeUrl : "";
  const storeUrl = httpUrl(storeUrlRaw);
  if (storeUrl === null) return { error: "应用市场链接必须为 http(s) 地址" };

  return {
    meta: {
      platform,
      versionName,
      versionCode,
      notes,
      forceUpdate: boolField(body.forceUpdate, false),
      published: boolField(body.published, true),
      storeUrl,
    },
  };
}

export async function GET(req: Request) {
  const blockedReq = guardRequest(req);
  if (blockedReq) return blockedReq;
  const denied = requireAdmin(req);
  if (denied) return denied;
  const sp = new URL(req.url).searchParams;
  const platform = sp.get("platform");
  if (platform && !isAppPlatform(platform)) {
    return fail("platform 必须为 android 或 harmony");
  }
  const list = listAppReleases(platform && isAppPlatform(platform) ? platform : undefined);
  // filePath 为服务端内部存储路径，不下发给浏览器
  return ok(list.map(({ filePath: _filePath, ...rest }) => rest));
}

export async function POST(req: Request) {
  const blockedReq = guardRequest(req);
  if (blockedReq) return blockedReq;
  const denied = requireAdmin(req);
  if (denied) return denied;

  const contentType = req.headers.get("content-type") || "";
  const body: Record<string, unknown> = {};
  let file: File | null = null;

  if (contentType.includes("multipart/form-data")) {
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return fail("安装包解析失败：请使用 multipart/form-data 上传安装包");
    }
    form.forEach((v, k) => {
      if (typeof v === "string") body[k] = v;
    });
    const f = form.get("file");
    if (f instanceof File) file = f;
  } else {
    const json = await readJson(req);
    if (!json) return fail("请求体必须为合法 JSON 对象");
    Object.assign(body, json);
  }

  const parsed = parseMeta(body);
  if ("error" in parsed) return fail(parsed.error);
  const meta = parsed.meta;

  // 上传 APK 时以安装包内真实版本为准，避免后台手填 versionCode 与包不一致
  // 导致 /api/app/version 的 hasUpdate 判定失效（例如包为 24 却登记为 2）。
  if (meta.platform === "android" && file && validateAppFileName(meta.platform, file.name || "") === null) {
    const pkg = await readApkVersionFromFile(file);
    if (pkg.versionCode !== null) meta.versionCode = pkg.versionCode;
    if (pkg.versionName) meta.versionName = pkg.versionName;
  }

  if (findAppReleaseByVersion(meta.platform, meta.versionCode)) {
    return fail("该平台已存在相同版本号（versionCode）的发布记录，请修改版本号或删除旧记录", 409);
  }

  const source = typeof body.source === "string" ? body.source.trim() : "";
  const externalRaw =
    typeof body.url === "string"
      ? body.url
      : typeof body.externalUrl === "string"
      ? body.externalUrl
      : "";
  const useUrl = source === "url" || (!file && externalRaw.trim() !== "");

  if (useUrl) {
    const externalUrl = httpUrl(externalRaw);
    if (externalUrl === null) return fail("外链下载地址必须为 http(s) 地址");
    if (!externalUrl) return fail("请填写安装包外链地址，或选择上传安装包文件");
    let size = 0;
    if (body.size !== undefined && body.size !== "") {
      const n = Number(body.size);
      if (!Number.isFinite(n) || n < 0) return fail("文件大小不合法");
      size = Math.trunc(n);
    }
    let sha256 = typeof body.sha256 === "string" ? body.sha256.trim().toLowerCase() : "";
    if (sha256 && !/^[0-9a-f]{64}$/.test(sha256)) {
      return fail("SHA-256 需为 64 位十六进制字符串");
    }
    if (!sha256) sha256 = "";
    let fileName = "";
    try {
      const u = new URL(externalUrl);
      fileName = sanitizeFileName(decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() || ""));
    } catch {
      fileName = "";
    }
    if (!fileName) fileName = `babyvideo-${meta.platform}-${meta.versionName}.${meta.platform === "android" ? "apk" : "hap"}`;

    const created = createAppRelease({
      ...meta,
      storage: "url",
      fileName,
      filePath: "",
      externalUrl,
      size,
      sha256,
    });
    const { filePath: _filePath, ...rest } = created;
    return ok(rest, 201);
  }

  if (!file) return fail("请选择要上传的安装包文件（file）");
  const fileName = sanitizeFileName(file.name || "");
  const nameErr = validateAppFileName(meta.platform, fileName);
  if (nameErr) return fail(nameErr);
  const sizeErr = validateAppSize(file.size);
  if (sizeErr) return fail(sizeErr, file.size > MAX_APP_BYTES ? 413 : 400);

  let saved: Awaited<ReturnType<typeof saveAppPackage>>;
  try {
    saved = await saveAppPackage(meta.platform, file);
  } catch (e) {
    console.error("save app package failed", e);
    return fail("保存安装包失败", 500);
  }

  try {
    const created = createAppRelease({
      ...meta,
      storage: "local",
      fileName: saved.fileName,
      filePath: saved.filePath,
      externalUrl: "",
      size: saved.size,
      sha256: saved.sha256,
    });
    const { filePath: _filePath, ...rest } = created;
    return ok(rest, 201);
  } catch (e) {
    console.error("create app release failed", e);
    deleteAppPackageFile(saved.filePath);
    return fail("保存发布记录失败", 500);
  }
}
