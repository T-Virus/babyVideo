// ============================================================
// 2～5 岁婴幼儿视频 APP 统一设计规范 V2.0——鸿蒙端设计令牌（极简版）
// 奶油白底 #FFF9EF · 深灰绿字 #31433D · 柔和珊瑚橙主色 #F19C78
// 主按钮：珊瑚橙底配墨绿字（4.88:1）；正文 #31433D on #FFF9EF 10.02:1
// 与 Web app/globals.css、Android ui/Theme.kt 一一对应
// ============================================================

// 中性底色
export const COLOR_BG: string = '#FFF9EF';
export const COLOR_CARD: string = '#FFFFFF';
export const COLOR_FIELD: string = '#FFFDF8';
export const COLOR_LINE: string = '#EEE8DC';
export const COLOR_INK: string = '#31433D';     // on COLOR_BG 10.02:1
export const COLOR_SUB: string = '#4F625B';     // on COLOR_BG 6.21:1
export const COLOR_MUTED: string = '#5F7068';   // on COLOR_BG 5.01:1

// 主色：柔和珊瑚橙。橙底配墨绿字 4.88:1；深橙字承载浅珊瑚底文案 4.97:1
export const COLOR_PRIMARY: string = '#F19C78';
export const COLOR_PRIMARY_HOVER: string = '#E88B63';
export const COLOR_PRIMARY_DEEP: string = '#9E4F2E';
export const COLOR_PRIMARY_STRONG: string = '#E88B63';
export const COLOR_PRIMARY_SOFT: string = '#FFE9DC';
export const COLOR_PRIMARY_BORDER: string = '#F6CFBB';
export const COLOR_ON_PRIMARY: string = '#263832';

// 辅助浅底（大卡片图标 / 分区色块）
export const COLOR_MINT_SOFT: string = '#DCEFE4';
export const COLOR_BLUE_SOFT: string = '#DCECF7';
export const COLOR_YELLOW_SOFT: string = '#FFEFB9';
export const COLOR_LILAC_SOFT: string = '#E9E1F7';
export const COLOR_PINK_SOFT: string = '#F8E0E5';
export const COLOR_HINT_BG: string = '#F1F5E9';

// 装饰辅助色（仅作进度/图形，不承载小字白字）
export const COLOR_YELLOW: string = '#FFC93C';
export const COLOR_GREEN: string = '#58C98B';
export const COLOR_CORAL: string = '#FF8A65';
export const COLOR_PURPLE: string = '#C9A6EE';

// 语义状态色：文字与浅底配对均 ≥4.5:1
export const COLOR_SUCCESS: string = '#3F6B4D';
export const COLOR_SUCCESS_SOFT: string = '#E4F1E3';
export const COLOR_WARN: string = '#7A5716';
export const COLOR_WARN_SOFT: string = '#FFF1CF';
export const COLOR_ERROR: string = '#A8453C';
export const COLOR_ERROR_SOFT: string = '#FCEEEA';

// 图标圆浅底
export const COLOR_ICON_CREAM: string = '#FFEFB9';
export const COLOR_ICON_MINT: string = '#DCEFE4';
export const COLOR_ICON_PEACH: string = '#F8E0E5';
export const COLOR_ICON_LOCK: string = '#FFE9DC';

// 年龄分区色
export const COLOR_ZONE_ENLIGHTEN: string = '#2F6B52';
export const COLOR_ZONE_EXPLORE: string = '#2E6E8E';
export const COLOR_ZONE_ADVANCE: string = '#5A4CA8';
export const COLOR_ZONE_GROW: string = '#8F5518';

export const COLOR_DARK_STAGE: string = '#141A21';
export const COLOR_DISABLED_BG: string = '#EFE8DB';
export const COLOR_TAG_BG: string = '#F1F5E9';

// ============================================================
// 宝宝端 V3「黏土玩具」主题（对齐 prototype/index.html 与 Web .kd-* / Android KidV3.kt）
// 仅宝宝端页面使用；家长中心 SettingsView 继续使用上方 V2 令牌
// ============================================================
export const K3_INK_STRONG: string = '#472812';
export const K3_INK: string = '#5B3720';
export const K3_INK_SOFT: string = '#7A5A3E';
export const K3_INK_MUTED: string = '#A08A72';
export const K3_CORAL: string = '#FF9166';
export const K3_CORAL_LIGHT: string = '#FFB184';
export const K3_CORAL_DEEP: string = '#D66642';
export const K3_ON_CTA: string = '#3F1F0E';
export const K3_SKY_TOP: string = '#B8E7FC';
export const K3_SKY_MID: string = '#DDF4FF';
export const K3_SKY_LOW: string = '#FFF4E2';
export const K3_PAPER_TOP: string = '#FFFCF5';
export const K3_PAPER_BOTTOM: string = '#FFF9F0';
export const K3_PAPER_CARD: string = '#FFFDF7';
export const K3_CREAM: string = '#FFF4E1';
export const K3_CREAM_LINE: string = '#E7D6BE';
export const K3_SUN: string = '#FFD54A';
export const K3_EDGE_WARM: string = '#26825A2D';
export const K3_EDGE_SOFT: string = '#1F8A6034';

// ============================================================
// 宝宝端原型主题（严格对齐 Web app/kid-proto.css、Android ui/KpUi.kt）
// 天空蓝 + 奶油纸面 + 深棕墨色 + 暖阳黄 + 珊瑚橙，仅宝宝端页面使用
// ============================================================
export const KP_SKY_TOP: string = '#B8E7FC';
export const KP_SKY_MID: string = '#DDF4FF';
export const KP_SKY_LOW: string = '#FFF4E2';
export const KP_PAPER: string = '#FFFCF5';
export const KP_PAPER_WARM: string = '#FFF8EC';
export const KP_CREAM: string = '#FFF9EE';
export const KP_INK: string = '#5B3720';
export const KP_INK_STRONG: string = '#472812';
export const KP_INK_SOFT: string = '#7B5B45';
export const KP_INK_MUTED: string = '#9A7E69';
export const KP_SUN: string = '#FFD54A';
export const KP_SUN_DEEP: string = '#F3B01F';
export const KP_SUN_SOFT: string = '#FFF1B8';
export const KP_CORAL: string = '#FF9166';
export const KP_CORAL_DEEP: string = '#E96F49';
export const KP_CORAL_SOFT: string = '#FFE0CF';
export const KP_LEAF: string = '#7CC96A';
export const KP_BLUE: string = '#8FD3FF';
export const KP_BLUE_SOFT: string = '#DDF1FF';
