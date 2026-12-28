package com.babyvideo.app.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// ============================================================
// 3～5 岁儿童视频 APP 统一设计规范（与 Web / Harmony 一致）
// 主蓝 #4DA8FF · 页面背景 #FFF9F0 · 主文字 #263238
// ============================================================
val BgColor = Color(0xFFFFF9F0)
val CardColor = Color(0xFFFFFFFF)
val InkColor = Color(0xFF263238)
val SubColor = Color(0xFF5B6470)
val MutedColor = Color(0xFF9AA3AF)
val LineColor = Color(0xFFECE7DD)
val FieldBg = Color(0xFFF4F7FB)

val BrandBlue = Color(0xFF4DA8FF)
val BrandBlueDeep = Color(0xFF2F80ED)
val BrandBlueSoft = Color(0xFFE8F3FF)
val SunYellow = Color(0xFFFFC93C)
val GrassGreen = Color(0xFF58C98B)
val SuccessColor = Color(0xFF34C759)
val WarnColor = Color(0xFFFFB020)
val CoralColor = Color(0xFFFF8A65)
val PurpleColor = Color(0xFF9B8CFF)
val ErrorColor = Color(0xFFFF6B6B)

val DarkStage = Color(0xFF141A21)
val DisabledBg = Color(0xFFE5E7EB)

// 旧命名兼容（避免残留引用编译失败）
val SoftOrange = BrandBlueSoft
val OrangeMain = BrandBlue
val OrangeDeep = BrandBlueDeep
val BlueMain = BrandBlue
val GreenMain = GrassGreen

fun zoneColor(zone: String): Color = when (zone) {
    "启蒙" -> Color(0xFF2E8B62)
    "探索" -> BrandBlueDeep
    else -> Color(0xFF6A5AE0)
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
            surface = Color.White,
            onSurface = InkColor,
        ),
        content = content,
    )
}
