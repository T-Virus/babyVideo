// Next 16 使用 proxy 约定（middleware 已弃用）
// 在所有页面与 API 前执行 AI 攻击 / 爬虫拦截、按 IP 限流与安全响应头

import { NextResponse, type NextRequest } from "next/server";
import { guardHeaders, guardRequest } from "./lib/server/ai-guard";

export function proxy(request: NextRequest) {
  const denied = guardRequest(request);
  if (denied) return denied;
  return guardHeaders(NextResponse.next());
}

// 说明：Next 会为「经过 proxy 的请求」在内存中缓冲请求体，上限默认 10MB
// （experimental.proxyClientMaxBodySize）。超出部分会被静默截断且不报错，
// 导致大文件 multipart/form-data 解析失败（安装包 / 视频上传）。因此上传类路由
// 不经过 proxy，由各自 route handler 开头调用 guardRequest() 补齐同样的拦截与限流。
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|api/admin/app-releases|api/upload).*)",
  ],
};
