package com.babyvideo.app.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// ============================================================
// 2～5 岁婴幼儿视频 APP 统一设计规范 V2.0（Android 端令牌）
// Premium Kids Entertainment：暖奶油底 #FFFCF6 · 蜜橙主色 #FFB879 · 暖棕文字 #51483F
// 正文/弱化文字 ≥4.5:1，主按钮墨棕字 5.27:1，深橙底白字 3.90:1（UI 组件 ≥3:1）
// 与 Web app/globals.css、Harmony common/Theme.ets 一一对应
// ============================================================

// 中性底色
val BgColor = Color(0xFFFFFCF6)
val CardColor = Color(0xFFFFFFFF)
val FieldBg = Color(0xFFFFFDF8)
val LineColor = Color(0xFFF0E9DF)
val InkColor = Color(0xFF51483F)      // on BgColor 8.73:1
val SubColor = Color(0xFF6B5E52)      // on BgColor 6.12:1
val MutedColor = Color(0xFF7E7163)    // on BgColor 4.63:1（规范 #968B80 仅装饰用）

// 主色：蜜橙。浅橙底配墨棕字 5.27:1；深橙底配白字 3.90:1（UI 组件 ≥3:1）
val BrandBlue = Color(0xFFFFB879)      // 历史命名保留，语义 = 主橙
val BrandBlueDeep = Color(0xFFA85710)  // 深橙文字/图标：on bg 5.08:1、on soft 4.69:1
val BrandBlueSoft = Color(0xFFFFF1E0)
val BrandOrangeStrong = Color(0xFFC9660F) // 深橙填充 + 白字 3.90:1

// 装饰辅助色（仅作进度/图形，不承载小字白字）
val SunYellow = Color(0xFFFFC93C)
val GrassGreen = Color(0xFF58C98B)
val CoralColor = Color(0xFFFF8A65)
val PurpleColor = Color(0xFFC9A6EE)

// 语义状态色：文字与浅底配对均 ≥4.5:1
val SuccessColor = Color(0xFF4F7A2E)
val SuccessSoft = Color(0xFFEEF6E3)
val WarnColor = Color(0xFF9A5B00)
val WarnSoft = Color(0xFFFFF4E0)
val ErrorColor = Color(0xFFB0483D)
val ErrorSoft = Color(0xFFFBEFEA)

// 图标圆浅底（婴幼儿柔和马卡龙色）
val IconBlueSoft = Color(0xFFFFF1E0)
val IconCreamSoft = Color(0xFFFFF4D6)
val IconMintSoft = Color(0xFFEEF6E3)
val IconPeachSoft = Color(0xFFFFF0E9)
val IconLockSoft = Color(0xFFFFF4E5)

val DarkStage = Color(0xFF141A21)
val DisabledBg = Color(0xFFEDE4D8)

// 旧命名兼容（避免残留引用编译失败）
val SoftOrange = BrandBlueSoft
val OrangeMain = BrandBlue
val OrangeDeep = BrandBlueDeep
val BlueMain = BrandBlue
val GreenMain = GrassGreen

fun zoneColor(zone: String): Color = when (zone) {
    "启蒙" -> Color(0xFF247A55)
    "探索" -> Color(0xFF2F7BA8)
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
            onPrimary = InkColor,
            background = BgColor,
            onBackground = InkColor,
            surface = CardColor,
            onSurface = InkColor,
        ),
        content = content,
    )
}
