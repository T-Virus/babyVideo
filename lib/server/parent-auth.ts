// ============================================================
// 家长中心访问密码（PIN）：仅用于宝宝端进入家长中心的门禁
// - 密码仅允许 6~32 位，scrypt 加盐哈希后存入 data/parent-pin.txt（0600）
// - 可在宝宝端家长中心首次设置与自行修改；忘记密码时由后台授权密钥重设/关闭
// - 访问密码只放行「进入家长中心」，不授予任何业务写权限（改设置仍须后台授权密钥）
// - 独立 Cookie / X-Parent-Token，同一来源失败 5 次锁定 5 分钟，跨来源累计 20 次全局锁定，防暴力试探
// ============================================================

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { dataDir } from "@/lib/server/db";

export const PARENT_COOKIE = "baby_parent";
const PARENT_TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 小时
const MAX_FAILURES = 5;
const FAILURE_WINDOW_MS = 5 * 60 * 1000;

export function pinFile(): string {
  return path.join(dataDir(), "parent-pin.txt");
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function validatePin(pin: unknown): string | null {
  if (typeof pin !== "string") return null;
  const trimmed = pin.trim();
  if (trimmed.length < 6 || trimmed.length > 32) return null;
  if (/[\r\n\0]/.test(trimmed)) return null;
  return trimmed;
}

function hashPin(pin: string, salt: string): string {
  return crypto.scryptSync(pin, salt, 32).toString("hex");
}

export function parentPinConfigured(): boolean {
  try {
    return fs.readFileSync(pinFile(), "utf8").trim().startsWith("v1:");
  } catch {
    return false;
  }
}

export function setParentPin(pin: string): void {
  const valid = validatePin(pin);
  if (!valid) throw new Error("访问密码需为 6~32 位字符");
  const dir = dataDir();
  fs.mkdirSync(dir, { recursive: true });
  const salt = crypto.randomBytes(16).toString("hex");
  fs.writeFileSync(pinFile(), `v1:${salt}:${hashPin(valid, salt)}`, { mode: 0o600 });
}

export function verifyParentPin(pin: unknown): boolean {
  const valid = validatePin(pin);
  if (!valid) return false;
  let raw = "";
  try {
    raw = fs.readFileSync(pinFile(), "utf8").trim();
  } catch {
    return false;
  }
  const parts = raw.split(":");
  if (parts.length !== 3 || parts[0] !== "v1" || !parts[1] || !parts[2]) return false;
  return safeEqual(hashPin(valid, parts[1]), parts[2]);
}

export function clearParentPin(): void {
  try {
    fs.unlinkSync(pinFile());
  } catch {
    /* 文件不存在时忽略 */
  }
}

// ---------- 家长中心门禁会话令牌（与后台令牌使用独立签名密钥） ----------

let cachedSecret: string | null = null;

function parentSecret(): string {
  const env = process.env.BABY_PARENT_SECRET?.trim();
  if (env) return env;
  if (cachedSecret) return cachedSecret;
  const dir = dataDir();
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "parent-secret");
  try {
    const existing = fs.readFileSync(file, "utf8").trim();
    if (existing) {
      cachedSecret = existing;
      return existing;
    }
  } catch {
    /* 文件不存在则创建 */
  }
  cachedSecret = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(file, cachedSecret, { mode: 0o600 });
  return cachedSecret;
}

function sign(payload: string): string {
  return crypto
    .createHmac("sha256", parentSecret())
    .update(`parent:${payload}`)
    .digest("base64url");
}

// 令牌绑定当前密码摘要：修改或重设访问密码后，旧门禁令牌立即失效
function pinDigest(): string {
  try {
    const raw = fs.readFileSync(pinFile(), "utf8").trim();
    return raw ? crypto.createHash("sha256").update(raw).digest("hex").slice(0, 16) : "";
  } catch {
    return "";
  }
}

export function issueParentToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ v: 1, role: "parent", p: pinDigest(), exp: Date.now() + PARENT_TOKEN_TTL_MS }),
    "utf8"
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyParentToken(token: string | null | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
  if (!safeEqual(parts[1], sign(parts[0]))) return false;
  try {
    const body = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as {
      v?: number;
      role?: string;
      p?: string;
      exp?: number;
    };
    const digest = pinDigest();
    return (
      body.v === 1 &&
      body.role === "parent" &&
      typeof body.p === "string" &&
      body.p.length > 0 &&
      digest.length > 0 &&
      safeEqual(body.p, digest) &&
      typeof body.exp === "number" &&
      body.exp > Date.now()
    );
  } catch {
    return false;
  }
}

export function parentTokenOf(req: Request): string | null {
  const header = req.headers.get("x-parent-token")?.trim();
  if (header) return header;
  const cookie = req.headers.get("cookie") || "";
  for (const part of cookie.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === PARENT_COOKIE) return rest.join("=").trim();
  }
  return null;
}

export function parentCookieHeader(token: string): string {
  return `${PARENT_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(PARENT_TOKEN_TTL_MS / 1000)}`;
}

export function clearParentCookieHeader(): string {
  return `${PARENT_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

// ---------- 密码试探限流 ----------
// 与后台登录一致：来源桶 + 全局桶双轨计数，伪造 X-Forwarded-For 无法绕过锁定，
// 但单个来源失败不会误锁其他来源。

const attempts = new Map<string, { count: number; resetAt: number }>();
const MAX_TRACKED_KEYS = 2000;
// 全局桶仅用于阻止「伪造 X-Forwarded-For 轮换 IP」爆破：需跨来源累计更多失败才触发全局锁定。
// 单来源失败只锁该来源，避免一个错误来源把其他正常用户一起锁在门外。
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

export function parentPinLockSec(req: Request): number {
  const now = Date.now();
  let lock = 0;
  for (const k of clientKeys(req)) {
    const rec = attempts.get(k);
    if (rec && rec.resetAt > now && rec.count >= thresholdOf(k)) {
      lock = Math.max(lock, Math.ceil((rec.resetAt - now) / 1000));
    }
  }
  return lock;
}

export function parentPinThrottled(req: Request): boolean {
  return parentPinLockSec(req) > 0;
}

export function recordParentPinFailure(req: Request): void {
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

export function clearParentPinFailures(req: Request): void {
  // 成功验证 / 重设 / 关闭访问密码后清除来源桶与全局桶的失败累计
  for (const k of clientKeys(req)) attempts.delete(k);
}
