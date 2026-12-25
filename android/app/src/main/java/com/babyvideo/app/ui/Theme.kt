package com.babyvideo.app.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val BgColor = Color(0xFFFDF7EF)
val InkColor = Color(0xFF2D2A26)
val SubColor = Color(0xFF9A9388)
val SoftOrange = Color(0xFFFFF3E4)
val OrangeMain = Color(0xFFFF9F43)
val OrangeDeep = Color(0xFFFF7F2A)
val BlueMain = Color(0xFF54A0FF)
val GreenMain = Color(0xFF1DD1A1)
val DarkStage = Color(0xFF17130F)

fun zoneColor(zone: String): Color = when (zone) {
    "启蒙" -> GreenMain
    "探索" -> OrangeMain
    else -> BlueMain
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
            primary = OrangeMain,
            onPrimary = Color.White,
            background = BgColor,
            onBackground = InkColor,
            surface = Color.White,
            onSurface = InkColor,
        ),
        content = content,
    )
}
