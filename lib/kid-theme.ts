// ============================================================
// 宝宝端 V3「黏土玩具」主题（对齐 prototype/index.html 设计令牌）
// 仅宝宝端使用：分类插画、配色、文案与主题辅助函数
// 后台管理的分类名称 / 顺序 / 主色由本文件驱动（见 lib/data.ts CATEGORIES），两端口径一致
// ============================================================

export interface KidCategory {
  id: string;
  name: string;
  art: string;
  /** 卡片渐变起色 */
  c1: string;
  /** 卡片渐变止色 */
  c2: string;
  /** 标题 / 胶囊文字色 */
  ink: string;
  /** 浅色底（分类头图、提示条） */
  soft: string;
  tagline: string;
  sub: string;
}

/** 首页 2×4 八格顺序：我的收藏 + 七个内容分类（对应 prototype 参考图） */
export const KID_CAT_ORDER = [
  "favorites",
  "habit",
  "emotion",
  "math",
  "language",
  "science",
  "art",
  "soothe",
] as const;

export const KID_CATS: Record<string, KidCategory> = {
  favorites: {
    id: "favorites",
    name: "我的收藏",
    art: "star",
    c1: "#FFE9A8",
    c2: "#FFD35F",
    ink: "#7A4B12",
    soft: "#FFF3CF",
    tagline: "喜欢的故事，都收在这里。",
    sub: "点一下星星，就能把喜欢的故事放进来。",
  },
  habit: {
    id: "habit",
    name: "好习惯",
    art: "bunny",
    c1: "#DFF3D2",
    c2: "#C1E7AB",
    ink: "#2F6B2F",
    soft: "#EAF6E1",
    tagline: "慢慢来，好习惯会像小树一样长大。",
    sub: "自己刷牙、穿衣、吃饭，每一件小事都算数。",
  },
  emotion: {
    id: "emotion",
    name: "心情故事",
    art: "girl",
    c1: "#FFE2EA",
    c2: "#FFC7D7",
    ink: "#9A3F5D",
    soft: "#FFEDF2",
    tagline: "每一种心情，都值得被听见。",
    sub: "开心、难过、生气、想念，都可以说出来。",
  },
  math: {
    id: "math",
    name: "数字游戏",
    art: "blocks",
    c1: "#D9EFFF",
    c2: "#BEE1FF",
    ink: "#1F5E9E",
    soft: "#E8F4FF",
    tagline: "数一数、比一比，数字真有趣。",
    sub: "把数字变成积木，一边玩一边认识它。",
  },
  language: {
    id: "language",
    name: "听听故事",
    art: "book",
    c1: "#E9DFFF",
    c2: "#D4C4FF",
    ink: "#57409B",
    soft: "#F0EAFF",
    tagline: "听一个好故事，让想象飞起来。",
    sub: "城堡、森林、音乐会，故事里什么都有。",
  },
  science: {
    id: "science",
    name: "奇妙发现",
    art: "dino",
    c1: "#D5F2EA",
    c2: "#B7E8DE",
    ink: "#1E6B66",
    soft: "#E6F7F3",
    tagline: "世界那么大，一起去发现。",
    sub: "小恐龙、雨滴、种子，都有小秘密。",
  },
  art: {
    id: "art",
    name: "唱唱画画",
    art: "palette",
    c1: "#FFE9CF",
    c2: "#FFD2A4",
    ink: "#9A5018",
    soft: "#FFF1E0",
    tagline: "唱一唱、画一画，把想象变成颜色。",
    sub: "拍拍手、涂涂色，每个宝贝都是小艺术家。",
  },
  soothe: {
    id: "soothe",
    name: "睡前放松",
    art: "moon",
    c1: "#DEE7FF",
    c2: "#C4D3FF",
    ink: "#3C4C9E",
    soft: "#EBF0FF",
    tagline: "轻轻的，慢慢安静下来。",
    sub: "月亮、云朵和摇篮曲，陪宝贝进入梦乡。",
  },
};

const FALLBACK_CAT: KidCategory = {
  id: "habit",
  name: "小故事",
  art: "star",
  c1: "#FFE9CF",
  c2: "#FFD2A4",
  ink: "#9A5018",
  soft: "#FFF1E0",
  tagline: "陪宝宝一起看个小故事。",
  sub: "慢慢看，不用急。",
};

/** 取宝宝端分类元数据（未知分类回退到柔和暖色） */
export function kidCat(id: string): KidCategory {
  return KID_CATS[id] ?? FALLBACK_CAT;
}

/** 合集归属的宝宝端分类（按合集 cat 列表取第一个命中的分类） */
export function kidCatOfCollection(
  cats: readonly string[] | undefined
): KidCategory {
  for (const id of cats ?? []) {
    if (KID_CATS[id] && id !== "favorites") return KID_CATS[id];
  }
  return FALLBACK_CAT;
}

/** 分类插画路径（public/kid/art） */
export function kidArtSrc(art: string): string {
  return `/kid/art/${art}.png`;
}

/** 总时长：约 x 小时 y 分 / n 分钟 */
export function fmtLong(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s >= 3600) {
    const h = Math.floor(s / 3600);
    const m = Math.round((s % 3600) / 60);
    return `约 ${h} 小时${m > 0 ? ` ${m} 分` : ""}`;
  }
  return `${Math.max(1, Math.round(s / 60))} 分钟`;
}

/** 节奏文案（与后台 pace 字段一致，缺省按慢节奏） */
export function paceText(pace?: string): string {
  if (pace === "极慢") return "极慢节奏";
  if (pace === "正常") return "正常节奏";
  return "慢节奏";
}

export const KID_END_META = {
  rest: {
    art: "moon",
    title: "眼睛休息时间到啦",
    desc: "看了好多有趣的故事啦！现在起来走一走、喝点水，等会儿再来玩吧。",
    btn: "好呀，回到首页",
    mini: "单次最多看一会儿，保护小眼睛",
  },
  daily: {
    art: "star",
    title: "今天看完啦",
    desc: "今天的动画时间用完啦，明天再来一起玩吧。",
    btn: "好呀，回到首页",
    mini: "今天已经好好休息啦，明天见",
  },
  done: {
    art: "palette",
    title: "这个故事看完啦",
    desc: "真棒！今天又认识了好多新朋友，明天再来听新故事吧。",
    btn: "回到首页",
    mini: "",
  },
} as const;

export type KidEndType = keyof typeof KID_END_META;
