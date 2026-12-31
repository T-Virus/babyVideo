// ============================================================
// 《宝宝动画》内容数据模型
// 内容层级：分类 → 合集（含封面）→ 分集（含封面 / 本地文件绑定）
// cover 字段为空时使用默认封面
// ============================================================

import { ZONE_ORDER, type Zone, type Pace, type Category } from "@/lib/core";

export type { Zone, Pace };

export type Orientation = "landscape" | "portrait";

// 外链视频接入类型：
// - direct / hls：资源直链，由服务端代理后原生播放
// - page：平台/网页链接，播放时服务端解析出真实视频源后代理播放
// - embed：无法解析出直链时，使用纯净内嵌播放器（仅渲染视频区域，不带平台页面与推荐）
export type VideoKind = "local" | "direct" | "hls" | "page" | "embed";

export interface CoverSpec {
  cover: string; // 真实封面图路径；空 = 默认封面
  emoji: string; // 封面主视觉
  from: string; // 封面渐变起色
  to: string; // 封面渐变止色
}

export interface Collection extends CoverSpec {
  id: string;
  title: string;
  desc: string;
  cat: string[]; // 分类 id
  zones: Zone[]; // 适用分区
  minAge: number; // 最小月龄
  maxAge: number; // 最大月龄
  pace: Pace;
  source: string;
  playable: boolean;
  orientation?: Orientation; // 默认播放方向，缺省为横屏
}

export interface Episode extends Partial<CoverSpec> {
  id: string;
  collectionId: string;
  no: number; // 第几集
  title: string;
  duration: number; // 秒
  pace: Pace;
  playable: boolean;
  file: string; // 本地文件路径；外链分集由服务端返回 /api/video/<id>
  source: string;
  orientation?: Orientation; // 单集播放方向，优先于合集
  // 外链视频接入（与原 file 互斥）
  videoUrl?: string; // 后台填写的原始链接（直链或平台页面链接）
  videoKind?: VideoKind; // 外链类型
  videoPlatform?: string; // 平台标识：bilibili / youtube / tencent / ...
  videoEmbed?: string; // 纯净内嵌播放器地址（embed 或解析失败回退用）
  videoStream?: string; // 最近一次解析出的真实视频源地址（解析类链接的回退缓存）
}

export const PLATFORM_LABEL: Record<string, string> = {
  bilibili: "B站",
  youtube: "YouTube",
  tencent: "腾讯视频",
  youku: "优酷",
  tudou: "土豆网",
  douyin: "抖音",
  cctv: "央视网",
  xigua: "西瓜视频",
  iqiyi: "爱奇艺",
  generic: "网页视频",
};

export function platformLabel(platform?: string): string {
  if (!platform) return "外链";
  return PLATFORM_LABEL[platform] || platform;
}

export function videoKindLabel(kind?: VideoKind, platform?: string): string {
  switch (kind) {
    case "direct":
      return "视频直链";
    case "hls":
      return "HLS 流";
    case "page":
      return `平台解析 · ${platformLabel(platform)}`;
    case "embed":
      return `平台内嵌 · ${platformLabel(platform)}`;
    case "local":
      return "本地文件";
    default:
      return "外链";
  }
}

export function videoSourceText(
  ep: Pick<Episode, "videoKind" | "videoPlatform" | "videoUrl" | "file">
): string {
  if (ep.videoUrl) return `外链 · ${videoKindLabel(ep.videoKind, ep.videoPlatform)}`;
  return ep.file ? "本地媒体库" : "尚未绑定";
}

// 分类固定顺序：习惯→情绪→数理→语言→科普→艺术→安抚
// 低饱和婴幼儿马卡龙色 + 深色文字，浅底标签对比度 ≥4.5:1
export const CATEGORIES: Category[] = [
  { id: "habit", name: "习惯", emoji: "🧸", color: "#B44824" },
  { id: "emotion", name: "情绪", emoji: "😊", color: "#6654C7" },
  { id: "math", name: "数理", emoji: "🔢", color: "#A85710" },
  { id: "language", name: "语言", emoji: "🗣️", color: "#247A55" },
  { id: "science", name: "科普", emoji: "🔬", color: "#A85710" },
  { id: "art", name: "艺术", emoji: "🎨", color: "#946300" },
  { id: "soothe", name: "安抚", emoji: "🌙", color: "#5B4BC4" },
];

export { ZONE_ORDER };

export function getCategory(id: string): Category | undefined {
  return CATEGORIES.find((c) => c.id === id);
}

// 合并分集与合集的封面信息（分集可覆盖合集封面）
export function coverOf(
  collection: Collection,
  episode?: Episode
): CoverSpec {
  return {
    cover: episode?.cover || collection.cover,
    emoji: episode?.emoji || collection.emoji,
    from: episode?.from || collection.from,
    to: episode?.to || collection.to,
  };
}

export function fmtDuration(sec: number): string {
  if (sec <= 0) return "—";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s > 0 ? `${m}分${s}秒` : `${m}分钟`;
}
