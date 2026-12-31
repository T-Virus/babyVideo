package com.babyvideo.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.babyvideo.app.BabyViewModel

// ============================================================
// 封面比例与封面渲染（家长中心 SettingsScreen 使用）
// 与 Web 端 components/Cover.tsx 保持一致交互
// ============================================================

fun coverRatio(orientation: String?): Float =
    if (orientation == "portrait") 9f / 16f else 16f / 9f

/** 与 Web Cover 组件统一的封面渲染：按播放方向取 9:16 / 16:9，保留原图 */
@Composable
fun CoverImage(
    vm: BabyViewModel,
    cover: String,
    emoji: String,
    from: String,
    to: String,
    orientation: String?,
    modifier: Modifier = Modifier,
    emojiSp: Int = 42,
    radius: Dp = 20.dp,
    contentScale: ContentScale = ContentScale.Crop,
    fixedHeight: Dp? = null,
    fillHeight: Boolean = false,
    fallbackCover: String = "",
) {
    // 回退链：分集封面 → 合集封面 → 默认渐变 + 主视觉
    val covers = remember(cover, fallbackCover) {
        listOf(cover, fallbackCover).filter { it.isNotEmpty() }.distinct()
    }
    var failed by remember(cover, fallbackCover) { mutableStateOf(0) }
    val activeCover = covers.getOrNull(failed).orEmpty()
    val cFrom = parseColorSafe(from, Color(0xFFFFEFB9))
    val cTo = parseColorSafe(to, Color(0xFFF6CFBB))
    val sized = when {
        fillHeight -> modifier.fillMaxSize()
        fixedHeight != null -> modifier.height(fixedHeight)
        else -> modifier.aspectRatio(coverRatio(orientation))
    }
    Box(
        sized.clip(RoundedCornerShape(radius))
    ) {
        Box(Modifier.matchParentSize().background(Brush.linearGradient(listOf(cFrom, cTo))))
        Box(
            Modifier
                .size(72.dp)
                .align(Alignment.BottomStart)
                .background(Color.White.copy(alpha = 0.28f), CircleShape)
        )
        Box(
            Modifier
                .size(56.dp)
                .align(Alignment.TopEnd)
                .background(Color.White.copy(alpha = 0.24f), CircleShape)
        )
        if (activeCover.isNotEmpty()) {
            AsyncImage(
                model = vm.absoluteUrl(activeCover),
                contentDescription = null,
                contentScale = contentScale,
                modifier = Modifier.matchParentSize(),
                onError = { failed = (failed + 1).coerceAtMost(covers.size) }
            )
        } else {
            Text(
                emoji.ifEmpty { "🎬" },
                fontSize = emojiSp.sp,
                modifier = Modifier.align(Alignment.Center)
            )
        }
    }
}
