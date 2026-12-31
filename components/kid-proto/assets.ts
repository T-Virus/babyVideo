// 原型素材与首页坐标常量（与 prototype/app.js 完全一致）

export const ART = (name: string) => `/kid/art/${name}.png`;

/** 首页第 1 页参考图上的精确热区（1536×1024 逻辑坐标） */
export const TILE_RECTS = [
  { left: 34, top: 300, w: 378, h: 312 },
  { left: 430, top: 300, w: 348, h: 312 },
  { left: 790, top: 300, w: 348, h: 312 },
  { left: 1150, top: 300, w: 346, h: 312 },
  { left: 34, top: 630, w: 378, h: 318 },
  { left: 430, top: 630, w: 348, h: 318 },
  { left: 790, top: 630, w: 348, h: 318 },
  { left: 1150, top: 630, w: 346, h: 318 },
];

export const DOT_X = [730, 771, 812];
export const DOT_Y = 975;
export const PANEL_TOP = 282;

export const HOME_PAGES: Record<number, string> = { 1: "分类", 2: "接着看", 3: "我的收藏" };

export const HOME_HOT = [
  { cat: "favorites", label: "我的收藏" },
  { cat: "habit", label: "好习惯" },
  { cat: "emotion", label: "心情故事" },
  { cat: "math", label: "数字游戏" },
  { cat: "language", label: "听听故事" },
  { cat: "science", label: "奇妙发现" },
  { cat: "art", label: "唱唱画画" },
  { cat: "soothe", label: "睡前放松" },
];
