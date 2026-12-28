// 浏览器端统一 API 客户端；所有终端共享家庭默认额度，无需设备标识

export async function apiRequest<T>(
  url: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(url, { cache: "no-store", ...init, headers });
  let json: { ok?: boolean; data?: T; error?: string } = {};
  try {
    json = await res.json();
  } catch {
    throw new Error(`服务端响应异常 (${res.status})`);
  }
  if (!res.ok || !json.ok) {
    throw new Error(json.error || `请求失败 (${res.status})`);
  }
  return json.data as T;
}

export function apiJson(method: string, body: unknown): RequestInit {
  return { method, body: JSON.stringify(body) };
}
