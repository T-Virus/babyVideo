// ============================================================
// AI 攻击拦截层（Next 16 proxy 调用，Node 运行时）
// 目标：只拦 AI 爬虫 / LLM agent / 自动化漏洞扫描与高频探测，
// 不影响浏览器、Android / 鸿蒙原生客户端与本机 curl 诊断。
// ============================================================

import { NextResponse } from "next/server";
import { isAdmin } from "./auth";

// AI / LLM 爬虫、抓取器与自动化攻击工具特征（大小写不敏感）
const AI_BOT_UA =
  /(gptbot|chatgpt-user|oai-searchbot|claude[_-]?(bot|user|searchbot)|anthropic-ai|google-extended|gemini-deep-link|ccbot|perplexity(bot|-user)|bytespider|amazonbot|applebot-extended|meta-external(agent|fetcher)|cohere-(ai|client)|youbot|ai2bot|diffbot|timpibot|omgili|imagesiftbot|petalbot|dotbot|dataforseobot|meltwater|ai-agent|langchain|autogpt|openai|llm|sqlmap|nikto|acunetix|nessus|nuclei|ffuf|gobuster|dirsearch|wpscan|zgrab|masscan|nmap|censysinspect|shodan|scrapy|python-requests|python-urllib|go-http-client|libwww-perl)/i;

// 仅对非本机来源生效的脚本 UA（本机 curl/python 诊断放行）
const SCRIPT_UA = /^(curl|python|wget|httpie|node-fetch|axios|postmanruntime)\//i;

// 常见漏洞探测路径与后缀（本应用只使用 /api/*、页面与 /api/media/* 媒体文件）
const PROBE_PATH =
  /(\/\.env|\/\.git|\/\.aws|\/\.ssh|\/wp-|\/xmlrpc\.php|\/phpmyadmin|\/pma|\/cgi-bin|\/actuator|\/swagger|\/jenkins|\/solr|\.(php|asp|aspx|jsp|sh|bak|sql|zip|tar|gz)(\/|$))/i;

const WINDOW_MS = 60_000;
const READ_LIMIT = 600; // 每分钟每 IP 读请求（含静态页面、视频 Range 分片）
const WRITE_LIMIT = 120; // 每分钟每 IP 写请求
const LOGIN_LIMIT = 30; // 每分钟每 IP 登录尝试
// 本机诊断与集成测试批量操作的放宽配额；仅当 Host 与整条转发链均为回环地址时生效
const LOCAL_WRITE_LIMIT = 600;
const LOCAL_LOGIN_LIMIT = 120;

const buckets = new Map<string, { count: number; resetAt: number }>();

function clientIp(req: Request): string {
  // 取转发链最左端（原始客户端），Next 会在缺省时用 socket remoteAddress 填充
  const xff = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return xff || req.headers.get("x-real-ip")?.trim() || "127.0.0.1";
}

function isLoopback(ip: string): boolean {
  const v = ip.replace(/^\[|\]$/g, "").replace(/^::ffff:/i, "");
  return v === "127.0.0.1" || v === "::1" || /^127\./.test(v);
}

/**
 * 本机诊断判定：只用于放行本机 curl / python 等脚本 UA。
 * 不能仅凭 X-Forwarded-For 判定本机——该头可由外部客户端任意伪造，
 * 因此同时要求 Host 指向回环地址，且整条转发链与 X-Real-IP 均为回环地址。
 * 放宽的限流配额同样以此判定为前提，防止外部伪造回环地址抬高配额。
 */
function hostOf(value: string): string {
  const first = value.split(",")[0]?.trim().toLowerCase() || "";
  // [::1]:3000 → ::1；127.0.0.1:3000 → 127.0.0.1；localhost → localhost
  if (first.startsWith("[")) {
    const end = first.indexOf("]");
    return end > 0 ? first.slice(1, end) : first.slice(1);
  }
  return first.split(":")[0];
}

function isLocalDiagnostic(req: Request): boolean {
  if (process.env.BABY_TRUST_LOCAL_DIAGNOSTICS === "0") return false;
  // Next 默认按监听主机名构造 req.url，不采信 Host；因此必须直接检查 Host / X-Forwarded-Host 头
  const hostHeader = req.headers.get("host") || "";
  const host = hostOf(hostHeader);
  if (!host || (!isLoopback(host) && host !== "localhost")) return false;
  const xfh = req.headers.get("x-forwarded-host") || "";
  if (xfh) {
    for (const part of xfh.split(",")) {
      const h = hostOf(part);
      if (h && !isLoopback(h) && h !== "localhost") return false;
    }
  }
  const xff = req.headers.get("x-forwarded-for");
  if (xff && xff.split(",").some((part) => !isLoopback(part.trim()))) return false;
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp && !isLoopback(realIp)) return false;
  const forwarded = req.headers.get("forwarded") || "";
  if (forwarded) {
    for (const m of forwarded.matchAll(/for\s*=\s*"?([^";,\s]+)"?/gi)) {
      if (!isLoopback(m[1])) return false;
    }
  }
  return true;
}

function rateLimit(ip: string, limit: number): number | null {
  const now = Date.now();
  const key = `${ip}:${limit}`;
  const rec = buckets.get(key);
  if (!rec || rec.resetAt <= now) {
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
    }
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return null;
  }
  rec.count += 1;
  if (rec.count > limit) return Math.max(1, Math.ceil((rec.resetAt - now) / 1000));
  return null;
}

export function guardHeaders(res: NextResponse): NextResponse {
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "no-referrer");
  res.headers.set("X-Frame-Options", "SAMEORIGIN");
  res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive, noimageindex");
  return res;
}

function blocked(error: string, status: number, retryAfter?: number): NextResponse {
  const res = NextResponse.json({ ok: false, error }, { status });
  if (retryAfter) res.headers.set("Retry-After", String(retryAfter));
  return guardHeaders(res);
}

/** 返回非 null 时立即短路响应 */
export function guardRequest(req: Request): NextResponse | null {
  const url = new URL(req.url);
  const ua = req.headers.get("user-agent") || "";
  const ip = clientIp(req);

  // 1) AI 爬虫 / LLM agent / 漏洞扫描器指纹
  if (AI_BOT_UA.test(ua)) {
    return blocked("已拦截自动化 / AI 爬虫请求", 403);
  }
  // 2) 非本机脚本客户端（本机 curl 诊断不受影响；不接受伪造 XFF 绕过）
  if (!isLocalDiagnostic(req) && SCRIPT_UA.test(ua)) {
    return blocked("已拦截自动化脚本请求", 403);
  }
  // 3) 漏洞探测路径与危险后缀
  if (PROBE_PATH.test(url.pathname)) {
    return blocked("请求路径被拦截", 403);
  }

  // 4) 按 IP 分级限流（阻拦 AI 驱动的高频枚举 / 爆破）
  // 仅可信的本机诊断放宽配额；外部来源即使伪造 X-Forwarded-For: 127.0.0.1 也走严格阈值。
  // 已持有 512-bit 授权密钥 / 有效签名会话的后台写请求不受通用写限流影响。
  const local = isLocalDiagnostic(req);
  let retry: number | null = null;
  let authenticatedAdmin = false;
  if (url.pathname === "/api/auth/login") {
    retry = rateLimit(ip, local ? LOCAL_LOGIN_LIMIT : LOGIN_LIMIT);
  } else if (url.pathname.startsWith("/api/")) {
    const method = req.method.toUpperCase();
    const isWrite = method === "POST" || method === "PATCH" || method === "PUT" || method === "DELETE";
    retry = rateLimit(ip, isWrite ? (local ? LOCAL_WRITE_LIMIT : WRITE_LIMIT) : READ_LIMIT);
    if (retry !== null && isWrite) authenticatedAdmin = isAdmin(req);
  }
  if (retry !== null && !authenticatedAdmin) {
    return blocked("请求过于频繁，请稍后重试", 429, retry);
  }

  return null;
}
