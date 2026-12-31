package com.babyvideo.app.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// ============================================================
// 2～5 岁婴幼儿视频 APP 统一设计规范 V2.0（Android 端令牌 · 极简版）
// 奶油白底 #FFF9EF · 深灰绿字 #31433D · 柔和珊瑚橙主色 #F19C78
// 主按钮：珊瑚橙底配墨绿字（4.88:1）；正文 #31433D on #FFF9EF 10.02:1
// 宝宝端页面已迁移到 KpUi.kt 的原型令牌，此处供家长中心/更新弹窗使用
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
val BrandBlueDeep = Color(0xFF9E4F2E)  // 深橙文字/图标：on primary-soft 4.97:1
val BrandBlueSoft = Color(0xFFFFE9DC)
val OnPrimary = Color(0xFF263832)      // 主按钮上的墨绿字

// 辅助浅底（大卡片图标 / 分区色块）
val MintSoft = Color(0xFFDCEFE4)
val BlueSoft = Color(0xFFDCECF7)
val YellowSoft = Color(0xFFFFEFB9)
val LilacSoft = Color(0xFFE9E1F7)
val HintBg = Color(0xFFF1F5E9)

// 语义状态色：文字与浅底配对均 ≥4.5:1
val SuccessColor = Color(0xFF3F6B4D)
val SuccessSoft = Color(0xFFE4F1E3)
val ErrorColor = Color(0xFFA8453C)
val ErrorSoft = Color(0xFFFCEEEA)

val DisabledBg = Color(0xFFEFE8DB)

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
