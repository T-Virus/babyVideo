import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = 3900 + (process.pid % 300);
const base = `http://127.0.0.1:${port}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "babyvideo-release-test-"));
const ADMIN_KEY = crypto.randomBytes(64).toString("base64url");

let server = null;

async function req(urlPath, { method = "GET", body, headers = {} } = {}) {
  const h = { "User-Agent": "babyvideo-api-test", ...headers };
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm && !h["Content-Type"]) h["Content-Type"] = "application/json";
  const res = await fetch(base + urlPath, {
    method,
    headers: h,
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    redirect: "manual",
  });
  const buf = Buffer.from(await res.arrayBuffer());
  let json = {};
  try {
    json = JSON.parse(buf.toString("utf8"));
  } catch {
    /* 非 JSON 响应（下载流 / 重定向） */
  }
  return { status: res.status, json, headers: res.headers, buf };
}

const adminHeaders = () => ({ "X-Admin-Key": ADMIN_KEY });

function releaseForm(fields, file, filename) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, String(v));
  if (file) fd.append("file", new Blob([file]), filename);
  return fd;
}

before(async () => {
  server = spawn(
    process.execPath,
    [path.join(root, "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(port)],
    {
      cwd: root,
      env: {
        ...process.env,
        BABY_DB_PATH: path.join(tmp, "baby.sqlite"),
        BABY_UPLOAD_DIR: path.join(tmp, "uploads"),
        BABY_ADMIN_KEY: ADMIN_KEY,
        BABY_ADMIN_SECRET: "release-test-secret",
      },
      stdio: "ignore",
    }
  );
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(base + "/api/bootstrap");
      if (r.ok) return;
    } catch {
      /* 服务尚未就绪 */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Next 服务启动超时");
});

after(async () => {
  if (server && !server.killed) {
    server.kill("SIGTERM");
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 1000);
      server.once("exit", () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }
  try {
    fs.rmSync(tmp, { recursive: true, force: true });
  } catch {
    /* Windows 上文件可能短暂占用 */
  }
});

test("未发布任何安装包时：更新检查返回无更新，下载返回 404", async () => {
  const v = await req("/api/app/version?platform=android&versionCode=1");
  assert.equal(v.status, 200);
  assert.equal(v.json.data.hasUpdate, false);
  assert.equal(v.json.data.latest, null);

  const dl = await req("/api/app/download/android");
  assert.equal(dl.status, 404);

  const summary = await req("/api/app/releases");
  assert.equal(summary.status, 200);
  assert.equal(summary.json.data.android, null);
  assert.equal(summary.json.data.harmony, null);

  assert.equal((await req("/api/app/version?platform=ios")).status, 400);
  assert.equal((await req("/api/app/version?platform=android&versionCode=abc")).status, 400);
});

test("后台发布接口需要授权", async () => {
  assert.equal((await req("/api/admin/app-releases")).status, 401);
  const fd = releaseForm(
    { platform: "android", versionName: "1.0.0", versionCode: 1 },
    Buffer.from("APK"),
    "app.apk"
  );
  assert.equal((await req("/api/admin/app-releases", { method: "POST", body: fd })).status, 401);
});

test("上传安卓 APK：生成下载链接、校验元数据并支持更新检测与 Range 下载", async () => {
  const apk = Buffer.from("FAKE-ANDROID-APK-CONTENT-0123456789");
  const sha = crypto.createHash("sha256").update(apk).digest("hex");
  const fd = releaseForm(
    {
      platform: "android",
      versionName: "1.2.0",
      versionCode: 120,
      notes: "修复播放卡顿\n优化启动速度",
      forceUpdate: "true",
      published: "true",
    },
    apk,
    "baby-video-android-v1.2.0.apk"
  );
  const up = await req("/api/admin/app-releases", {
    method: "POST",
    headers: adminHeaders(),
    body: fd,
  });
  assert.equal(up.status, 201);
  const rel = up.json.data;
  assert.equal(rel.platform, "android");
  assert.equal(rel.versionName, "1.2.0");
  assert.equal(rel.versionCode, 120);
  assert.equal(rel.size, apk.length);
  assert.equal(rel.sha256, sha);
  assert.equal(rel.forceUpdate, true);
  assert.equal(rel.published, true);
  assert.equal(rel.filePath, undefined);
  assert.match(rel.downloadUrl, /^\/api\/app\/download\/android\?releaseId=/);

  // 同平台重复 versionCode 拒绝
  const dup = await req("/api/admin/app-releases", {
    method: "POST",
    headers: adminHeaders(),
    body: releaseForm(
      { platform: "android", versionName: "1.2.1", versionCode: 120 },
      apk,
      "dup.apk"
    ),
  });
  assert.equal(dup.status, 409);

  // 扩展名与平台不匹配拒绝
  const badExt = await req("/api/admin/app-releases", {
    method: "POST",
    headers: adminHeaders(),
    body: releaseForm(
      { platform: "android", versionName: "1.3.0", versionCode: 130 },
      apk,
      "wrong.hap"
    ),
  });
  assert.equal(badExt.status, 400);

  // 更新检测：旧版本有更新且标记强制；同版本/更高版本无更新
  const checkOld = await req("/api/app/version?platform=android&versionCode=1");
  assert.equal(checkOld.status, 200);
  assert.equal(checkOld.json.data.hasUpdate, true);
  assert.equal(checkOld.json.data.forceUpdate, true);
  assert.equal(checkOld.json.data.latest.versionName, "1.2.0");
  assert.equal(checkOld.json.data.latest.versionCode, 120);
  assert.equal(checkOld.json.data.latest.notes, "修复播放卡顿\n优化启动速度");
  assert.equal(checkOld.json.data.latest.sha256, sha);
  assert.equal(checkOld.json.data.latest.size, apk.length);
  const dlUrl = checkOld.json.data.latest.downloadUrl;
  assert.match(dlUrl, /^\/api\/app\/download\/android\?releaseId=/);

  const checkSame = await req("/api/app/version?platform=android&versionCode=120");
  assert.equal(checkSame.json.data.hasUpdate, false);
  assert.equal(checkSame.json.data.forceUpdate, false);

  // 最新版下载链接（不带 releaseId）
  const dl = await req("/api/app/download/android");
  assert.equal(dl.status, 200);
  assert.equal(dl.headers.get("content-type"), "application/vnd.android.package-archive");
  assert.match(dl.headers.get("content-disposition"), /attachment; filename="babyvideo-android-v1\.2\.0\.apk"/);
  assert.equal(dl.headers.get("accept-ranges"), "bytes");
  assert.deepEqual(dl.buf, apk);

  // HEAD 不返回响应体、不计下载次数
  const headRes = await fetch(base + "/api/app/download/android", { method: "HEAD" });
  assert.equal(headRes.status, 200);
  assert.equal(headRes.headers.get("content-type"), "application/vnd.android.package-archive");
  assert.equal((await headRes.arrayBuffer()).byteLength, 0);

  // Range 请求：中间分片返回 206 且不重复计数
  const part1 = await fetch(base + "/api/app/download/android", {
    headers: { Range: "bytes=0-3" },
  });
  assert.equal(part1.status, 206);
  assert.equal(part1.headers.get("content-range"), `bytes 0-3/${apk.length}`);
  assert.equal(Buffer.from(await part1.arrayBuffer()).toString(), "FAKE");
  const part2 = await fetch(base + "/api/app/download/android", {
    headers: { Range: "bytes=4-" },
  });
  assert.equal(part2.status, 206);
  assert.equal(Buffer.from(await part2.arrayBuffer()).toString(), apk.subarray(4).toString());

  const badRange = await fetch(base + "/api/app/download/android", {
    headers: { Range: "bytes=9999-10000" },
  });
  assert.equal(badRange.status, 416);

  // 下载计数：上述 完整 GET(1) + Range 起点 0(1) 共 2 次，HEAD 与后续分片不计数
  const list = await req("/api/admin/app-releases", { headers: adminHeaders() });
  assert.equal(list.status, 200);
  const mine = list.json.data.filter((r) => r.platform === "android" && r.versionCode === 120);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].downloadCount, 2);

  // 公开下载页汇总
  const summary = await req("/api/app/releases");
  assert.equal(summary.json.data.android.versionCode, 120);
  assert.equal(summary.json.data.harmony, null);
});

test("后台可下线/重新发布、切换强制更新与修改说明", async () => {
  const list = await req("/api/admin/app-releases", { headers: adminHeaders() });
  const rel = list.json.data.find((r) => r.platform === "android");
  assert.ok(rel);

  const off = await req(`/api/admin/app-releases/${rel.id}`, {
    method: "PATCH",
    headers: adminHeaders(),
    body: { published: false, forceUpdate: false, notes: "灰度中" },
  });
  assert.equal(off.status, 200);
  assert.equal(off.json.data.published, false);
  assert.equal(off.json.data.forceUpdate, false);
  assert.equal(off.json.data.notes, "灰度中");

  // 下线后：更新检查 latest 为空，最新下载 404，指定 releaseId 匿名下载也 404
  const v = await req("/api/app/version?platform=android&versionCode=1");
  assert.equal(v.json.data.hasUpdate, false);
  assert.equal(v.json.data.latest, null);
  assert.equal((await req("/api/app/download/android")).status, 404);
  const anon = await fetch(`${base}/api/app/download/android?releaseId=${rel.id}`, {
    redirect: "manual",
  });
  assert.equal(anon.status, 404);
  // 后台已授权仍可下载未发布版本
  const asAdmin = await fetch(`${base}/api/app/download/android?releaseId=${rel.id}`, {
    headers: adminHeaders(),
  });
  assert.equal(asAdmin.status, 200);

  const back = await req(`/api/admin/app-releases/${rel.id}`, {
    method: "POST",
    headers: adminHeaders(),
    body: { published: true },
  });
  assert.equal(back.status, 200);
  assert.equal(back.json.data.published, true);
  assert.ok(back.json.data.publishedAt > 0);

  const badPatch = await req(`/api/admin/app-releases/${rel.id}`, {
    method: "PATCH",
    headers: adminHeaders(),
    body: { published: "yes" },
  });
  assert.equal(badPatch.status, 400);
});

test("鸿蒙 HAP 与安卓相互独立；外链发布走 302 跳转", async () => {
  const hap = Buffer.from("FAKE-HARMONY-HAP-CONTENT");
  const upHap = await req("/api/admin/app-releases", {
    method: "POST",
    headers: adminHeaders(),
    body: releaseForm(
      {
        platform: "harmony",
        versionName: "2.0.0",
        versionCode: 2000000,
        notes: "鸿蒙端首个版本",
        storeUrl: "https://appgallery.huawei.com/app/detail?id=com.babyvideo.harmony",
      },
      hap,
      "entry-default-signed.hap"
    ),
  });
  assert.equal(upHap.status, 201);
  assert.equal(upHap.json.data.platform, "harmony");
  assert.equal(
    upHap.json.data.storeUrl,
    "https://appgallery.huawei.com/app/detail?id=com.babyvideo.harmony"
  );

  const checkH = await req("/api/app/version?platform=harmony&versionCode=1000000");
  assert.equal(checkH.json.data.hasUpdate, true);
  assert.equal(checkH.json.data.latest.versionName, "2.0.0");
  assert.equal(checkH.json.data.latest.fileName, "entry-default-signed.hap");
  assert.equal(checkH.json.data.latest.forceUpdate, false);

  const dlH = await req("/api/app/download/harmony");
  assert.equal(dlH.status, 200);
  assert.equal(dlH.headers.get("content-type"), "application/octet-stream");
  assert.match(dlH.headers.get("content-disposition"), /filename="babyvideo-harmony-v2\.0\.0\.hap"/);
  assert.deepEqual(dlH.buf, hap);

  // 安卓最新仍是自己的版本
  const checkA = await req("/api/app/version?platform=android&versionCode=1");
  assert.equal(checkA.json.data.latest.versionCode, 120);

  // 外链发布：更高版本号，下载 302 到外链地址
  const externalUrl = "https://cdn.example.com/releases/baby-video-android-1.3.0.apk";
  const upUrl = await req("/api/admin/app-releases", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      platform: "android",
      versionName: "1.3.0",
      versionCode: 130,
      source: "url",
      url: externalUrl,
      size: 12345678,
      sha256: "a".repeat(64),
      published: true,
      notes: "外链分发版本",
    },
  });
  assert.equal(upUrl.status, 201);
  assert.equal(upUrl.json.data.storage, "url");
  assert.equal(upUrl.json.data.downloadUrl, externalUrl);
  assert.equal(upUrl.json.data.size, 12345678);

  const badUrl = await req("/api/admin/app-releases", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      platform: "android",
      versionName: "1.3.1",
      versionCode: 131,
      source: "url",
      url: "javascript:alert(1)",
    },
  });
  assert.equal(badUrl.status, 400);

  const dl = await req("/api/app/download/android");
  assert.equal(dl.status, 302);
  assert.equal(dl.headers.get("location"), externalUrl);

  const checkNew = await req("/api/app/version?platform=android&versionCode=120");
  assert.equal(checkNew.json.data.hasUpdate, true);
  assert.equal(checkNew.json.data.latest.versionName, "1.3.0");
  assert.equal(checkNew.json.data.latest.downloadUrl, externalUrl);

  const summary = await req("/api/app/releases");
  assert.equal(summary.json.data.android.versionCode, 130);
  assert.equal(summary.json.data.harmony.versionCode, 2000000);
});

test("删除发布记录会同时清理本地安装包文件", async () => {
  const before = await req("/api/admin/app-releases", { headers: adminHeaders() });
  const androidLocal = before.json.data.find((r) => r.platform === "android" && r.versionCode === 120);
  const harmony = before.json.data.find((r) => r.platform === "harmony");
  assert.ok(androidLocal && harmony);

  const filesBefore = fs.readdirSync(path.join(tmp, "uploads", "apps", "android"));
  assert.ok(filesBefore.length >= 1);

  const del = await req(`/api/admin/app-releases/${androidLocal.id}`, {
    method: "DELETE",
    headers: adminHeaders(),
  });
  assert.equal(del.status, 200);
  assert.equal(del.json.data.id, androidLocal.id);

  const filesAfter = fs.readdirSync(path.join(tmp, "uploads", "apps", "android"));
  assert.equal(filesAfter.length, filesBefore.length - 1);

  assert.equal(
    (await req(`/api/admin/app-releases/${androidLocal.id}`, { method: "DELETE", headers: adminHeaders() })).status,
    404
  );
  // 删除安卓旧版本后，最新有效版本回退为外链 1.3.0
  const v = await req("/api/app/version?platform=android&versionCode=1");
  assert.equal(v.json.data.latest.versionCode, 130);
  // 鸿蒙记录仍可下载
  assert.equal((await req("/api/app/download/harmony")).status, 200);
});

test("上传真实 APK 时自动校正包内 versionCode/versionName，保证更新检查生效", async () => {
  const apk = fs.readFileSync(path.join(root, "dist", "babyvideo-android-v0.2.21.apk"));

  // 仅保留本次上传记录为安卓最新已发布版本，复现线上单条发布场景
  const before = (await req("/api/admin/app-releases", { headers: adminHeaders() })).json.data;
  for (const r of before.filter((x) => x.platform === "android" && x.published)) {
    await req(`/api/admin/app-releases/${r.id}`, {
      method: "PATCH",
      headers: adminHeaders(),
      body: { published: false },
    });
  }

  const fdInspect = new FormData();
  fdInspect.append("platform", "android");
  fdInspect.append("file", new Blob([apk]), "babyvideo-android-v0.2.21.apk");
  const inspect = await req("/api/admin/app-releases/inspect", {
    method: "POST",
    headers: adminHeaders(),
    body: fdInspect,
  });
  assert.equal(inspect.status, 200);
  assert.equal(inspect.json.data.detected, true);
  assert.equal(inspect.json.data.versionCode, 24);
  assert.equal(inspect.json.data.versionName, "0.2.21");

  // 后台手填了错误的 versionCode=2 / versionName=0.2.2，服务端按 APK 内真实版本校正
  const up = await req("/api/admin/app-releases", {
    method: "POST",
    headers: adminHeaders(),
    body: releaseForm(
      {
        platform: "android",
        versionName: "0.2.2",
        versionCode: 2,
        notes: "优化图标",
        published: "true",
        forceUpdate: "true",
      },
      apk,
      "babyvideo-android-v0.2.21.apk"
    ),
  });
  assert.equal(up.status, 201);
  assert.equal(up.json.data.versionCode, 24);
  assert.equal(up.json.data.versionName, "0.2.21");

  const checkOld = await req("/api/app/version?platform=android&versionCode=23");
  assert.equal(checkOld.json.data.hasUpdate, true);
  assert.equal(checkOld.json.data.forceUpdate, true);
  assert.equal(checkOld.json.data.latest.versionCode, 24);
  assert.equal(checkOld.json.data.latest.versionName, "0.2.21");

  const checkSame = await req("/api/app/version?platform=android&versionCode=24");
  assert.equal(checkSame.json.data.hasUpdate, false);
  assert.equal(checkSame.json.data.forceUpdate, false);
});

test("后台可直接修正已发布记录的 versionCode，并拦截同平台重复版本号", async () => {
  const list = await req("/api/admin/app-releases", { headers: adminHeaders() });
  const rel = list.json.data.find((r) => r.platform === "android" && r.versionCode === 24);
  assert.ok(rel);

  const dup = await req(`/api/admin/app-releases/${rel.id}`, {
    method: "PATCH",
    headers: adminHeaders(),
    body: { versionCode: 130 },
  });
  assert.equal(dup.status, 409);

  const bump = await req(`/api/admin/app-releases/${rel.id}`, {
    method: "PATCH",
    headers: adminHeaders(),
    body: { versionCode: 25, versionName: "0.2.22" },
  });
  assert.equal(bump.status, 200);
  assert.equal(bump.json.data.versionCode, 25);
  assert.equal(bump.json.data.versionName, "0.2.22");
  assert.equal(
    (await req("/api/app/version?platform=android&versionCode=24")).json.data.latest.versionCode,
    25
  );

  const back = await req(`/api/admin/app-releases/${rel.id}`, {
    method: "POST",
    headers: adminHeaders(),
    body: { versionCode: 24, versionName: "0.2.21" },
  });
  assert.equal(back.status, 200);
  assert.equal(back.json.data.versionCode, 24);
  assert.equal(
    (await req("/api/app/version?platform=android&versionCode=23")).json.data.hasUpdate,
    true
  );
});

test("上传超过 10MB 的安装包不会被 proxy 请求体缓冲截断（大文件 multipart 回归）", async () => {
  const big = Buffer.alloc(11 * 1024 * 1024 + 123, 0x41);
  const sha = crypto.createHash("sha256").update(big).digest("hex");
  const up = await req("/api/admin/app-releases", {
    method: "POST",
    headers: adminHeaders(),
    body: releaseForm(
      {
        platform: "android",
        versionName: "9.0.0",
        versionCode: 900,
        notes: "大文件上传回归",
        forceUpdate: "false",
        published: "true",
      },
      big,
      "babyvideo-android-v9.0.0.apk"
    ),
  });
  assert.equal(up.status, 201);
  assert.equal(up.json.data.size, big.length);
  assert.equal(up.json.data.sha256, sha);

  // 下载回来校验完整字节数与首尾内容，确认落盘未被截断
  const dl = await req(up.json.data.downloadUrl);
  assert.equal(dl.status, 200);
  assert.equal(dl.buf.length, big.length);
  assert.equal(dl.buf[0], 0x41);
  assert.equal(dl.buf[dl.buf.length - 1], 0x41);

  // 清理，避免影响其它用例对「最新版本」的判定
  const del = await req(`/api/admin/app-releases/${up.json.data.id}`, {
    method: "DELETE",
    headers: adminHeaders(),
  });
  assert.equal(del.status, 200);
});

test("上传类路由不走 proxy 后仍执行 AI 爬虫 / 脚本拦截与鉴权", async () => {
  const fd = releaseForm(
    { platform: "android", versionName: "1.0.0", versionCode: 1 },
    Buffer.from("APK"),
    "app.apk"
  );
  const bot = await req("/api/admin/app-releases", {
    method: "POST",
    headers: { "User-Agent": "GPTBot/1.2 (+https://openai.com/gptbot)", ...adminHeaders() },
    body: fd,
  });
  assert.equal(bot.status, 403);

  const anon = await req("/api/admin/app-releases", {
    method: "POST",
    body: releaseForm(
      { platform: "android", versionName: "1.0.0", versionCode: 1 },
      Buffer.from("APK"),
      "app.apk"
    ),
  });
  assert.equal(anon.status, 401);

  // 最小 1x1 PNG 作为封面走 /api/upload，验证同样受鉴权保护
  const anonUpload = await req("/api/upload", { method: "POST", body: new FormData() });
  assert.equal(anonUpload.status, 401);
});
