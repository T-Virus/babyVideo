import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = 3100 + (process.pid % 800);
const base = `http://127.0.0.1:${port}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "babyvideo-api-test-"));
const ADMIN_KEY = crypto.randomBytes(64).toString("base64url");
const WRONG_KEY = crypto.randomBytes(64).toString("base64url");

let server = null;
let adminToken = "";

async function req(urlPath, { method = "GET", body, headers = {} } = {}) {
  const h = { "User-Agent": "babyvideo-api-test", ...headers };
  if (body !== undefined && !h["Content-Type"]) h["Content-Type"] = "application/json";
  const res = await fetch(base + urlPath, {
    method,
    headers: h,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, headers: res.headers };
}

const adminHeaders = () => ({ "X-Admin-Token": adminToken });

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
        BABY_ADMIN_SECRET: "integration-test-secret",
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
    // 临时目录清理失败不影响测试结论（Windows 上 SQLite WAL 可能短暂占用）
  }
});

test("写接口未授权一律 401", async () => {
  const writes = [
    ["/api/settings", { method: "POST", body: { dailyLimitMin: 60 } }],
    ["/api/settings", { method: "PATCH", body: { birthday: "2020-01-01" } }],
    ["/api/collections", { method: "POST", body: { title: "恶意合集" } }],
    ["/api/episodes", { method: "POST", body: { title: "恶意分集", collectionId: "c1" } }],
    ["/api/reset-demo", { method: "POST" }],
    ["/api/devices", { method: "GET" }],
    ["/api/devices/pair", { method: "POST", body: { label: "x" } }],
  ];
  for (const [urlPath, opts] of writes) {
    const r = await req(urlPath, opts);
    assert.equal(r.status, 401, `${urlPath} ${opts.method} 应拒绝未授权访问`);
    assert.equal(r.json.ok, false);
  }
});

test("自报 X-Device-Id 无效，未配对设备统一落到 default", async () => {
  const r = await req("/api/bootstrap?deviceId=fake-1", {
    headers: { "X-Device-Id": "fake-1" },
  });
  assert.equal(r.status, 200);
  assert.equal(r.json.data.settings.deviceId, "default");
});

test("超长授权密钥登录后可修改设置；客户端 dayKey 伪造被忽略", async () => {
  const bad = await req("/api/auth/login", { method: "POST", body: { key: WRONG_KEY } });
  assert.equal(bad.status, 401);

  const login = await req("/api/auth/login", { method: "POST", body: { key: ADMIN_KEY } });
  assert.equal(login.status, 200);
  assert.ok(login.json.data.token);
  assert.ok(login.headers.get("set-cookie")?.includes("HttpOnly"));
  adminToken = login.json.data.token;

  // 直接传 X-Admin-Key 亦可访问写接口
  const direct = await req("/api/settings", {
    method: "POST",
    headers: { "X-Admin-Key": ADMIN_KEY },
    body: { dailyLimitMin: 10 },
  });
  assert.equal(direct.status, 200);

  const s = await req("/api/settings", {
    method: "POST",
    headers: adminHeaders(),
    body: { dailyLimitMin: 5, dayKey: "2020-01-01" },
  });
  assert.equal(s.status, 200);
  assert.equal(s.json.data.dailyLimitSec, 300);
  assert.notEqual(s.json.data.dayKey, "2020-01-01");

  const usage = await req("/api/usage", {
    method: "POST",
    body: { sec: 30, dayKey: "2020-01-01" },
  });
  assert.equal(usage.status, 200);
  assert.ok(usage.json.data.usedSec >= 30);
  assert.notEqual(usage.json.data.dayKey, "2020-01-01");

  const fakeDay = await req("/api/usage?dayKey=2020-01-01");
  assert.equal(fakeDay.json.data.dayKey, usage.json.data.dayKey);
  assert.equal(fakeDay.json.data.usedSec, usage.json.data.usedSec);
});

test("AI 爬虫 / 探测路径被拦截，正常请求携带安全响应头", async () => {
  const bot = await req("/api/bootstrap", {
    headers: { "User-Agent": "GPTBot/1.2 (+https://openai.com/gptbot)" },
  });
  assert.equal(bot.status, 403);
  assert.equal(bot.json.ok, false);
  assert.match(bot.json.error, /AI/);

  const scanner = await req("/api/bootstrap", {
    headers: { "User-Agent": "sqlmap/1.8#stable (https://sqlmap.org)" },
  });
  assert.equal(scanner.status, 403);

  const probe = await req("/.env");
  assert.equal(probe.status, 403);

  const normal = await req("/api/bootstrap");
  assert.equal(normal.status, 200);
  assert.equal(normal.headers.get("x-robots-tag"), "noindex, nofollow, noarchive, noimageindex");
});

test("后台签发设备凭证后拥有独立设备身份与用量", async () => {
  const pair = await req("/api/devices/pair", {
    method: "POST",
    headers: adminHeaders(),
    body: { label: "测试平板" },
  });
  assert.equal(pair.status, 201);
  const { deviceId, token } = pair.json.data;
  assert.ok(deviceId.startsWith("dev-"));
  assert.ok(token.length >= 32);

  const devHeaders = { "X-Device-Token": token, "X-Device-Id": "spoofed" };
  const boot = await req("/api/bootstrap", { headers: devHeaders });
  assert.equal(boot.json.data.settings.deviceId, deviceId);
  assert.equal(boot.json.data.settings.dailyUsedSec, 0);

  const usage = await req("/api/usage", { method: "POST", headers: devHeaders, body: { sec: 45 } });
  assert.equal(usage.json.data.usedSec, 45);
  const def = await req("/api/usage");
  assert.notEqual(def.json.data.usedSec, 45);

  const del = await req(`/api/devices/${deviceId}`, { method: "DELETE", headers: adminHeaders() });
  assert.equal(del.status, 200);
  const afterDel = await req("/api/bootstrap", { headers: devHeaders });
  assert.equal(afterDel.json.data.settings.deviceId, "default");
});

test("每日上限耗尽后闸门返回 DailyLock，且无法靠伪造日期绕过", async () => {
  const boot = await req("/api/bootstrap");
  const playable = boot.json.data.episodes.find((e) => e.playable && e.file);
  assert.ok(playable, "演示数据应包含可播分集");

  const full = await req("/api/usage", { method: "POST", body: { sec: 600 } });
  assert.equal(full.json.data.usedSec, 300);
  assert.equal(full.json.data.dailyLocked, true);

  const gate = await req("/api/gate/evaluate", {
    method: "POST",
    body: { episodeId: playable.id, sessionUsedSec: 0, dayKey: "2020-01-01" },
  });
  assert.equal(gate.status, 200);
  assert.equal(gate.json.data.result, "DailyLock");
});
