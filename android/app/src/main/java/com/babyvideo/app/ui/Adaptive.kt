package com.babyvideo.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.babyvideo.app.BabyViewModel

// ============================================================
// 全端统一自适应工具：手机 / 平板 / 大屏、横竖屏、空态与封面比例
// 与 Web 端 (app/page.tsx、components/Cover.tsx) 保持一致交互
// ============================================================

enum class ScreenClass { Compact, Medium, Expanded }

@Composable
fun screenClass(): ScreenClass = when {
    LocalConfiguration.current.screenWidthDp >= 840 -> ScreenClass.Expanded
    LocalConfiguration.current.screenWidthDp >= 600 -> ScreenClass.Medium
    else -> ScreenClass.Compact
}

@Composable
fun adaptiveColumns(): Int = when {
    LocalConfiguration.current.screenWidthDp >= 1200 -> 5
    LocalConfiguration.current.screenWidthDp >= 900 -> 4
    LocalConfiguration.current.screenWidthDp >= 600 -> 3
    else -> 2
}

fun coverRatio(orientation: String?): Float =
    if (orientation == "portrait") 9f / 16f else 16f / 9f

fun orientationName(orientation: String?): String =
    if (orientation == "portrait") "竖屏 9:16" else "横屏 16:9"

/** 统一卡片：24 圆角 + 柔和阴影 + 白底 */
fun Modifier.kidCard(radius: Dp = 24.dp): Modifier =
    this.shadow(4.dp, RoundedCornerShape(radius), clip = false)
        .clip(RoundedCornerShape(radius))
        .background(Color.White)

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
    val cFrom = parseColorSafe(from, Color(0xFFFFF4D6))
    val cTo = parseColorSafe(to, Color(0xFFD3E8FF))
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

/** 与 Web / Harmony 统一的空态卡片：大图标 + 标题 + 说明 + 步骤 + 主按钮 */
@Composable
fun EmptyStateCard(
    icon: String,
    title: String,
    desc: String,
    steps: List<String> = emptyList(),
    action: String? = null,
    onAction: (() -> Unit)? = null,
) {
    Column(
        Modifier
            .widthIn(max = 560.dp)
            .fillMaxWidth()
            .shadow(4.dp, RoundedCornerShape(28.dp), clip = false)
            .clip(RoundedCornerShape(28.dp))
            .background(Color.White)
            .padding(horizontal = 24.dp, vertical = 36.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Box(
            Modifier.size(88.dp).clip(CircleShape).background(BrandBlueSoft),
            contentAlignment = Alignment.Center
        ) { Text(icon, fontSize = 40.sp) }
        Spacer(Modifier.height(18.dp))
        Text(
            title,
            fontSize = 24.sp,
            fontWeight = FontWeight.Bold,
            color = InkColor,
            textAlign = TextAlign.Center,
            lineHeight = 32.sp
        )
        Spacer(Modifier.height(10.dp))
        Text(
            desc,
            fontSize = 16.sp,
            color = SubColor,
            textAlign = TextAlign.Center,
            lineHeight = 24.sp
        )
        if (steps.isNotEmpty()) {
            Spacer(Modifier.height(18.dp))
            Row(
                Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                steps.forEachIndexed { i, s ->
                    if (i > 0) Text("→", fontSize = 14.sp, color = MutedColor, fontWeight = FontWeight.Bold)
                    Box(
                        Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color(0xFFFFFDF9))
                            .padding(horizontal = 12.dp, vertical = 6.dp)
                    ) {
                        Text(s, fontSize = 14.sp, color = SubColor, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
        if (action != null && onAction != null) {
            Spacer(Modifier.height(24.dp))
            PillButton(action, modifier = Modifier.fillMaxWidth(0.72f), onClick = onAction)
        }
    }
}
