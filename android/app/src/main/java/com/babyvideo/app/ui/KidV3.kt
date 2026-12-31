package com.babyvideo.app.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.R
import com.babyvideo.app.data.CollectionItem
import kotlin.math.cos
import kotlin.math.sin

// ============================================================
// 宝宝端 V3「黏土玩具」主题（对齐 prototype/index.html 设计令牌）
// 仅宝宝端页面使用；家长中心（KidSettings）继续使用 Theme.kt 的 V2 令牌与组件
// 天空渐变 + 深棕墨色 + 珊瑚橙厚边 CTA + 大圆角插画磁贴
// ============================================================

val KdInkStrong = Color(0xFF472812)
val KdInk = Color(0xFF5B3720)
val KdInkSoft = Color(0xFF7A5A3E)
val KdInkMuted = Color(0xFFA08A72)
val KdCoral = Color(0xFFFF9166)
val KdCoralLight = Color(0xFFFFB184)
val KdCoralDeep = Color(0xFFD66642)
val KdOnCta = Color(0xFF3F1F0E)
val KdSkyTop = Color(0xFFB8E7FC)
val KdSkyMid = Color(0xFFDDF4FF)
val KdSkyLow = Color(0xFFFFF4E2)
val KdPaperTop = Color(0xFFFFFCF5)
val KdPaperBottom = Color(0xFFFFF9F0)
val KdPaperCard = Color(0xFFFFFDF7)
val KdCream = Color(0xFFFFF4E1)
val KdCreamLine = Color(0xFFE7D6BE)
val KdSunYellow = Color(0xFFFFD54A)
val KdEdgeWarm = Color(0x26825A2D)
val KdEdgeSoft = Color(0x1F8A6034)

data class KidCat(
    val id: String,
    val name: String,
    @DrawableRes val art: Int,
    val c1: Color,
    val c2: Color,
    val ink: Color,
    val soft: Color,
    val tagline: String,
    val sub: String,
)

private val KidCatFallback = KidCat(
    id = "habit",
    name = "小故事",
    art = R.drawable.kid_star,
    c1 = Color(0xFFFFE9CF),
    c2 = Color(0xFFFFD2A4),
    ink = Color(0xFF9A5018),
    soft = Color(0xFFFFF1E0),
    tagline = "陪宝宝一起看个小故事。",
    sub = "慢慢看，不用急。",
)

val KID_CATS: Map<String, KidCat> = listOf(
    KidCat("favorites", "我的收藏", R.drawable.kid_star, Color(0xFFFFE9A8), Color(0xFFFFD35F), Color(0xFF7A4B12), Color(0xFFFFF3CF), "喜欢的故事，都收在这里。", "点一下星星，就能把喜欢的故事放进来。"),
    KidCat("habit", "好习惯", R.drawable.kid_bunny, Color(0xFFDFF3D2), Color(0xFFC1E7AB), Color(0xFF2F6B2F), Color(0xFFEAF6E1), "慢慢来，好习惯会像小树一样长大。", "自己刷牙、穿衣、吃饭，每一件小事都算数。"),
    KidCat("emotion", "心情故事", R.drawable.kid_girl, Color(0xFFFFE2EA), Color(0xFFFFC7D7), Color(0xFF9A3F5D), Color(0xFFFFEDF2), "每一种心情，都值得被听见。", "开心、难过、生气、想念，都可以说出来。"),
    KidCat("math", "数字游戏", R.drawable.kid_blocks, Color(0xFFD9EFFF), Color(0xFFBEE1FF), Color(0xFF1F5E9E), Color(0xFFE8F4FF), "数一数、比一比，数字真有趣。", "把数字变成积木，一边玩一边认识它。"),
    KidCat("language", "听听故事", R.drawable.kid_book, Color(0xFFE9DFFF), Color(0xFFD4C4FF), Color(0xFF57409B), Color(0xFFF0EAFF), "听一个好故事，让想象飞起来。", "城堡、森林、音乐会，故事里什么都有。"),
    KidCat("science", "奇妙发现", R.drawable.kid_dino, Color(0xFFD5F2EA), Color(0xFFB7E8DE), Color(0xFF1E6B66), Color(0xFFE6F7F3), "世界那么大，一起去发现。", "小恐龙、雨滴、种子，都有小秘密。"),
    KidCat("art", "唱唱画画", R.drawable.kid_palette, Color(0xFFFFE9CF), Color(0xFFFFD2A4), Color(0xFF9A5018), Color(0xFFFFF1E0), "唱一唱、画一画，把想象变成颜色。", "拍拍手、涂涂色，每个宝贝都是小艺术家。"),
    KidCat("soothe", "睡前放松", R.drawable.kid_moon, Color(0xFFDEE7FF), Color(0xFFC4D3FF), Color(0xFF3C4C9E), Color(0xFFEBF0FF), "轻轻的，慢慢安静下来。", "月亮、云朵和摇篮曲，陪宝贝进入梦乡。"),
).associateBy { it.id }

val KID_CAT_ORDER: List<String> = listOf(
    "favorites", "habit", "emotion", "math", "language", "science", "art", "soothe",
)

fun kidCat(id: String): KidCat = KID_CATS[id] ?: KidCatFallback

/** 合集归属的宝宝端分类（取第一个命中的内容分类） */
fun kidCatOfCollection(cats: List<String>): KidCat {
    for (id in cats) {
        if (id != "favorites") KID_CATS[id]?.let { return it }
    }
    return KidCatFallback
}

/** 总时长文案：约 x 小时 y 分 / n 分钟 */
fun fmtLong(sec: Int): String {
    val s = sec.coerceAtLeast(0)
    if (s >= 3600) {
        val h = s / 3600
        val m = Math.round((s % 3600) / 60.0).toInt()
        return if (m > 0) "约 $h 小时 $m 分" else "约 $h 小时"
    }
    return "${(s / 60.0).let { Math.max(1, Math.round(it).toInt()) }} 分钟"
}

/** 节奏文案 */
fun paceLabel(pace: String): String = when (pace) {
    "极慢" -> "极慢节奏"
    "正常" -> "正常节奏"
    else -> "慢节奏"
}

data class KidEndMeta(
    @DrawableRes val art: Int,
    val title: String,
    val desc: String,
    val btn: String,
    val mini: String,
)

fun kidEndMeta(type: String): KidEndMeta = when (type) {
    "daily" -> KidEndMeta(
        R.drawable.kid_star,
        "今天看完啦",
        "今天的动画时间用完啦，明天再来一起玩吧。",
        "好呀，回到首页",
        "今天已经好好休息啦，明天见",
    )
    "done" -> KidEndMeta(
        R.drawable.kid_palette,
        "这个故事看完啦",
        "真棒！今天又认识了好多新朋友，明天再来听新故事吧。",
        "回到首页",
        "",
    )
    else -> KidEndMeta(
        R.drawable.kid_moon,
        "眼睛休息时间到啦",
        "看了好多有趣的故事啦！现在起来走一走、喝点水，等会儿再来玩吧。",
        "好呀，回到首页",
        "单次最多看一会儿，保护小眼睛",
    )
}

// ============================================================
// 图标（Canvas 绘制，风格与 PlayerIcons 一致）
// ============================================================

enum class KdGlyph { ChevronLeft, Lock, Star, ArrowRight, ArrowDown, Check, Backspace, Play }

@Composable
fun KdGlyphIcon(
    glyph: KdGlyph,
    color: Color,
    size: Dp = 20.dp,
    filled: Boolean = false,
    modifier: Modifier = Modifier,
) {
    Canvas(modifier.size(size)) {
        val s = this.size.width / 24f
        val stroke = Stroke(width = 2.6f * s, cap = StrokeCap.Round, join = StrokeJoin.Round)
        fun starPath(): Path {
            val p = Path()
            for (i in 0 until 10) {
                val r = (if (i % 2 == 0) 9.2f else 4.2f) * s
                val ang = Math.toRadians((-90 + i * 36).toDouble())
                val x = 12f * s + r * cos(ang).toFloat()
                val y = 12f * s + r * sin(ang).toFloat()
                if (i == 0) p.moveTo(x, y) else p.lineTo(x, y)
            }
            p.close()
            return p
        }
        when (glyph) {
            KdGlyph.ChevronLeft -> drawPath(
                Path().apply {
                    moveTo(15f * s, 4.5f * s)
                    lineTo(7.5f * s, 12f * s)
                    lineTo(15f * s, 19.5f * s)
                },
                color,
                style = stroke,
            )
            KdGlyph.Lock -> {
                drawRoundRect(
                    color = color,
                    topLeft = Offset(5f * s, 10.5f * s),
                    size = Size(14f * s, 10f * s),
                    cornerRadius = CornerRadius(3f * s, 3f * s),
                    style = stroke,
                )
                drawPath(
                    Path().apply {
                        moveTo(8f * s, 10.5f * s)
                        lineTo(8f * s, 8.5f * s)
                        moveTo(16f * s, 10.5f * s)
                        lineTo(16f * s, 8.5f * s)
                    },
                    color,
                    style = stroke,
                )
                drawArc(
                    color = color,
                    startAngle = 180f,
                    sweepAngle = 180f,
                    useCenter = false,
                    topLeft = Offset(8f * s, 3.5f * s),
                    size = Size(8f * s, 9f * s),
                    style = stroke,
                )
                drawCircle(color, 1.5f * s, Offset(12f * s, 15.5f * s))
            }
            KdGlyph.Star -> {
                val p = starPath()
                if (filled) drawPath(p, color) else drawPath(p, color, style = stroke)
            }
            KdGlyph.ArrowRight -> {
                drawPath(
                    Path().apply {
                        moveTo(5f * s, 12f * s)
                        lineTo(18f * s, 12f * s)
                        moveTo(12.5f * s, 5.5f * s)
                        lineTo(19f * s, 12f * s)
                        lineTo(12.5f * s, 18.5f * s)
                    },
                    color,
                    style = stroke,
                )
            }
            KdGlyph.ArrowDown -> {
                drawPath(
                    Path().apply {
                        moveTo(12f * s, 5f * s)
                        lineTo(12f * s, 18f * s)
                        moveTo(5.5f * s, 12.5f * s)
                        lineTo(12f * s, 19f * s)
                        lineTo(18.5f * s, 12.5f * s)
                    },
                    color,
                    style = stroke,
                )
            }
            KdGlyph.Check -> drawPath(
                Path().apply {
                    moveTo(5f * s, 12.5f * s)
                    lineTo(10f * s, 17.5f * s)
                    lineTo(19.5f * s, 7.5f * s)
                },
                color,
                style = Stroke(width = 3.2f * s, cap = StrokeCap.Round, join = StrokeJoin.Round),
            )
            KdGlyph.Backspace -> {
                drawPath(
                    Path().apply {
                        moveTo(9f * s, 6f * s)
                        lineTo(19f * s, 6f * s)
                        lineTo(21f * s, 8f * s)
                        lineTo(21f * s, 16f * s)
                        lineTo(19f * s, 18f * s)
                        lineTo(9f * s, 18f * s)
                        lineTo(4f * s, 12f * s)
                        close()
                    },
                    color,
                    style = stroke,
                )
                drawPath(
                    Path().apply {
                        moveTo(12.5f * s, 9.5f * s)
                        lineTo(17.5f * s, 14.5f * s)
                        moveTo(17.5f * s, 9.5f * s)
                        lineTo(12.5f * s, 14.5f * s)
                    },
                    color,
                    style = stroke,
                )
            }
            KdGlyph.Play -> drawPath(
                Path().apply {
                    moveTo(7.5f * s, 4.8f * s)
                    lineTo(7.5f * s, 19.2f * s)
                    lineTo(19.5f * s, 12f * s)
                    close()
                },
                color,
            )
        }
    }
}

// ============================================================
// 黏土质感容器：底部厚边 + 渐变正面（外层传入明确尺寸）
// ============================================================

@Composable
fun KdClayBox(
    modifier: Modifier,
    shape: Shape = RoundedCornerShape(22.dp),
    edge: Color = KdEdgeWarm,
    edgeSize: Dp = 4.dp,
    bgColor: Color = Color.White,
    gradient: List<Color>? = null,
    alignment: Alignment = Alignment.Center,
    onClick: (() -> Unit)? = null,
    enabled: Boolean = true,
    content: @Composable BoxScope.() -> Unit = {},
) {
    Box(modifier) {
        Box(
            Modifier
                .matchParentSize()
                .padding(top = edgeSize)
                .clip(shape)
                .background(edge)
        )
        Box(
            Modifier
                .matchParentSize()
                .padding(bottom = edgeSize)
                .clip(shape)
                .then(
                    if (gradient != null) Modifier.background(Brush.verticalGradient(gradient))
                    else Modifier.background(bgColor)
                )
                .then(if (onClick != null) Modifier.clickable(enabled = enabled) { onClick() } else Modifier),
            contentAlignment = alignment,
            content = content,
        )
    }
}

// ============================================================
// 天空背景 / 品牌 / 家长入口 / 圆按钮
// ============================================================

@Composable
private fun KdCloud(modifier: Modifier = Modifier, scale: Float = 1f) {
    Box(modifier.size((82 * scale).dp, (26 * scale).dp)) {
        Box(Modifier.matchParentSize().clip(RoundedCornerShape(999.dp)).background(Color(0xCCFFFFFF)))
        Box(
            Modifier
                .size((36 * scale).dp)
                .offset(x = (14 * scale).dp, y = (-16 * scale).dp)
                .clip(CircleShape)
                .background(Color(0xCCFFFFFF))
        )
        Box(
            Modifier
                .size((26 * scale).dp)
                .offset(x = (44 * scale).dp, y = (-10 * scale).dp)
                .clip(CircleShape)
                .background(Color(0xCCFFFFFF))
        )
    }
}

/** 天空渐变 + 太阳光晕 + 云朵，内容叠放其上（默认顶中对齐） */
@Composable
fun KdSkyBackground(content: @Composable BoxScope.() -> Unit) {
    Box(
        Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    0f to KdSkyTop,
                    0.34f to KdSkyMid,
                    1f to KdSkyLow,
                )
            ),
        contentAlignment = Alignment.TopCenter,
    ) {
        Box(
            Modifier
                .align(Alignment.TopEnd)
                .offset(x = 80.dp, y = (-100).dp)
                .size(260.dp)
                .background(
                    Brush.radialGradient(listOf(Color(0xEBFFF7C9), Color(0x00FFF7C9))),
                    CircleShape,
                )
        )
        KdCloud(
            Modifier.align(Alignment.TopStart).padding(start = 26.dp, top = 64.dp),
            scale = 0.8f,
        )
        KdCloud(
            Modifier.align(Alignment.TopEnd).padding(end = 84.dp, top = 22.dp),
            scale = 0.58f,
        )
        content()
    }
}

@Composable
fun KdBrand(onClick: () -> Unit = {}) {
    Row(
        Modifier.clickable { onClick() },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            Modifier
                .size(40.dp)
                .clip(RoundedCornerShape(14.dp))
                .background(Brush.verticalGradient(listOf(Color(0xFFFFE072), Color(0xFFFFD54A)))),
            contentAlignment = Alignment.Center,
        ) {
            Canvas(Modifier.size(30.dp)) {
                val s = size.width / 64f
                drawRoundRect(
                    color = Color(0xFF7A4B12),
                    topLeft = Offset(21f * s, 19f * s),
                    size = Size(7f * s, 7f * s),
                    cornerRadius = CornerRadius(4f * s, 4f * s),
                )
                drawRoundRect(
                    color = Color(0xFF7A4B12),
                    topLeft = Offset(36f * s, 19f * s),
                    size = Size(7f * s, 7f * s),
                    cornerRadius = CornerRadius(4f * s, 4f * s),
                )
                drawArc(
                    color = Color(0xFF7A4B12),
                    startAngle = 30f,
                    sweepAngle = 120f,
                    useCenter = false,
                    topLeft = Offset(24f * s, 26f * s),
                    size = Size(16f * s, 14f * s),
                    style = Stroke(width = 4f * s, cap = StrokeCap.Round),
                )
            }
        }
        Spacer(Modifier.width(8.dp))
        Text(
            "BabyVideo",
            fontSize = 21.sp,
            fontWeight = FontWeight.ExtraBold,
            color = KdInk,
            maxLines = 1,
        )
    }
}

@Composable
fun KdParentButton(onClick: () -> Unit) {
    KdClayBox(
        modifier = Modifier.width(88.dp).height(44.dp),
        shape = RoundedCornerShape(999.dp),
        edge = KdEdgeSoft,
        edgeSize = 4.dp,
        gradient = listOf(Color(0xFFFFFEF9), Color(0xFFFFF3E0)),
        onClick = onClick,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            KdGlyphIcon(KdGlyph.Lock, color = KdInk, size = 16.dp)
            Spacer(Modifier.width(4.dp))
            Text("家长", fontSize = 14.sp, fontWeight = FontWeight.ExtraBold, color = KdInk)
        }
    }
}

@Composable
fun KdRoundButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    size: Dp = 44.dp,
    starOn: Boolean = false,
    content: @Composable BoxScope.() -> Unit,
) {
    KdClayBox(
        modifier = modifier.size(size),
        shape = CircleShape,
        edge = if (starOn) Color(0x3DB47814) else KdEdgeSoft,
        edgeSize = 4.dp,
        gradient = if (starOn) listOf(Color(0xFFFFF5C8), Color(0xFFFFE07A))
        else listOf(Color(0xFFFFFEF9), Color(0xFFFFF2DD)),
        onClick = onClick,
        content = content,
    )
}

@Composable
fun KdCtaButton(
    text: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    height: Dp = 56.dp,
    showPlay: Boolean = true,
    onClick: () -> Unit,
) {
    KdClayBox(
        modifier = modifier.fillMaxWidth().height(height),
        shape = RoundedCornerShape(20.dp),
        edge = if (enabled) KdCoralDeep else Color(0x228A6034),
        edgeSize = 5.dp,
        gradient = if (enabled) listOf(KdCoralLight, KdCoral) else null,
        bgColor = if (enabled) KdCoral else Color(0xFFEFE3D3),
        onClick = onClick,
        enabled = enabled,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (showPlay) {
                Box(
                    Modifier
                        .size(28.dp)
                        .clip(CircleShape)
                        .background(Color(0xD9FFFAF0)),
                    contentAlignment = Alignment.Center,
                ) {
                    KdGlyphIcon(KdGlyph.Play, color = Color(0xFF7A3B1E), size = 13.dp)
                }
                Spacer(Modifier.width(9.dp))
            }
            Text(
                text,
                color = if (enabled) KdOnCta else Color(0xFF9A7E69),
                fontSize = 18.sp,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
fun KdPill(
    text: String,
    modifier: Modifier = Modifier,
    bg: Color = Color(0xFFF2F6EC),
    color: Color = Color(0xFF556B52),
) {
    Box(
        modifier
            .clip(RoundedCornerShape(999.dp))
            .background(bg)
            .padding(horizontal = 11.dp, vertical = 6.dp),
    ) {
        Text(text, color = color, fontSize = 11.sp, fontWeight = FontWeight.Bold, maxLines = 1)
    }
}

@Composable
fun KdSecHead(title: String, trailing: String? = null, modifier: Modifier = Modifier) {
    Row(modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
        Text(
            title,
            fontSize = 17.sp,
            fontWeight = FontWeight.ExtraBold,
            color = KdInkStrong,
            modifier = Modifier.weight(1f),
        )
        if (trailing != null) {
            Text(trailing, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = KdInkMuted)
        }
    }
}

// ============================================================
// 插画磁贴（首页分类 / 接着看 / 收藏共用）
// ============================================================

@Composable
fun KdTile(
    cat: KidCat,
    label: String,
    modifier: Modifier = Modifier,
    badge: String? = null,
    progress: Int? = null,
    onClick: () -> Unit,
) {
    val tileH = 140.dp
    KdClayBox(
        modifier = modifier.fillMaxWidth().height(tileH),
        shape = RoundedCornerShape(26.dp),
        edge = Color(0x2E825A2D),
        edgeSize = 5.dp,
        gradient = listOf(cat.c1, cat.c2),
        alignment = Alignment.TopStart,
        onClick = onClick,
    ) {
        Image(
            painter = painterResource(id = cat.art),
            contentDescription = null,
            contentScale = ContentScale.Crop,
            modifier = Modifier.matchParentSize(),
        )
        Box(
            Modifier
                .align(Alignment.Center)
                .fillMaxWidth()
                .height(tileH - 5.dp)
                .background(
                    Brush.verticalGradient(
                        0f to Color(0x24FFFFFF),
                        0.32f to Color(0x00FFFFFF),
                        0.7f to Color(0x0D5A3714),
                        1f to Color(0x245A3714),
                    )
                )
        )
        if (badge != null) {
            Box(
                Modifier
                    .align(Alignment.TopStart)
                    .padding(start = 10.dp, top = 10.dp)
                    .height(24.dp)
                    .clip(RoundedCornerShape(999.dp))
                    .background(Color(0xF0FFFCF4))
                    .padding(horizontal = 9.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(badge, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold, color = KdInkStrong, maxLines = 1)
            }
        }
        // 底部白色胶囊标题
        Box(
            Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = 15.dp)
                .fillMaxWidth(0.72f)
                .height(36.dp)
                .clip(RoundedCornerShape(999.dp))
                .background(Brush.verticalGradient(listOf(Color(0xFFFFFEF8), Color(0xFFFFF3DD)))),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                label,
                color = cat.ink,
                fontSize = 15.sp,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(horizontal = 12.dp),
            )
        }
        if (progress != null && progress > 0) {
            Box(
                Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 7.dp)
                    .fillMaxWidth(0.7f)
                    .height(4.dp)
                    .clip(RoundedCornerShape(999.dp))
                    .background(Color(0x8CFFFFFF)),
            ) {
                Box(
                    Modifier
                        .fillMaxWidth(progress.coerceIn(2, 98) / 100f)
                        .height(4.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(cat.ink)
                )
            }
        }
    }
}

@Composable
fun KdAddTile(
    label: String,
    sub: String,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    KdClayBox(
        modifier = modifier.fillMaxWidth().height(140.dp),
        shape = RoundedCornerShape(26.dp),
        edge = Color(0x22B8A084),
        edgeSize = 4.dp,
        gradient = listOf(Color(0xFFFFF8EA), Color(0xFFFFEFD8)),
        onClick = onClick,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Box(
                Modifier
                    .size(46.dp)
                    .clip(CircleShape)
                    .background(Color(0xFFFFFDF7)),
                contentAlignment = Alignment.Center,
            ) {
                Text("＋", fontSize = 26.sp, fontWeight = FontWeight.Bold, color = Color(0xFFC28F54))
            }
            Spacer(Modifier.height(7.dp))
            Text(label, fontSize = 15.sp, fontWeight = FontWeight.ExtraBold, color = KdInkSoft)
            Spacer(Modifier.height(2.dp))
            Text(sub, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = KdInkMuted)
        }
    }
}

@Composable
fun KdDots(page: Int, total: Int = 3, onSelect: (Int) -> Unit) {
    Row(
        Modifier.fillMaxWidth().padding(top = 8.dp, bottom = 10.dp),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        for (i in 1..total) {
            val on = i == page
            Box(
                Modifier
                    .padding(horizontal = 4.dp)
                    .height(8.dp)
                    .width(if (on) 20.dp else 8.dp)
                    .clip(RoundedCornerShape(999.dp))
                    .background(
                        if (on) Brush.horizontalGradient(listOf(Color(0xFFFFD166), Color(0xFFF2AC2C)))
                        else Brush.horizontalGradient(listOf(Color(0xFFECD8C3), Color(0xFFECD8C3)))
                    )
                    .clickable { onSelect(i) }
            )
        }
    }
}

// ============================================================
// 状态卡（加载失败 / 暂无内容 / 空列表 / 待开放）
// ============================================================

@Composable
fun KdStateCard(
    @DrawableRes art: Int,
    title: String,
    desc: String,
    modifier: Modifier = Modifier,
    actions: List<Pair<String, () -> Unit>> = emptyList(),
) {
    Column(
        modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 26.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(
            Modifier
                .size(96.dp)
                .clip(RoundedCornerShape(30.dp))
                .background(Color(0xFFFFF3D6)),
            contentAlignment = Alignment.Center,
        ) {
            Image(
                painter = painterResource(id = art),
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.matchParentSize(),
            )
        }
        Spacer(Modifier.height(14.dp))
        Text(title, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = KdInkStrong, textAlign = TextAlign.Center)
        Spacer(Modifier.height(7.dp))
        Text(
            desc,
            fontSize = 12.5.sp,
            fontWeight = FontWeight.SemiBold,
            color = KdInkSoft,
            textAlign = TextAlign.Center,
            lineHeight = 20.sp,
            modifier = Modifier.widthIn(max = 300.dp),
        )
        if (actions.isNotEmpty()) {
            Spacer(Modifier.height(16.dp))
            Column(verticalArrangement = Arrangement.spacedBy(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                actions.forEachIndexed { idx, (label, onClick) ->
                    val primary = idx == 0
                    KdClayBox(
                        modifier = Modifier.widthIn(min = 168.dp).height(46.dp),
                        shape = RoundedCornerShape(16.dp),
                        edge = if (primary) KdCoralDeep else Color(0x268C6437),
                        edgeSize = 4.dp,
                        gradient = if (primary) listOf(KdCoralLight, KdCoral)
                        else listOf(Color(0xFFFFFDF7), Color(0xFFFFF2DF)),
                        onClick = onClick,
                    ) {
                        Text(
                            label,
                            color = if (primary) KdOnCta else KdInkStrong,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.ExtraBold,
                            maxLines = 1,
                            modifier = Modifier.padding(horizontal = 18.dp),
                        )
                    }
                }
            }
        }
    }
}

// ============================================================
// 子页面骨架：天空头部 + 纸面面板
// ============================================================

@Composable
fun KdSubHead(
    eyebrow: String,
    title: String,
    onBack: () -> Unit,
    trailing: @Composable RowScope.() -> Unit = {},
) {
    Row(
        Modifier.fillMaxWidth().padding(top = 12.dp, bottom = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        KdRoundButton(onClick = onBack) {
            KdGlyphIcon(KdGlyph.ChevronLeft, color = KdInk, size = 20.dp)
        }
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(eyebrow, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFF8B6B50), maxLines = 1)
            Spacer(Modifier.height(1.dp))
            Text(
                title,
                fontSize = 21.sp,
                fontWeight = FontWeight.ExtraBold,
                color = KdInkStrong,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            trailing()
        }
    }
}

@Composable
fun KdSubScaffold(
    eyebrow: String,
    title: String,
    onBack: () -> Unit,
    onOpenParent: (() -> Unit)? = null,
    trailingExtra: (@Composable () -> Unit)? = null,
    foot: (@Composable () -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    KdSkyBackground {
        Column(
            Modifier
                .widthIn(max = 620.dp)
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(horizontal = 16.dp)
        ) {
            KdSubHead(
                eyebrow = eyebrow,
                title = title,
                onBack = onBack,
                trailing = {
                    trailingExtra?.invoke()
                    if (onOpenParent != null) KdParentButton(onOpenParent)
                },
            )
            Column(
                Modifier
                    .fillMaxWidth()
                    .weight(1f)
                    .clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
                    .background(Brush.verticalGradient(listOf(KdPaperTop, KdPaperBottom)))
            ) {
                Column(
                    Modifier
                        .fillMaxWidth()
                        .weight(1f)
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 14.dp, vertical = 14.dp)
                ) {
                    content()
                }
                foot?.invoke()
            }
        }
    }
}

@Composable
fun KdCatHero(cat: KidCat, tagline: String, sub: String, chip: String) {
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(22.dp))
            .background(cat.soft)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            Modifier
                .size(56.dp)
                .clip(RoundedCornerShape(18.dp))
                .background(Color.White),
        ) {
            Image(
                painter = painterResource(id = cat.art),
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.matchParentSize(),
            )
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(
                tagline,
                fontSize = 14.5.sp,
                fontWeight = FontWeight.ExtraBold,
                color = KdInkStrong,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                lineHeight = 19.sp,
            )
            Spacer(Modifier.height(3.dp))
            Text(
                sub,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                color = KdInkSoft,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        Spacer(Modifier.width(8.dp))
        Box(
            Modifier
                .clip(RoundedCornerShape(999.dp))
                .background(Color(0xD1FFFDF7))
                .padding(horizontal = 10.dp, vertical = 6.dp)
        ) {
            Text(chip, fontSize = 11.sp, fontWeight = FontWeight.ExtraBold, color = KdInkSoft, maxLines = 1)
        }
    }
}

@Composable
fun KdPanelFoot(cat: KidCat, title: String, sub: String, chip: String) {
    Row(
        Modifier
            .fillMaxWidth()
            .padding(start = 14.dp, end = 14.dp, bottom = 14.dp, top = 4.dp)
            .clip(RoundedCornerShape(20.dp))
            .background(Color(0xFFFFF5E6))
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(38.dp).clip(RoundedCornerShape(12.dp)).background(Color.White)) {
            Image(
                painter = painterResource(id = cat.art),
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.matchParentSize(),
            )
        }
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(title, fontSize = 13.sp, fontWeight = FontWeight.ExtraBold, color = KdInkStrong, maxLines = 1)
            Spacer(Modifier.height(1.dp))
            Text(sub, fontSize = 10.5.sp, fontWeight = FontWeight.SemiBold, color = KdInkSoft, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Spacer(Modifier.width(8.dp))
        Box(
            Modifier
                .clip(RoundedCornerShape(999.dp))
                .background(Color(0xFFFFFDF7))
                .padding(horizontal = 9.dp, vertical = 5.dp)
        ) {
            Text(chip, fontSize = 10.5.sp, fontWeight = FontWeight.ExtraBold, color = Color(0xFF4C654F), maxLines = 1)
        }
    }
}

// ============================================================
// 合集卡片（分类 / 收藏的 2 列网格）
// ============================================================

@Composable
fun KdLibraryCard(
    vm: BabyViewModel,
    c: CollectionItem,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    val meta = kidCatOfCollection(c.cat)
    val eps = vm.episodesOf(c.id)
    val last = remember(vm.watchProgress.revision(), eps) { vm.watchProgress.lastPlayed(c.id, eps) }
    val pct = if (last != null && last.durationSec > 0) ((last.posSec * 100f) / last.durationSec).toInt().coerceIn(0, 100) else 0
    val watching = last != null && last.posSec >= 3 && pct in 1..99
    val badge = if (watching && last != null) "上次看到第 ${last.no} 集" else "共 ${eps.size} 集"
    val metaText = "共 ${eps.size} 集 · ${paceLabel(c.pace)}"
    val portrait = c.orientation == "portrait"

    KdClayBox(
        modifier = modifier.fillMaxWidth().height(236.dp),
        shape = RoundedCornerShape(26.dp),
        edge = Color(0x2E785028),
        edgeSize = 5.dp,
        gradient = listOf(meta.c1, meta.c2),
        alignment = Alignment.TopStart,
        onClick = onClick,
    ) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 10.dp)) {
            Box(Modifier.fillMaxWidth().height(130.dp)) {
                Box(Modifier.fillMaxWidth().height(112.dp).clip(RoundedCornerShape(18.dp))) {
                    CoverImage(
                        vm = vm,
                        cover = c.cover,
                        emoji = c.emoji,
                        from = c.from,
                        to = c.to,
                        orientation = c.orientation,
                        modifier = Modifier.fillMaxWidth(),
                        emojiSp = 44,
                        radius = 18.dp,
                        contentScale = if (portrait) ContentScale.Fit else ContentScale.Crop,
                        fixedHeight = 112.dp,
                    )
                }
                Box(
                    Modifier
                        .align(Alignment.TopStart)
                        .padding(start = 8.dp, top = 8.dp)
                        .height(24.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(Color(0xF0FFFCF4))
                        .padding(horizontal = 8.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(badge, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold, color = meta.ink, maxLines = 1)
                }
                Box(
                    Modifier
                        .align(Alignment.BottomCenter)
                        .fillMaxWidth(0.84f)
                        .height(36.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(Brush.verticalGradient(listOf(Color(0xFFFFFDF7), Color(0xFFFFF3DE)))),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        c.title,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = KdInkStrong,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(horizontal = 10.dp),
                    )
                }
            }
            Spacer(Modifier.height(7.dp))
            Text(
                c.desc.ifBlank { meta.tagline },
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                color = KdInkSoft,
                textAlign = TextAlign.Center,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                lineHeight = 15.sp,
                modifier = Modifier.fillMaxWidth().height(32.dp),
            )
            if (watching) {
                Spacer(Modifier.height(5.dp))
                Box(
                    Modifier
                        .fillMaxWidth(0.92f)
                        .align(Alignment.CenterHorizontally)
                        .height(4.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(Color(0x8CFFFFFF))
                ) {
                    Box(
                        Modifier
                            .fillMaxWidth(pct.coerceIn(2, 98) / 100f)
                            .height(4.dp)
                            .clip(RoundedCornerShape(999.dp))
                            .background(meta.ink)
                    )
                }
            }
            Spacer(Modifier.weight(1f))
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(
                    metaText,
                    fontSize = 10.5.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = KdInkSoft,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                Box(
                    Modifier
                        .size(26.dp)
                        .clip(CircleShape)
                        .background(Color(0xEBFFFCF4)),
                    contentAlignment = Alignment.Center,
                ) {
                    KdGlyphIcon(KdGlyph.ArrowRight, color = KdInkStrong, size = 12.dp)
                }
            }
        }
    }
}
