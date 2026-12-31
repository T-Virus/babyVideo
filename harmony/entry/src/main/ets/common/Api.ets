import { http } from '@kit.NetworkKit';
import {
  AppUpdateInfo,
  BootstrapData,
  BootstrapEnvelope,
  ErrorEnvelope,
  FavoritesData,
  FavoritesEnvelope,
  GateData,
  GateEnvelope,
  GateRequest,
  PlaybackManifest,
  PlaybackManifestEnvelope,
  ProgressSyncData,
  ProgressSyncEnvelope,
  ProgressSyncItem,
  SettingsEnvelope,
  SettingsPatch,
  SettingsProfile,
  UsageEnvelope,
  UsageRequest,
  UsageResult
} from './Models';

// 双端共用的 REST 客户端：统一响应 { ok, data, error }；
// 全部终端共享家庭额度，后台写操作需 X-Admin-Token（由授权密钥换取），家长中心门禁用 X-Parent-Token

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

interface ParentAuthBody {
  action: string;
  pin?: string;
  newPin?: string;
  adminKey?: string;
}

export interface ParentAuthStatus {
  configured: boolean;
  authenticated: boolean;
  lockedSec: number;
}

interface ParentAuthStatusEnvelope {
  ok: boolean;
  data?: ParentAuthStatus;
  error?: string;
}

interface UpdateEnvelope {
  ok: boolean;
  data?: AppUpdateInfo;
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
  body: string,
  adminToken: string = '',
  parentToken: string = ''
): Promise<string> {
  const req: http.HttpRequest = http.createHttp();
  try {
    const headers: Record<string, string> = {
      'Accept': 'application/json',
      'Content-Type': 'application/json'
    };
    if (adminToken.length > 0) {
      headers['X-Admin-Token'] = adminToken;
    }
    if (parentToken.length > 0) {
      headers['X-Parent-Token'] = parentToken;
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
      JSON.stringify({ key: key })
    );
    const env: LoginEnvelope = JSON.parse(text) as LoginEnvelope;
    if (!env.ok || env.data === undefined) {
      throw new ApiError(env.error ?? '后台授权密钥验证失败');
    }
    return env.data.token;
  }

  /** 家长中心访问密码门禁状态 */
  static async parentAuthStatus(base: string, parentToken: string = ''): Promise<ParentAuthStatus> {
    const text: string = await send(
      base + '/api/parent-auth',
      http.RequestMethod.GET,
      '',
      '',
      parentToken
    );
    const env: ParentAuthStatusEnvelope = JSON.parse(text) as ParentAuthStatusEnvelope;
    if (!env.ok || env.data === undefined) {
      throw new ApiError(env.error ?? '门禁状态获取失败');
    }
    return env.data;
  }

  /** 访问密码设置 / 解锁 / 修改 / 凭后台授权密钥重设，返回家长门禁令牌 */
  static async parentAuth(
    base: string,
    action: string,
    pin: string = '',
    newPin: string = '',
    adminKey: string = ''
  ): Promise<string> {
    const body: ParentAuthBody = { action: action };
    if (pin.length > 0) {
      body.pin = pin;
    }
    if (newPin.length > 0) {
      body.newPin = newPin;
    }
    if (adminKey.length > 0) {
      body.adminKey = adminKey;
    }
    const text: string = await send(
      base + '/api/parent-auth',
      http.RequestMethod.POST,
      JSON.stringify(body)
    );
    const env: ParentAuthEnvelope = JSON.parse(text) as ParentAuthEnvelope;
    if (!env.ok || env.data === undefined) {
      throw new ApiError(env.error ?? '访问密码操作失败');
    }
    return env.data.token;
  }

  static async bootstrap(base: string): Promise<BootstrapData> {
    const text: string = await send(base + '/api/bootstrap', http.RequestMethod.GET, '');
    const env: BootstrapEnvelope = JSON.parse(text) as BootstrapEnvelope;
    if (!env.ok || env.data === undefined) {
      throw new ApiError(env.error ?? 'bootstrap 响应异常');
    }
    return env.data;
  }

  static async evaluateGate(
    base: string,
    episodeId: string,
    sessionUsedSec: number,
    dayKey: string
  ): Promise<GateData> {
    const body: GateRequest = {
      episodeId: episodeId,
      sessionUsedSec: sessionUsedSec,
      dayKey: dayKey
    };
    const text: string = await send(
      base + '/api/gate/evaluate',
      http.RequestMethod.POST,
      JSON.stringify(body)
    );
    const env: GateEnvelope = JSON.parse(text) as GateEnvelope;
    if (!env.ok || env.data === undefined) {
      throw new ApiError(env.error ?? '闸门判定响应异常');
    }
    return env.data;
  }

  static async reportUsage(
    base: string,
    sec: number,
    dayKey: string
  ): Promise<UsageResult> {
    const body: UsageRequest = { sec: sec, dayKey: dayKey };
    const text: string = await send(
      base + '/api/usage',
      http.RequestMethod.POST,
      JSON.stringify(body)
    );
    const env: UsageEnvelope = JSON.parse(text) as UsageEnvelope;
    if (!env.ok || env.data === undefined) {
      throw new ApiError(env.error ?? '用量上报响应异常');
    }
    return env.data;
  }

  static async patchSettings(
    base: string,
    patch: SettingsPatch,
    adminToken: string = ''
  ): Promise<SettingsProfile> {
    // 服务端同时提供 POST 别名（鸿蒙 http 的 RequestMethod 不含 PATCH）
    const text: string = await send(
      base + '/api/settings',
      http.RequestMethod.POST,
      JSON.stringify(patch),
      adminToken
    );
    const env: SettingsEnvelope = JSON.parse(text) as SettingsEnvelope;
    if (!env.ok || env.data === undefined) {
      throw new ApiError(env.error ?? '设置保存响应异常');
    }
    return env.data;
  }

  /** 首启免授权设置生日（仅首次允许，无需后台授权密钥） */
  static async firstTimeSetup(base: string, birthday: string): Promise<SettingsProfile> {
    const text: string = await send(
      base + '/api/setup',
      http.RequestMethod.POST,
      JSON.stringify({ birthday: birthday })
    );
    const env: SettingsEnvelope = JSON.parse(text) as SettingsEnvelope;
    if (!env.ok || env.data === undefined) {
      throw new ApiError(env.error ?? '生日保存响应异常');
    }
    return env.data;
  }

  /** 统一播放源清单：三端共用同一份清晰度档位 */
  static async playbackManifest(base: string, episodeId: string): Promise<PlaybackManifest> {
    const text: string = await send(
      base + '/api/video/manifest/' + encodeURIComponent(episodeId),
      http.RequestMethod.GET,
      ''
    );
    const env: PlaybackManifestEnvelope = JSON.parse(text) as PlaybackManifestEnvelope;
    if (!env.ok || env.data === undefined) {
      throw new ApiError(env.error ?? '播放清单响应异常');
    }
    return env.data;
  }

  /** 上传本机观看进度并按 updatedAt 合并云端记录 */
  static async syncProgress(
    base: string,
    entries: ProgressSyncItem[]
  ): Promise<ProgressSyncData> {
    const text: string = await send(
      base + '/api/me/progress',
      http.RequestMethod.POST,
      JSON.stringify({ entries: entries })
    );
    const env: ProgressSyncEnvelope = JSON.parse(text) as ProgressSyncEnvelope;
    if (!env.ok || env.data === undefined) {
      throw new ApiError(env.error ?? '进度同步响应异常');
    }
    return env.data;
  }

  /** 收藏 / 取消收藏合集，返回最新收藏列表 */
  static async setFavorite(
    base: string,
    collectionId: string,
    favorited: boolean
  ): Promise<FavoritesData> {
    const text: string = await send(
      base + '/api/me/favorites',
      http.RequestMethod.POST,
      JSON.stringify({ collectionId: collectionId, favorited: favorited })
    );
    const env: FavoritesEnvelope = JSON.parse(text) as FavoritesEnvelope;
    if (!env.ok || env.data === undefined) {
      throw new ApiError(env.error ?? '收藏响应异常');
    }
    return env.data;
  }

  /** 在线更新检查：/api/app/version?platform=harmony&versionCode=<当前版本号> */
  static async checkUpdate(base: string, platform: string, versionCode: number): Promise<AppUpdateInfo> {
    const url: string = base + '/api/app/version?platform=' + platform + '&versionCode=' + versionCode.toString();
    const text: string = await send(url, http.RequestMethod.GET, '');
    const env: UpdateEnvelope = JSON.parse(text) as UpdateEnvelope;
    if (!env.ok || env.data === undefined) {
      throw new ApiError(env.error ?? '检查更新响应异常');
    }
    return env.data;
  }
}
