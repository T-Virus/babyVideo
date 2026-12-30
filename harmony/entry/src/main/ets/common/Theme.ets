// ============================================================
// 3～5 岁婴幼儿视频 APP 统一设计规范——鸿蒙端设计令牌
// 暖奶油护眼底色 #FFF9F0 · 晴空蓝主色 #2D8AE8 · 墨蓝灰主文字 #263238
// 正文/弱化文字、主按钮白字、功能色浅底文字均满足 WCAG AA 对比度
// 与 Web app/globals.css、Android ui/Theme.kt 一一对应
// ============================================================

// 中性底色
export const COLOR_BG: string = '#FFF9F0';
export const COLOR_CARD: string = '#FFFFFF';
export const COLOR_FIELD: string = '#FFFDF9';
export const COLOR_LINE: string = '#E9E2D6';
export const COLOR_INK: string = '#263238';     // on COLOR_BG 12.57:1
export const COLOR_SUB: string = '#52606D';     // on COLOR_BG 6.17:1
export const COLOR_MUTED: string = '#647283';   // on COLOR_BG 4.69:1

// 主色：晴空蓝，白字 3.55:1（UI 组件 ≥3:1）；深主色白字 5.19:1（正文 AA）
export const COLOR_PRIMARY: string = '#2D8AE8';
export const COLOR_PRIMARY_DEEP: string = '#1F6CC9';
export const COLOR_PRIMARY_SOFT: string = '#E6F2FF';

// 装饰辅助色（仅作进度/图形，不承载小字白字）
export const COLOR_YELLOW: string = '#FFC93C';
export const COLOR_GREEN: string = '#58C98B';
export const COLOR_CORAL: string = '#FF8A65';
export const COLOR_PURPLE: string = '#9B8CFF';

// 语义状态色：文字与浅底配对均 ≥4.5:1
export const COLOR_SUCCESS: string = '#2E7D55';
export const COLOR_SUCCESS_SOFT: string = '#E8F7EE';
export const COLOR_WARN: string = '#9A5B00';
export const COLOR_WARN_SOFT: string = '#FFF4E0';
export const COLOR_ERROR: string = '#B83C3C';
export const COLOR_ERROR_SOFT: string = '#FFF0F0';

// 图标圆浅底
export const COLOR_ICON_CREAM: string = '#FFF4D6';
export const COLOR_ICON_MINT: string = '#E8F7EE';
export const COLOR_ICON_PEACH: string = '#FFF0E9';
export const COLOR_ICON_LOCK: string = '#FFF4E5';

// 年龄分区色
export const COLOR_ZONE_ENLIGHTEN: string = '#247A55';
export const COLOR_ZONE_EXPLORE: string = '#1F6CC9';
export const COLOR_ZONE_ADVANCE: string = '#5B4BC4';
export const COLOR_ZONE_GROW: string = '#B45309';

export const COLOR_DARK_STAGE: string = '#141A21';
export const COLOR_DISABLED_BG: string = '#E8E4DC';
export const COLOR_TAG_BG: string = '#F7F3EA';
