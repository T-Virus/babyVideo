// 浏览器端统一 API 客户端；设备身份以服务端签发的 X-Device-Token 为准，X-Device-Id 仅作兼容保留

const KEY_DEVICE = "baby.device.id";

export function clientDeviceId(): string {
  if (typeof window === "undefined") return "web";
  try {
    let id = localStorage.getItem(KEY_DEVICE);
    if (!id) {
      id = `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(KEY_DEVICE, id);
    }
    return id;
  } catch {
    return "web";
  }
}

export async function apiRequest<T>(
  url: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("X-Device-Id", clientDeviceId());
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
