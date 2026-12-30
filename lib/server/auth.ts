// ============================================================
// 后台鉴权：超长随机授权密钥（512-bit）、签名会话、写接口门禁与登录限流
// - Web 后台粘贴一次授权密钥换取 HttpOnly Cookie；原生端保存签名令牌
// - 无 PIN、无 6 位短码；密钥来自 BABY_ADMIN_KEY 或 data/admin-key.txt（0600）
// - 写接口同时接受 X-Admin-Key 直传授权密钥，便于个人脚本/终端调用
// ============================================================

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { dataDir } from "@/lib/server/db";
import { fail } from "@/lib/server/api";

export const ADMIN_COOKIE = "baby_admin";
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_FAILURES = 8;
const FAILURE_WINDOW_MS = 60 * 1000;

let cachedKey: string | null = null;
let cachedSecret: string | null = null;

function readOrCreateSecretFile(filename: string, generate: () => string): string {
  const dir = dataDir();
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, filename);
  try {
    const existing = fs.readFileSync(file, "utf8").trim();
    if (existing) return existing;
  } catch {
    // 文件不存在则创建
  }
  const value = generate();
  fs.writeFileSync(file, value, { mode: 0o600 });
  return value;
}

/** 512-bit 复杂随机授权密钥：64 字节 → 86 字符 base64url */
export function adminKey(): string {
  const env = process.env.BABY_ADMIN_KEY?.trim();
  if (env) return env;
  if (cachedKey) return cachedKey;
  cachedKey = readOrCreateSecretFile(
    "admin-key.txt",
    () => crypto.randomBytes(64).toString("base64url")
  );
  console.info(
    `[babyVideo] 首次启动已生成后台授权密钥（512-bit）：${path.join(dataDir(), "admin-key.txt")}（权限 0600；也可设置 BABY_ADMIN_KEY 覆盖）`
  );
  return cachedKey;
}

function adminSecret(): string {
  const env = process.env.BABY_ADMIN_SECRET?.trim();
  if (env) return env;
  if (cachedSecret) return cachedSecret;
  cachedSecret = readOrCreateSecretFile(
    "admin-secret",
    () => crypto.randomBytes(32).toString("hex")
  );
  return cachedSecret;
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function verifyKey(key: unknown): boolean {
  return typeof key === "string" && safeEqual(key.trim(), adminKey());
}

function sign(payload: string): string {
  return crypto.createHmac("sha256", adminSecret()).update(payload).digest("base64url");
}

export function issueToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ v: 1, exp: Date.now() + TOKEN_TTL_MS }),
    "utf8"
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyToken(token: string | null | undefined): boolean {
  if (!token) return false;
  // 允许直接把超长授权密钥作为 X-Admin-Token / X-Admin-Key 传入
  if (verifyKey(token)) return true;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
  if (!safeEqual(parts[1], sign(parts[0]))) return false;
  try {
    const body = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as {
      v?: number;
      exp?: number;
    };
    return body.v === 1 && typeof body.exp === "number" && body.exp > Date.now();
  } catch {
    return false;
  }
}

export function tokenOf(req: Request): string | null {
  const direct = req.headers.get("x-admin-key")?.trim();
  if (direct) return direct;
  const header = req.headers.get("x-admin-token")?.trim();
  if (header) return header;
  const cookie = req.headers.get("cookie") || "";
  for (const part of cookie.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === ADMIN_COOKIE) return rest.join("=").trim();
  }
  return null;
}

export function isAdmin(req: Request): boolean {
  return verifyToken(tokenOf(req));
}

export function requireAdmin(req: Request): ReturnType<typeof fail> | null {
  return isAdmin(req) ? null : fail("需要后台授权密钥", 401);
}

export function cookieHeader(token: string): string {
  return `${ADMIN_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(TOKEN_TTL_MS / 1000)}`;
}

export function clearCookieHeader(): string {
  return `${ADMIN_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

// ---------- 外链视频代理签名（仅允许代理已解析/已播放列表派生的地址） ----------

export function mediaSignature(payload: string): string {
  return crypto
    .createHmac("sha256", adminSecret())
    .update(`media:${payload}`)
    .digest("base64url");
}

export function verifyMediaSignature(payload: string, signature: string): boolean {
  if (!signature) return false;
  return safeEqual(signature, mediaSignature(payload));
}

// ---------- 登录失败限流（进程内，阻止自动化脚本暴力试探） ----------
// 安全要点：X-Forwarded-For / X-Real-IP 可由外部任意伪造，绝不能作为唯一限流键。
// 采用「来源桶 + 全局桶」双轨计数：伪造来源 IP 仍会命中高阈值全局桶，无法绕过限流，
// 且单个来源失败不会把其他正常来源一并锁定。

const attempts = new Map<string, { count: number; resetAt: number }>();
const MAX_TRACKED_KEYS = 2000;
// 全局桶阈值高于单来源阈值：单来源失败仅锁该来源，跨来源轮换 IP 累积到阈值才全局锁定。
const GLOBAL_KEY = "__global";
const GLOBAL_MAX_FAILURES = MAX_FAILURES * 4;

function sourceKey(req: Request): string {
  const xff = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const source = xff || req.headers.get("x-real-ip")?.trim() || "direct";
  return `src:${source}`;
}

function clientKeys(req: Request): string[] {
  return [sourceKey(req), GLOBAL_KEY];
}

function thresholdOf(key: string): number {
  return key === GLOBAL_KEY ? GLOBAL_MAX_FAILURES : MAX_FAILURES;
}

function pruneExpired(now: number): void {
  if (attempts.size <= MAX_TRACKED_KEYS) return;
  for (const [k, v] of attempts) {
    if (v.resetAt <= now && k !== GLOBAL_KEY) attempts.delete(k);
  }
  // 全部未过期时仍超限：丢弃最旧的来源桶，始终保留全局桶
  while (attempts.size > MAX_TRACKED_KEYS) {
    for (const k of attempts.keys()) {
      if (k !== GLOBAL_KEY) {
        attempts.delete(k);
        break;
      }
    }
    if (!attempts.has(GLOBAL_KEY)) break;
  }
}

export function loginThrottled(req: Request): boolean {
  const now = Date.now();
  return clientKeys(req).some((k) => {
    const rec = attempts.get(k);
    return Boolean(rec && rec.resetAt > now && rec.count >= thresholdOf(k));
  });
}

export function recordLoginFailure(req: Request): void {
  const now = Date.now();
  for (const k of clientKeys(req)) {
    const rec = attempts.get(k);
    if (!rec || rec.resetAt <= now) {
      attempts.set(k, { count: 1, resetAt: now + FAILURE_WINDOW_MS });
    } else {
      rec.count += 1;
    }
  }
  pruneExpired(now);
}

export function clearLoginFailures(req: Request): void {
  // 成功登录证明持有 512-bit 授权密钥，清除来源桶与全局桶的失败累计
  for (const k of clientKeys(req)) attempts.delete(k);
}
