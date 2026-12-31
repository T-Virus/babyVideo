package com.babyvideo.app.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// ============================================================
// 2～5 岁婴幼儿视频 APP 统一设计规范 V2.0（Android 端令牌 · 极简版）
// 奶油白底 #FFF9EF · 深灰绿字 #31433D · 柔和珊瑚橙主色 #F19C78
// 主按钮：珊瑚橙底配墨绿字（4.88:1）；正文 #31433D on #FFF9EF 10.02:1
// 与 Web app/globals.css、Harmony common/Theme.ets 一一对应
// ============================================================

// 中性底色
val BgColor = Color(0xFFFFF9EF)
val CardColor = Color(0xFFFFFFFF)
val FieldBg = Color(0xFFFFFDF8)
val LineColor = Color(0xFFEEE8DC)
val InkColor = Color(0xFF31433D)      // on BgColor 10.02:1
val SubColor = Color(0xFF4F625B)      // on BgColor 6.21:1
val MutedColor = Color(0xFF5F7068)    // on BgColor 5.01:1

// 主色：柔和珊瑚橙。橙底配墨绿字 4.88:1；深橙字承载浅珊瑚底文案 4.97:1
val BrandBlue = Color(0xFFF19C78)      // 历史命名保留，语义 = 主橙
val BrandBlueHover = Color(0xFFE88B63)
val BrandBlueDeep = Color(0xFF9E4F2E)  // 深橙文字/图标：on primary-soft 4.97:1
val BrandBlueSoft = Color(0xFFFFE9DC)
val BrandBlueBorder = Color(0xFFF6CFBB)
val BrandOrangeStrong = Color(0xFFE88B63) // 历史命名保留，语义 = 主橙按下态
val OnPrimary = Color(0xFF263832)         // 主按钮上的墨绿字

// 辅助浅底（大卡片图标 / 分区色块）
val MintSoft = Color(0xFFDCEFE4)
val BlueSoft = Color(0xFFDCECF7)
val YellowSoft = Color(0xFFFFEFB9)
val LilacSoft = Color(0xFFE9E1F7)
val PinkSoft = Color(0xFFF8E0E5)
val HintBg = Color(0xFFF1F5E9)

// 装饰辅助色（仅作进度/图形，不承载小字白字）
val SunYellow = Color(0xFFFFC93C)
val GrassGreen = Color(0xFF58C98B)
val CoralColor = Color(0xFFFF8A65)
val PurpleColor = Color(0xFFC9A6EE)

// 语义状态色：文字与浅底配对均 ≥4.5:1
val SuccessColor = Color(0xFF3F6B4D)
val SuccessSoft = Color(0xFFE4F1E3)
val WarnColor = Color(0xFF7A5716)
val WarnSoft = Color(0xFFFFF1CF)
val ErrorColor = Color(0xFFA8453C)
val ErrorSoft = Color(0xFFFCEEEA)

// 图标圆浅底（婴幼儿柔和马卡龙色）
val IconBlueSoft = Color(0xFFDCECF7)
val IconCreamSoft = Color(0xFFFFEFB9)
val IconMintSoft = Color(0xFFDCEFE4)
val IconPeachSoft = Color(0xFFF8E0E5)
val IconLockSoft = Color(0xFFFFE9DC)

val DarkStage = Color(0xFF141A21)
val DisabledBg = Color(0xFFEFE8DB)

// 旧命名兼容（避免残留引用编译失败）
val SoftOrange = BrandBlueSoft
val OrangeMain = BrandBlue
val OrangeDeep = BrandBlueDeep
val BlueMain = BrandBlue
val GreenMain = GrassGreen

fun zoneColor(zone: String): Color = when (zone) {
    "启蒙" -> Color(0xFF2F6B52)
    "探索" -> Color(0xFF2E6E8E)
    "成长" -> Color(0xFF8F5518)
    else -> Color(0xFF5A4CA8)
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
            onPrimary = OnPrimary,
            background = BgColor,
            onBackground = InkColor,
            surface = CardColor,
            onSurface = InkColor,
        ),
        content = content,
    )
}
