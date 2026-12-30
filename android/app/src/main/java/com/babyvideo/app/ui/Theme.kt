package com.babyvideo.app.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// ============================================================
// 3～5 岁婴幼儿视频 APP 统一设计规范（Android 端令牌）
// 暖奶油护眼底色 #FFF9F0 · 晴空蓝主色 #2D8AE8 · 墨蓝灰主文字 #263238
// 正文/弱化文字、主按钮白字、功能色浅底文字均满足 WCAG AA 对比度
// 与 Web app/globals.css、Harmony common/Theme.ets 一一对应
// ============================================================

// 中性底色
val BgColor = Color(0xFFFFF9F0)
val CardColor = Color(0xFFFFFFFF)
val FieldBg = Color(0xFFFFFDF9)
val LineColor = Color(0xFFE9E2D6)
val InkColor = Color(0xFF263238)      // on BgColor 12.57:1
val SubColor = Color(0xFF52606D)      // on BgColor 6.17:1
val MutedColor = Color(0xFF647283)    // on BgColor 4.69:1

// 主色：晴空蓝，白字 3.55:1（UI 组件 ≥3:1）；深主色白字 5.19:1（正文 AA）
val BrandBlue = Color(0xFF2D8AE8)
val BrandBlueDeep = Color(0xFF1F6CC9)
val BrandBlueSoft = Color(0xFFE6F2FF)

// 装饰辅助色（仅作进度/图形，不承载小字白字）
val SunYellow = Color(0xFFFFC93C)
val GrassGreen = Color(0xFF58C98B)
val CoralColor = Color(0xFFFF8A65)
val PurpleColor = Color(0xFF9B8CFF)

// 语义状态色：文字与浅底配对均 ≥4.5:1
val SuccessColor = Color(0xFF2E7D55)
val SuccessSoft = Color(0xFFE8F7EE)
val WarnColor = Color(0xFF9A5B00)
val WarnSoft = Color(0xFFFFF4E0)
val ErrorColor = Color(0xFFB83C3C)
val ErrorSoft = Color(0xFFFFF0F0)

// 图标圆浅底（婴幼儿柔和马卡龙色）
val IconBlueSoft = Color(0xFFE6F2FF)
val IconCreamSoft = Color(0xFFFFF4D6)
val IconMintSoft = Color(0xFFE8F7EE)
val IconPeachSoft = Color(0xFFFFF0E9)
val IconLockSoft = Color(0xFFFFF4E5)

val DarkStage = Color(0xFF141A21)
val DisabledBg = Color(0xFFE8E4DC)

// 旧命名兼容（避免残留引用编译失败）
val SoftOrange = BrandBlueSoft
val OrangeMain = BrandBlue
val OrangeDeep = BrandBlueDeep
val BlueMain = BrandBlue
val GreenMain = GrassGreen

fun zoneColor(zone: String): Color = when (zone) {
    "启蒙" -> Color(0xFF247A55)
    "探索" -> BrandBlueDeep
    "成长" -> Color(0xFFB45309)
    else -> Color(0xFF5B4BC4)
}

fun parseColorSafe(hex: String, fallback: Color): Color {
    if (hex.isBlank()) return fallback
    return try {
        Color(android.graphics.Color.parseColor(hex))
    } catch (e: Exception) {
        fallback
    }
}

@Composable
fun BabyTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = lightColorScheme(
            primary = BrandBlue,
            onPrimary = Color.White,
            background = BgColor,
            onBackground = InkColor,
            surface = CardColor,
            onSurface = InkColor,
        ),
        content = content,
    )
}
