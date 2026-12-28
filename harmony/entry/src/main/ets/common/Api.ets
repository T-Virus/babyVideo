import { http } from '@kit.NetworkKit';
import {
  BootstrapData,
  BootstrapEnvelope,
  ErrorEnvelope,
  GateData,
  GateEnvelope,
  GateRequest,
  SettingsEnvelope,
  SettingsPatch,
  SettingsProfile,
  UsageEnvelope,
  UsageRequest,
  UsageResult
} from './Models';

// 双端共用的 REST 客户端：统一响应 { ok, data, error }；
// 设备身份以 X-Device-Token 为准，后台写操作需 X-Admin-Token（由授权密钥换取），X-Device-Id 仅作兼容保留

interface LoginData {
  token: string;
}

interface LoginEnvelope {
  ok: boolean;
  data?: LoginData;
  error?: string;
}

interface ParentAuthEnvelope {
  ok: boolean;
  data?: LoginData;
  error?: string;
}

export class ApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

async function send(
  url: string,
  method: http.RequestMethod,
  deviceId: string,
  body: string,
  adminToken: string = '',
  deviceToken: string = ''
): Promise<string> {
  const req: http.HttpRequest = http.createHttp();
  try {
    const headers: Record<string, string> = {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      'X-Device-Id': deviceId
    };
    if (adminToken.length > 0) {
      headers['X-Admin-Token'] = adminToken;
    }
    if (deviceToken.length > 0) {
      headers['X-Device-Token'] = deviceToken;
    }
    const options: http.HttpRequestOptions = {
      method: method,
      header: headers,
      connectTimeout: 8000,
      readTimeout: 15000
    };
    if (body.length > 0) {
      options.extraData = body;
    }
    const resp: http.HttpResponse = await req.request(url, options);
    const text: string = typeof resp.result === 'string' ? resp.result as string : '';
    if (resp.responseCode < 200 || resp.responseCode >= 300) {
      let msg: string = '请求失败 (' + resp.responseCode.toString() + ')';
      try {
        const e: ErrorEnvelope = JSON.parse(text) as ErrorEnvelope;
        if (e.error !== undefined && e.error.length > 0) {
          msg = e.error;
        }
      } catch (parseErr) {
        // 非 JSON 错误体：保留状态码提示
      }
      throw new ApiError(msg);
    }
    return text;
  } catch (e) {
    if (e instanceof ApiError) {
      throw e;
    }
    throw new ApiError('无法连接服务端，请检查地址与网络');
  } finally {
    req.destroy();
  }
}

export class BabyApi {
  static async login(base: string, key: string): Promise<string> {
    const text: string = await send(
      base + '/api/auth/login',
      http.RequestMethod.POST,
      '',
      JSON.stringify({ key: key })
    );
    const env: LoginEnvelope = JSON.parse(text) as LoginEnvelope;
    if (!env.ok || env.data === undefined) {
      throw new ApiError(env.error ?? '后台授权密钥验证失败');
    }
    return env.data.token;
  }

  /** 家长密码解锁 / 设置 / 关闭，返回家长会话令牌 */
  static async parentAuth(base: string, action: string, pin: string = ''): Promise<string> {
    const body: Record<string, string> = { action: action };
    if (pin.length > 0) {
      body.pin = pin;
    }
    const text: string = await send(
      base + '/api/parent-auth',
      http.RequestMethod.POST,
      '',
      JSON.stringify(body)
    );
    const env: ParentAuthEnvelope = JSON.parse(text) as ParentAuthEnvelope;
    if (!env.ok || env.data === undefined) {
      throw new ApiError(env.error ?? '家长密码验证失败');
    }
    return env.data.token;
  }

  static async bootstrap(base: string, deviceId: string, deviceToken: string = ''): Promise<BootstrapData> {
    const text: string = await send(base + '/api/bootstrap', http.RequestMethod.GET, deviceId, '', '', deviceToken);
    const env: BootstrapEnvelope = JSON.parse(text) as BootstrapEnvelope;
    if (!env.ok || env.data === undefined) {
      throw new ApiError(env.error ?? 'bootstrap 响应异常');
    }
    return env.data;
  }

  static async evaluateGate(
    base: string,
    deviceId: string,
    episodeId: string,
    sessionUsedSec: number,
    dayKey: string,
    deviceToken: string = ''
  ): Promise<GateData> {
    const body: GateRequest = {
      episodeId: episodeId,
      sessionUsedSec: sessionUsedSec,
      dayKey: dayKey
    };
    const text: string = await send(
      base + '/api/gate/evaluate',
      http.RequestMethod.POST,
      deviceId,
      JSON.stringify(body),
      '',
      deviceToken
    );
    const env: GateEnvelope = JSON.parse(text) as GateEnvelope;
    if (!env.ok || env.data === undefined) {
      throw new ApiError(env.error ?? '闸门判定响应异常');
    }
    return env.data;
  }

  static async reportUsage(
    base: string,
    deviceId: string,
    sec: number,
    dayKey: string,
    deviceToken: string = ''
  ): Promise<UsageResult> {
    const body: UsageRequest = { sec: sec, dayKey: dayKey };
    const text: string = await send(
      base + '/api/usage',
      http.RequestMethod.POST,
      deviceId,
      JSON.stringify(body),
      '',
      deviceToken
    );
    const env: UsageEnvelope = JSON.parse(text) as UsageEnvelope;
    if (!env.ok || env.data === undefined) {
      throw new ApiError(env.error ?? '用量上报响应异常');
    }
    return env.data;
  }

  static async patchSettings(
    base: string,
    deviceId: string,
    patch: SettingsPatch,
    adminToken: string = '',
    deviceToken: string = ''
  ): Promise<SettingsProfile> {
    // 服务端同时提供 POST 别名（鸿蒙 http 的 RequestMethod 不含 PATCH）
    const text: string = await send(
      base + '/api/settings',
      http.RequestMethod.POST,
      deviceId,
      JSON.stringify(patch),
      adminToken,
      deviceToken
    );
    const env: SettingsEnvelope = JSON.parse(text) as SettingsEnvelope;
    if (!env.ok || env.data === undefined) {
      throw new ApiError(env.error ?? '设置保存响应异常');
    }
    return env.data;
  }
}
