// Next 16 使用 proxy 约定（middleware 已弃用）
// 在所有页面与 API 前执行 AI 攻击 / 爬虫拦截、按 IP 限流与安全响应头

import { NextResponse, type NextRequest } from "next/server";
import { guardHeaders, guardRequest } from "./lib/server/ai-guard";

export function proxy(request: NextRequest) {
  const denied = guardRequest(request);
  if (denied) return denied;
  return guardHeaders(NextResponse.next());
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
