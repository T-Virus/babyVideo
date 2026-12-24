// ============================================================
// 《宝宝动画》演示数据（纯前端 · 内置演示数据）
// 内容层级：分类 → 合集（含封面）→ 分集（含封面 / 本地文件绑定）
// cover 字段预留真实封面图路径，为空时使用内置演示封面
// ============================================================

import type { Zone, Pace, Category } from "@/lib/core";

export type { Zone, Pace };

export type Orientation = "landscape" | "portrait";

export interface CoverSpec {
  cover: string; // 真实封面图路径；空 = 内置演示封面
  emoji: string; // 演示封面主视觉
  from: string; // 演示封面渐变起色
  to: string; // 演示封面渐变止色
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
  file: string; // 本地文件路径，空 = 待绑定
  source: string;
  orientation?: Orientation; // 单集播放方向，优先于合集
}

// 分类固定顺序：习惯→情绪→数理→语言→科普→艺术→安抚
export const CATEGORIES: Category[] = [
  { id: "habit", name: "习惯", emoji: "🧸", color: "#ff9f43" },
  { id: "emotion", name: "情绪", emoji: "😊", color: "#f368e0" },
  { id: "math", name: "数理", emoji: "🔢", color: "#54a0ff" },
  { id: "language", name: "语言", emoji: "🗣️", color: "#1dd1a1" },
  { id: "science", name: "科普", emoji: "🔬", color: "#5f27cd" },
  { id: "art", name: "艺术", emoji: "🎨", color: "#ff6b6b" },
  { id: "soothe", name: "安抚", emoji: "🌙", color: "#341f97" },
];

export const ZONE_ORDER: Zone[] = ["启蒙", "探索", "进阶"];

function ep(
  collectionId: string,
  no: number,
  title: string,
  duration: number,
  opts: Partial<Episode> = {}
): Episode {
  const file = `/data/baby/${collectionId}/e${no}.mp4`;
  return {
    id: `${collectionId}-e${no}`,
    collectionId,
    no,
    title,
    duration,
    pace: "慢",
    playable: true,
    file,
    source: "本地媒体库",
    ...opts,
  };
}

// 合集演示数据
export const COLLECTIONS: Collection[] = [
  {
    id: "col-habit-brush",
    title: "刷牙好习惯",
    desc: "陪宝宝养成每天早晚刷牙的好习惯，跟着小牙刷一起动起来。",
    cat: ["habit"],
    zones: ["启蒙", "探索"],
    minAge: 12,
    maxAge: 60,
    pace: "慢",
    cover: "",
    emoji: "🦷",
    from: "#fff0dc",
    to: "#ffd39e",
    source: "本地媒体库",
    playable: true,
  },
  {
    id: "col-habit-sleep",
    title: "早睡早起",
    desc: "太阳下山就睡觉，天亮了起床伸懒腰，规律作息更健康。",
    cat: ["habit"],
    zones: ["探索", "进阶"],
    minAge: 24,
    maxAge: 84,
    pace: "慢",
    cover: "",
    emoji: "⏰",
    from: "#ffe9d6",
    to: "#ffc49c",
    source: "App 私有目录",
    playable: true,
  },
  {
    id: "col-emotion-know",
    title: "认识小情绪",
    desc: "开心、生气、难过都很正常，陪宝宝认识并接纳自己的情绪。",
    cat: ["emotion"],
    zones: ["启蒙", "探索"],
    minAge: 18,
    maxAge: 72,
    pace: "极慢",
    cover: "",
    emoji: "🙂",
    from: "#ffe4f5",
    to: "#ffbee4",
    source: "本地媒体库",
    playable: true,
  },
  {
    id: "col-math-train",
    title: "数数小火车",
    desc: "坐上小火车，从 1 数到 10，在旅途里认识数字。",
    cat: ["math"],
    zones: ["启蒙"],
    minAge: 24,
    maxAge: 60,
    pace: "慢",
    cover: "",
    emoji: "🚂",
    from: "#dff0ff",
    to: "#aad7ff",
    source: "本地媒体库",
    playable: true,
  },
  {
    id: "col-math-shape",
    title: "形状大冒险",
    desc: "圆形、方形、三角形，一起在生活里找找它们吧。",
    cat: ["math"],
    zones: ["探索", "进阶"],
    minAge: 36,
    maxAge: 96,
    pace: "正常",
    cover: "",
    emoji: "🔺",
    from: "#e3f6ff",
    to: "#b3e5ff",
    source: "App 私有目录",
    playable: true,
  },
  {
    id: "col-lang-animal",
    title: "动物叫一叫",
    desc: "听一听小狗、小猫和农场朋友的声音，学说第一个词。",
    cat: ["language"],
    zones: ["启蒙"],
    minAge: 12,
    maxAge: 48,
    pace: "极慢",
    cover: "",
    emoji: "🐶",
    from: "#d9fbe9",
    to: "#a2efcc",
    source: "本地媒体库",
    playable: true,
  },
  {
    id: "col-lang-abc",
    title: "字母歌",
    desc: "轻轻唱字母歌，在旋律里熟悉 A 到 L。",
    cat: ["language"],
    zones: ["启蒙", "探索"],
    minAge: 18,
    maxAge: 60,
    pace: "慢",
    cover: "",
    emoji: "🔤",
    from: "#e0fbf0",
    to: "#adf0d9",
    source: "本地媒体库",
    playable: true,
  },
  {
    id: "col-sci-weather",
    title: "天气真有趣",
    desc: "晴天、下雨、下雪，看看天空每天换了什么模样。",
    cat: ["science"],
    zones: ["探索", "进阶"],
    minAge: 36,
    maxAge: 96,
    pace: "正常",
    cover: "",
    emoji: "☀️",
    from: "#ece4ff",
    to: "#d0bfff",
    source: "App 私有目录",
    playable: true,
  },
  {
    id: "col-sci-animal",
    title: "小动物去哪儿",
    desc: "跟着候鸟和冬眠的小动物，认识季节与大自然。",
    cat: ["science"],
    zones: ["进阶"],
    minAge: 48,
    maxAge: 120,
    pace: "正常",
    cover: "",
    emoji: "🦊",
    from: "#efe6ff",
    to: "#d9c6ff",
    source: "本地媒体库",
    playable: true,
  },
  {
    id: "col-sci-space",
    title: "宇宙探秘",
    desc: "还没绑定视频，家长可在后台导入本地视频文件。",
    cat: ["science"],
    zones: ["进阶"],
    minAge: 60,
    maxAge: 144,
    pace: "正常",
    cover: "",
    emoji: "🚀",
    from: "#e8e6f2",
    to: "#d4d0e8",
    source: "尚未绑定",
    playable: false,
  },
  {
    id: "col-art-draw",
    title: "一起来画画",
    desc: "从太阳、小花到一家人，拿起蜡笔一起涂涂画画。",
    cat: ["art"],
    zones: ["启蒙", "探索"],
    minAge: 24,
    maxAge: 84,
    pace: "慢",
    cover: "",
    emoji: "🖍️",
    from: "#ffe6e6",
    to: "#ffc2c2",
    source: "本地媒体库",
    playable: true,
  },
  {
    id: "col-art-music",
    title: "音乐律动",
    desc: "拍拍手、转个圈，跟着音乐自由地扭一扭。",
    cat: ["art"],
    zones: ["启蒙", "探索", "进阶"],
    minAge: 12,
    maxAge: 96,
    pace: "慢",
    cover: "",
    emoji: "🎵",
    from: "#ffe9ed",
    to: "#ffc2cf",
    source: "本地媒体库",
    playable: true,
  },
  {
    id: "col-soothe-night",
    orientation: "portrait",
    title: "晚安摇篮曲",
    desc: "温柔的摇篮曲，陪宝宝安安静静进入梦乡。",
    cat: ["soothe"],
    zones: ["启蒙", "探索"],
    minAge: 0,
    maxAge: 72,
    pace: "极慢",
    cover: "",
    emoji: "🌛",
    from: "#e5e8ff",
    to: "#c3caff",
    source: "App 私有目录",
    playable: true,
  },
  {
    id: "col-soothe-story",
    title: "睡前小故事",
    desc: "软软的睡前故事，听完一个就乖乖睡觉吧。",
    cat: ["soothe"],
    zones: ["启蒙"],
    minAge: 0,
    maxAge: 60,
    pace: "极慢",
    cover: "",
    emoji: "📖",
    from: "#ebeaff",
    to: "#cfcbff",
    source: "本地媒体库",
    playable: true,
  },
];

// 分集演示数据
export const EPISODES: Episode[] = [
  // 刷牙好习惯
  ep("col-habit-brush", 1, "刷牙小卫士", 3 * 60, { emoji: "🦷" }),
  ep("col-habit-brush", 2, "牙刷排队啦", 2 * 60 + 30, { emoji: "💧" }),
  ep("col-habit-brush", 3, "睡前也刷牙", 2 * 60 + 45, { emoji: "🌙" }),

  // 早睡早起
  ep("col-habit-sleep", 1, "天黑啦", 3 * 60 + 30, { emoji: "🌆" }),
  ep("col-habit-sleep", 2, "早起身体好", 3 * 60 + 15, { emoji: "☀️" }),

  // 认识小情绪
  ep("col-emotion-know", 1, "开心的时候", 2 * 60 + 40, { pace: "极慢", emoji: "😄" }),
  ep("col-emotion-know", 2, "生气的小怪兽", 3 * 60 + 20, { pace: "极慢", emoji: "😤" }),
  ep("col-emotion-know", 3, "难过也没关系", 3 * 60 + 5, { pace: "极慢", emoji: "🥺" }),

  // 数数小火车
  ep("col-math-train", 1, "1 到 5", 2 * 60 + 30, { emoji: "1️⃣" }),
  ep("col-math-train", 2, "6 到 10", 2 * 60 + 40, { emoji: "🔟" }),
  ep("col-math-train", 3, "数一数水果", 2 * 60 + 50, { emoji: "🍎" }),

  // 形状大冒险
  ep("col-math-shape", 1, "圆形和方形", 5 * 60, { pace: "正常", emoji: "⭕" }),
  ep("col-math-shape", 2, "三角形朋友", 5 * 60 + 20, {
    pace: "正常",
    emoji: "🔺",
    file: "",
    playable: false,
    source: "尚未绑定",
  }),

  // 动物叫一叫
  ep("col-lang-animal", 1, "小狗小猫", 2 * 60 + 20, { pace: "极慢", emoji: "🐶" }),
  ep("col-lang-animal", 2, "农场朋友", 2 * 60 + 35, { pace: "极慢", emoji: "🐄" }),
  ep("col-lang-animal", 3, "森林里", 2 * 60 + 45, { pace: "极慢", emoji: "🐻" }),

  // 字母歌
  ep("col-lang-abc", 1, "A 到 F", 2 * 60 + 20, { emoji: "🅰️" }),
  ep("col-lang-abc", 2, "G 到 L", 2 * 60 + 30, { emoji: "🔤" }),

  // 天气真有趣
  ep("col-sci-weather", 1, "晴天", 5 * 60 + 30, { pace: "正常", emoji: "☀️" }),
  ep("col-sci-weather", 2, "下雨啦", 5 * 60 + 10, { pace: "正常", emoji: "🌧️" }),
  ep("col-sci-weather", 3, "下雪了", 5 * 60 + 40, { pace: "正常", emoji: "❄️" }),

  // 小动物去哪儿
  ep("col-sci-animal", 1, "大迁徙", 7 * 60, { pace: "正常", emoji: "🕊️" }),
  ep("col-sci-animal", 2, "冬眠啦", 6 * 60 + 40, {
    pace: "正常",
    emoji: "❄️",
    file: "",
    playable: false,
    source: "尚未绑定",
  }),

  // 一起来画画
  ep("col-art-draw", 1, "画太阳", 3 * 60 + 50, { emoji: "🌞" }),
  ep("col-art-draw", 2, "画小花", 4 * 60, { emoji: "🌼" }),
  ep("col-art-draw", 3, "画家人", 4 * 60 + 10, { emoji: "👨‍👩‍👧" }),

  // 音乐律动
  ep("col-art-music", 1, "拍手歌", 3 * 60, { emoji: "👏" }),
  ep("col-art-music", 2, "跳舞吧", 3 * 60 + 15, { emoji: "💃" }),

  // 晚安摇篮曲
  ep("col-soothe-night", 1, "月亮出来了", 6 * 60, { pace: "极慢", emoji: "🌙" }),
  ep("col-soothe-night", 2, "星星眨眼", 5 * 60 + 50, { pace: "极慢", emoji: "⭐" }),
  ep("col-soothe-night", 3, "好好睡", 6 * 60 + 20, { pace: "极慢", emoji: "💤" }),

  // 睡前小故事
  ep("col-soothe-story", 1, "小兔子的胡萝卜", 8 * 60, { pace: "极慢", emoji: "🐰" }),
  ep("col-soothe-story", 2, "云朵旅行", 7 * 60 + 30, {
    pace: "极慢",
    emoji: "☁️",
    file: "",
    playable: false,
    source: "尚未绑定",
  }),
];

// ---------- 查询工具 ----------
export function getCategory(id: string): Category | undefined {
  return CATEGORIES.find((c) => c.id === id);
}

export function getCollection(id: string): Collection | undefined {
  return COLLECTIONS.find((c) => c.id === id);
}

export function getEpisode(id: string): Episode | undefined {
  return EPISODES.find((e) => e.id === id);
}

export function episodesOf(collectionId: string): Episode[] {
  return EPISODES.filter((e) => e.collectionId === collectionId).sort(
    (a, b) => a.no - b.no
  );
}

export function collectionsByCategory(catId: string): Collection[] {
  return COLLECTIONS.filter((c) => c.cat.includes(catId));
}

export function boundCountOf(collectionId: string): number {
  return episodesOf(collectionId).filter((e) => e.file && e.playable).length;
}

export function totalDurationOf(collectionId: string): number {
  return episodesOf(collectionId).reduce((s, e) => s + e.duration, 0);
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
