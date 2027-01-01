package com.babyvideo.app.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.babyvideo.app.R
import kotlinx.coroutines.delay
import kotlin.math.min

// ============================================================
// 宝宝端原型设计系统（严格对齐 Web app/kid-proto.css + prototype/index.html）
// 1536×1024 逻辑画布等比缩放（宽屏/横屏），窄屏竖屏按同一批元素重排（≤599px 规则）
// ============================================================

val KpSkyTop = Color(0xFFB8E7FC)
val KpSkyMid = Color(0xFFDDF4FF)
val KpSkyLow = Color(0xFFFFF4E2)
val KpPaper = Color(0xFFFFFCF5)
val KpPaperWarm = Color(0xFFFFF8EC)
val KpCream = Color(0xFFFFF9EE)
val KpInk = Color(0xFF5B3720)
val KpInkStrong = Color(0xFF472812)
val KpInkSoft = Color(0xFF7B5B45)
val KpInkMuted = Color(0xFF9A7E69)
val KpSun = Color(0xFFFFD54A)
val KpSunDeep = Color(0xFFF3B01F)
val KpSunSoft = Color(0xFFFFF1B8)
val KpCoral = Color(0xFFFF9166)
val KpCoralDeep = Color(0xFFE96F49)
val KpCoralSoft = Color(0xFFFFE0CF)
val KpLeaf = Color(0xFF7CC96A)
val KpLeafDeep = Color(0xFF4CA65A)
val KpLeafSoft = Color(0xFFE4F4DA)
val KpBlue = Color(0xFF8FD3FF)
val KpBlueSoft = Color(0xFFDDF1FF)

/** 首页/二级页天空头 + 纸面面板原型根舞台 */
@Composable
fun KpRoot(
    phoneFullScreen: Boolean = false,
    content: @Composable (compact: Boolean) -> Unit,
) {
    BoxWithConstraints(Modifier.fillMaxSize()) {
        // 常规页面：手机竖屏走紧凑布局，其余（含手机横屏）按 1536×1024 舞台缩放居中；
        // phoneFullScreen（播放器）：手机无论横竖屏都全屏铺满，不再套进缩放舞台。
        val shortSide = min(maxWidth.value, maxHeight.value)
        val compact = if (phoneFullScreen) shortSide < 600f else (maxWidth < 600.dp && maxHeight > maxWidth)
        if (compact) {
            Box(Modifier.fillMaxSize().background(KpPaper)) {
                content(true)
                KpToastOverlay(compact = true)
            }
        } else {
            val pad = (min(maxWidth.value, maxHeight.value) * 0.03f).coerceIn(12f, 32f)
            val s = min((maxWidth.value - pad * 2f) / 1536f, (maxHeight.value - pad * 2f) / 1024f)
                .coerceAtLeast(0.05f)
            Box(
                Modifier.fillMaxSize().background(
                    Brush.verticalGradient(
                        0f to Color(0xFFA6DCF9),
                        0.26f to Color(0xFFC2E9FD),
                        0.52f to Color(0xFFDDF4FF),
                        0.78f to Color(0xFFF4F1EC),
                        1f to Color(0xFFFFEFD8),
                    )
                ),
                contentAlignment = Alignment.Center,
            ) {
                Box(
                    Modifier
                        .requiredSize(1536.dp, 1024.dp)
                        .graphicsLayer {
                            scaleX = s
                            scaleY = s
                        }
                        .shadow(26.dp, RoundedCornerShape(34.dp), clip = false)
                        .clip(RoundedCornerShape(34.dp))
                        .background(KpCream)
                ) {
                    content(false)
                    KpToastOverlay(compact = false)
                }
            }
        }
    }
}

// ---------- Toast ----------

object KpToastBus {
    var text by mutableStateOf<String?>(null)
    var seq by mutableIntStateOf(0)
}

fun kpToast(text: String) {
    KpToastBus.text = text
    KpToastBus.seq += 1
}

@Composable
fun KpToastOverlay(compact: Boolean) {
    val text = KpToastBus.text ?: return
    val seq = KpToastBus.seq
    LaunchedEffect(seq) {
        delay(1900)
        if (KpToastBus.seq == seq) KpToastBus.text = null
    }
    Box(
        Modifier
            .fillMaxSize()
            .then(if (compact) Modifier.navigationBarsPadding() else Modifier),
        contentAlignment = Alignment.BottomCenter,
    ) {
        Box(
            Modifier
                .padding(bottom = if (compact) 58.dp else 34.dp)
                .widthIn(max = if (compact) 340.dp else 1100.dp)
                .clip(RoundedCornerShape(999.dp))
                .background(Color(0xED3A2616))
                .padding(
                    horizontal = if (compact) 16.dp else 28.dp,
                    vertical = if (compact) 10.dp else 15.dp,
                ),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text,
                color = Color(0xFFFFF9EF),
                fontSize = if (compact) 14.sp else 21.sp,
                fontWeight = FontWeight(800),
                textAlign = TextAlign.Center,
                lineHeight = if (compact) 20.sp else 29.sp,
                maxLines = if (compact) 3 else 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

// ---------- 基础绘制元素 ----------

/** 品牌图标（对应 BRAND_SVG，64×64 网格） */
@Composable
fun KpBrandLogo(size: Dp = 52.dp) {
    Canvas(Modifier.size(size)) {
        val s = this.size.width / 64f
        fun rr(x: Float, y: Float, w: Float, h: Float, r: Float, c: Color) = drawRoundRect(
            color = c,
            topLeft = Offset(x * s, y * s),
            size = Size(w * s, h * s),
            cornerRadius = CornerRadius(r * s),
        )
        rr(7f, 6f, 50f, 52f, 18f, Color(0xFFF3B01F))
        rr(7f, 3f, 50f, 50f, 18f, Color(0xFFFFD44A))
        drawCircle(Color(0xFF7A4B12), 3.4f * s, Offset(25f * s, 27f * s))
        drawCircle(Color(0xFF7A4B12), 3.4f * s, Offset(40f * s, 27f * s))
        val smile = Path().apply {
            moveTo(25f * s, 37f * s)
            cubicTo(28.8f * s, 41.6f * s, 35.2f * s, 41.6f * s, 39f * s, 37f * s)
        }
        drawPath(smile, Color(0xFF7A4B12), style = Stroke(4f * s, cap = StrokeCap.Round))
        drawCircle(Color(0xCCFFB07A), 3f * s, Offset(19f * s, 34f * s))
        drawCircle(Color(0xCCFFB07A), 3f * s, Offset(46f * s, 34f * s))
    }
}

@Composable
fun KpBrand(compact: Boolean = false, onClick: (() -> Unit)? = null) {
    Row(
        Modifier.then(
            if (onClick != null) Modifier.clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick,
            ) else Modifier
        ),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        KpBrandLogo(if (compact) 36.dp else 52.dp)
        Spacer(Modifier.width(if (compact) 8.dp else 13.dp))
        Text(
            "BabyVideo",
            color = KpInk,
            fontSize = if (compact) 22.sp else 33.sp,
            fontWeight = FontWeight(800),
            letterSpacing = 0.2.sp,
            maxLines = 1,
        )
    }
}

/** 线性/面性图标集合（与 components/kid-proto/ui.tsx 的 SVG 路径一致） */
enum class KpIconKind { Back, Lock, Play, Pause, Retry, ArrowRight, ArrowDown, Check, Del, StarOn, StarOff, Plus }

@Composable
fun KpIcon(kind: KpIconKind, color: Color, size: Dp) {
    Canvas(Modifier.size(size)) {
        val s = this.size.width / 24f
        val strokeW = when (kind) {
            KpIconKind.Back -> 3.2f
            KpIconKind.Lock -> 2.6f
            KpIconKind.ArrowRight -> 3f
            KpIconKind.ArrowDown -> 2.4f
            KpIconKind.Check -> 3.4f
            KpIconKind.Del -> 2.4f
            KpIconKind.StarOff -> 2.4f
            KpIconKind.Retry -> 2.4f
            else -> 0f
        }
        val style = Stroke(width = strokeW * s, cap = StrokeCap.Round, join = StrokeJoin.Round)
        fun path(block: Path.() -> Unit) = drawPath(Path().apply(block), color, style = style)
        when (kind) {
            KpIconKind.Back -> path {
                moveTo(15f * s, 4.5f * s)
                lineTo(7.5f * s, 12f * s)
                lineTo(15f * s, 19.5f * s)
            }
            KpIconKind.Lock -> {
                drawRoundRect(
                    color = color,
                    topLeft = Offset(5f * s, 10.5f * s),
                    size = Size(14f * s, 10f * s),
                    cornerRadius = CornerRadius(3f * s),
                    style = style,
                )
                path {
                    moveTo(8f * s, 10.5f * s)
                    lineTo(8f * s, 8f * s)
                    cubicTo(8f * s, 3.4f * s, 16f * s, 3.4f * s, 16f * s, 8f * s)
                    lineTo(16f * s, 10.5f * s)
                }
                drawCircle(color, 1.4f * s, Offset(12f * s, 15.5f * s))
            }
            KpIconKind.Play -> drawPath(
                Path().apply {
                    moveTo(7.5f * s, 4.8f * s)
                    lineTo(7.5f * s, 19.2f * s)
                    cubicTo(7.5f * s, 20.2f * s, 8.6f * s, 20.8f * s, 9.5f * s, 20.3f * s)
                    lineTo(20.5f * s, 13.1f * s)
                    cubicTo(21.3f * s, 12.6f * s, 21.3f * s, 11.4f * s, 20.5f * s, 10.9f * s)
                    lineTo(9.5f * s, 3.7f * s)
                    cubicTo(8.6f * s, 3.2f * s, 7.5f * s, 3.8f * s, 7.5f * s, 4.8f * s)
                    close()
                },
                color,
            )
            KpIconKind.Pause -> {
                drawRoundRect(color, Offset(5.5f * s, 4f * s), Size(4.8f * s, 16f * s), CornerRadius(2f * s))
                drawRoundRect(color, Offset(13.7f * s, 4f * s), Size(4.8f * s, 16f * s), CornerRadius(2f * s))
            }
            KpIconKind.Retry -> {
                path {
                    moveTo(20f * s, 12f * s)
                    arcTo(Rect(4f * s, 4f * s, 20f * s, 20f * s), 0f, 318f, false)
                }
                path {
                    moveTo(20f * s, 4f * s)
                    lineTo(20f * s, 8f * s)
                    lineTo(16f * s, 8f * s)
                }
            }
            KpIconKind.ArrowRight -> path {
                moveTo(5f * s, 12f * s)
                lineTo(18f * s, 12f * s)
                moveTo(12.5f * s, 5.5f * s)
                lineTo(19f * s, 12f * s)
                lineTo(12.5f * s, 18.5f * s)
            }
            KpIconKind.ArrowDown -> path {
                moveTo(4f * s, 8f * s)
                lineTo(12f * s, 16f * s)
                lineTo(20f * s, 8f * s)
            }
            KpIconKind.Check -> path {
                moveTo(5f * s, 12.5f * s)
                lineTo(10f * s, 17.5f * s)
                lineTo(19.5f * s, 7.5f * s)
            }
            KpIconKind.Del -> {
                path {
                    moveTo(9f * s, 6f * s)
                    lineTo(19f * s, 6f * s)
                    arcTo(Rect(19f * s, 6f * s, 21f * s, 8f * s), 270f, 90f, false)
                    lineTo(21f * s, 16f * s)
                    arcTo(Rect(19f * s, 16f * s, 21f * s, 18f * s), 0f, 90f, false)
                    lineTo(9f * s, 18f * s)
                    lineTo(4f * s, 12f * s)
                    close()
                }
                path {
                    moveTo(12.5f * s, 9.5f * s)
                    lineTo(17.5f * s, 14.5f * s)
                    moveTo(17.5f * s, 9.5f * s)
                    lineTo(12.5f * s, 14.5f * s)
                }
            }
            KpIconKind.StarOn, KpIconKind.StarOff -> {
                val p = Path().apply {
                    moveTo(12f * s, 2.6f * s)
                    lineTo(14.9f * s, 8.5f * s)
                    lineTo(21.4f * s, 9.4f * s)
                    lineTo(16.7f * s, 14f * s)
                    lineTo(17.8f * s, 20.5f * s)
                    lineTo(12f * s, 17.4f * s)
                    lineTo(6.2f * s, 20.5f * s)
                    lineTo(7.3f * s, 14f * s)
                    lineTo(2.6f * s, 9.4f * s)
                    lineTo(9.1f * s, 8.5f * s)
                    close()
                }
                if (kind == KpIconKind.StarOn) drawPath(p, color)
                else drawPath(p, color, style = Stroke(2.4f * s, join = StrokeJoin.Round))
            }
            KpIconKind.Plus -> {
                path {
                    moveTo(12f * s, 5f * s)
                    lineTo(12f * s, 19f * s)
                    moveTo(5f * s, 12f * s)
                    lineTo(19f * s, 12f * s)
                }
            }
        }
    }
}

/** 圆形图标按钮（.round-btn）：宽屏 68，紧凑 46 */
@Composable
fun KpRoundButton(
    compact: Boolean = false,
    onClick: () -> Unit,
    size: Dp? = null,
    bg: Brush? = null,
    content: @Composable BoxScope.() -> Unit,
) {
    val d = size ?: if (compact) 46.dp else 68.dp
    Box(
        Modifier
            .size(d)
            .shadow(if (compact) 5.dp else 8.dp, CircleShape, clip = false, ambientColor = Color(0x338A6034), spotColor = Color(0x338A6034))
            .clip(CircleShape)
            .background(bg ?: Brush.verticalGradient(listOf(Color(0xFFFFFEF9), Color(0xFFFFF2DD))))
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick,
            ),
        contentAlignment = Alignment.Center,
        content = content,
    )
}

/** 家长入口胶囊（.parent-btn / .hl-parent） */
@Composable
fun KpParentButton(compact: Boolean = false, onClick: () -> Unit) {
    val h = if (compact) 42.dp else 64.dp
    val padStart = if (compact) 10.dp else 18.dp
    val padEnd = if (compact) 14.dp else 24.dp
    val gap = if (compact) 6.dp else 9.dp
    val fs = if (compact) 15.sp else 25.sp
    val icon = if (compact) 18.dp else 27.dp
    Row(
        Modifier
            .height(h)
            .shadow(if (compact) 5.dp else 8.dp, RoundedCornerShape(999.dp), clip = false, ambientColor = Color(0x338A6034), spotColor = Color(0x338A6034))
            .clip(RoundedCornerShape(999.dp))
            .background(Brush.verticalGradient(listOf(Color(0xFFFFFEF9), Color(0xFFFFF3E0))))
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick,
            )
            .padding(start = padStart, end = padEnd),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        KpIcon(KpIconKind.Lock, KpInk, icon)
        Spacer(Modifier.width(gap))
        Text("家长", color = KpInk, fontSize = fs, fontWeight = FontWeight(900))
    }
}

/** 小号家长入口（首页紧凑 .hl-parent：高 36） */
@Composable
fun KpHlParentButton(onClick: () -> Unit) {
    Row(
        Modifier
            .height(36.dp)
            .shadow(4.dp, RoundedCornerShape(999.dp), clip = false, ambientColor = Color(0x338A6034), spotColor = Color(0x1E8A6034))
            .clip(RoundedCornerShape(999.dp))
            .background(Brush.verticalGradient(listOf(Color(0xFFFFFEF9), Color(0xFFFFF3E0))))
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick,
            )
            .padding(start = 10.dp, end = 13.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        KpIcon(KpIconKind.Lock, KpInk, 16.dp)
        Spacer(Modifier.width(5.dp))
        Text("家长", color = KpInk, fontSize = 14.sp, fontWeight = FontWeight(900))
    }
}

/** 主 CTA（.cta-btn）：珊瑚橙渐变 + 深棕字 */
@Composable
fun KpCta(
    text: String,
    modifier: Modifier = Modifier,
    compact: Boolean = false,
    height: Dp? = null,
    fontSize: Int? = null,
    showPlay: Boolean = true,
    enabled: Boolean = true,
    textMaxLines: Int = 1,
    onClick: () -> Unit,
) {
    val h = height ?: if (compact) 56.dp else 84.dp
    val fs = fontSize ?: if (compact) 18 else 29
    val radius = if (compact) 20.dp else 28.dp
    Box(
        modifier
            .height(h)
            .shadow(
                if (enabled) (if (compact) 5.dp else 9.dp) else 0.dp,
                RoundedCornerShape(radius), clip = false,
                ambientColor = Color(0x40DC6E46), spotColor = Color(0x40DC6E46),
            )
            .clip(RoundedCornerShape(radius))
            .background(
                if (enabled) Brush.verticalGradient(listOf(Color(0xFFFFB283), Color(0xFFFF8C60)))
                else Brush.verticalGradient(listOf(Color(0xFFE9C9B4), Color(0xFFDFB79E)))
            )
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                enabled = enabled,
                onClick = onClick,
            ),
        contentAlignment = Alignment.Center,
    ) {
        Row(
            Modifier.padding(horizontal = if (compact) 24.dp else 38.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center,
        ) {
            if (showPlay) {
                val ico = if (compact) 34.dp else 44.dp
                Box(
                    Modifier.size(ico).clip(CircleShape).background(Color(0xD9FFFAF0)),
                    contentAlignment = Alignment.Center,
                ) {
                    KpIcon(KpIconKind.Play, Color(0xFF7A3B1E), if (compact) 16.dp else 20.dp)
                }
                Spacer(Modifier.width(if (compact) 9.dp else 12.dp))
            }
            Text(
                text,
                color = Color(0xFF3F1F0E),
                fontSize = fs.sp,
                fontWeight = FontWeight(900),
                letterSpacing = 0.5.sp,
                maxLines = textMaxLines,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

/** 封面：真实封面 → 分类插画回退（对应 Cover 与 ART 回退链） */
@Composable
fun KpCover(
    cover: String?,
    @DrawableRes fallback: Int,
    modifier: Modifier = Modifier,
    resolve: (String) -> String = { it },
    contentScale: ContentScale = ContentScale.Crop,
) {
    val url = cover?.takeIf { it.isNotBlank() }?.let(resolve).orEmpty()
    if (url.isEmpty()) {
        Image(
            painter = painterResource(fallback),
            contentDescription = null,
            contentScale = contentScale,
            modifier = modifier,
        )
    } else {
        AsyncImage(
            model = url,
            contentDescription = null,
            contentScale = contentScale,
            modifier = modifier,
            error = painterResource(fallback),
            fallback = painterResource(fallback),
        )
    }
}

/** 云朵（.cloud）：宽 142 高 46 + 两个圆 */
@Composable
fun KpCloud(modifier: Modifier = Modifier, alpha: Float = 0.8f, scale: Float = 1f) {
    Canvas(modifier.size((142 * scale).dp, (46 * scale).dp)) {
        val w = size.width
        val h = size.height
        val c = Color.White.copy(alpha = alpha)
        drawRoundRect(c, Offset(0f, 0f), Size(w, h), CornerRadius(h / 2f))
        drawCircle(c, h * 0.674f, Offset(w * (24f + 31f) / 142f, -h * 0.065f + h * 0.674f))
        drawCircle(c, h * 0.478f, Offset(w * (142f - 20f - 22f) / 142f, -h * 0.17f + h * 0.478f))
    }
}

/** 二级页天空背景（.sub-screen + .sub-sky 太阳光晕） */
@Composable
fun KpSubSky(compact: Boolean = false) {
    Canvas(Modifier.fillMaxSize()) {
        drawRect(
            Brush.verticalGradient(listOf(KpSkyTop, KpSkyMid, KpSkyLow))
        )
        val r = if (compact) 220.dp.toPx() else 280.dp.toPx()
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(Color(0xEBFFF7C9), Color(0x00FFF7C9)),
                center = Offset(size.width - r * 0.1f, r * 0.1f),
                radius = r,
            ),
            radius = r,
            center = Offset(size.width - r * 0.1f, r * 0.1f),
        )
    }
}

/** 二级页顶栏（SubTop）：返回 + 眉标/标题 + 右侧操作 + 家长 */
@Composable
fun KpSubTop(
    compact: Boolean,
    eyebrow: String,
    title: String,
    onBack: () -> Unit,
    onOpenParent: (() -> Unit)? = null,
    right: (@Composable () -> Unit)? = null,
) {
    if (compact) {
        Row(
            Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .padding(start = 16.dp, end = 16.dp, top = 14.dp, bottom = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            KpRoundButton(compact = true, onClick = onBack) {
                KpIcon(KpIconKind.Back, KpInk, 23.dp)
            }
            Column(
                Modifier.weight(1f).padding(horizontal = 10.dp),
                verticalArrangement = Arrangement.Center,
            ) {
                Text(
                    eyebrow,
                    color = Color(0xFF8B6B50),
                    fontSize = 12.sp,
                    fontWeight = FontWeight(800),
                    letterSpacing = 0.6.sp,
                    lineHeight = 14.4.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Spacer(Modifier.height(2.dp))
                Text(
                    title,
                    color = KpInkStrong,
                    fontSize = 22.sp,
                    fontWeight = FontWeight(900),
                    letterSpacing = (-0.3).sp,
                    lineHeight = 26.4.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                right?.invoke()
                if (onOpenParent != null) KpParentButton(compact = true, onClick = onOpenParent)
            }
        }
    } else {
        Row(
            Modifier
                .fillMaxWidth()
                .height(138.dp)
                .padding(start = 40.dp, end = 40.dp, top = 28.dp),
            verticalAlignment = Alignment.Top,
        ) {
            KpRoundButton(onClick = onBack) {
                KpIcon(KpIconKind.Back, KpInk, 32.dp)
            }
            Column(Modifier.padding(start = 18.dp, top = 2.dp)) {
                Text(
                    eyebrow,
                    color = Color(0xFF8B6B50),
                    fontSize = 18.sp,
                    fontWeight = FontWeight(800),
                    letterSpacing = 1.2.sp,
                    lineHeight = 21.6.sp,
                )
                Spacer(Modifier.height(5.dp))
                Text(
                    title,
                    color = KpInkStrong,
                    fontSize = 42.sp,
                    fontWeight = FontWeight(900),
                    letterSpacing = (-0.5).sp,
                    lineHeight = 48.3.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Spacer(Modifier.weight(1f))
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (right != null) {
                    right()
                    Spacer(Modifier.width(14.dp))
                }
                if (onOpenParent != null) KpParentButton(onClick = onOpenParent)
            }
        }
    }
}

/** 纸面面板（.paper-panel）：宽屏固定从 138 开始铺满，顶部大圆角 */
@Composable
fun KpPaperPanel(
    compact: Boolean,
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit,
) {
    if (compact) {
        Box(
            modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
                .background(Brush.verticalGradient(listOf(Color(0xFFFFFCF5), Color(0xFFFFF9F0)))),
            content = content,
        )
    } else {
        Box(
            modifier
                .fillMaxSize()
                .padding(top = 138.dp)
                .clip(RoundedCornerShape(topStart = 48.dp, topEnd = 48.dp))
                .background(Brush.verticalGradient(listOf(Color(0xFFFFFCF5), Color(0xFFFFF9F0)))),
            content = content,
        )
    }
}

/** 状态卡（StateCard / .home-state-card）：插画 + 标题 + 说明 + 操作 */
@Composable
fun KpStateCard(
    compact: Boolean,
    @DrawableRes art: Int,
    title: String,
    desc: String,
    actions: List<Pair<String, () -> Unit>>,
    modifier: Modifier = Modifier,
    svg: (@Composable () -> Unit)? = null,
) {
    Column(
        modifier.widthIn(max = if (compact) 340.dp else 800.dp).padding(horizontal = if (compact) 0.dp else 24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        val artSize = if (compact) 112.dp else 168.dp
        Box(
            Modifier
                .size(artSize)
                .clip(RoundedCornerShape(if (compact) 34.dp else 54.dp))
                .background(Color(0xFFFFF3D6)),
            contentAlignment = Alignment.Center,
        ) {
            if (svg != null) {
                Box(Modifier.size(if (compact) 76.dp else 112.dp)) { svg() }
            } else {
                Image(
                    painter = painterResource(art),
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.size(if (compact) 84.dp else 132.dp).clip(RoundedCornerShape(if (compact) 24.dp else 36.dp)),
                )
            }
        }
        Spacer(Modifier.height(if (compact) 14.dp else 24.dp))
        Text(
            title,
            color = KpInkStrong,
            fontSize = if (compact) 23.sp else 42.sp,
            fontWeight = FontWeight(900),
            textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(if (compact) 8.dp else 14.dp))
        Text(
            desc,
            color = KpInkSoft,
            fontSize = if (compact) 13.5.sp else 22.sp,
            fontWeight = FontWeight(700),
            lineHeight = if (compact) 21.6.sp else 36.3.sp,
            textAlign = TextAlign.Center,
        )
        if (actions.isNotEmpty()) {
            Spacer(Modifier.height(if (compact) 18.dp else 26.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(if (compact) 8.dp else 14.dp)) {
                actions.forEachIndexed { i, (label, onClick) ->
                    val ghost = i > 0
                    Box(
                        Modifier
                            .height(if (compact) 46.dp else 72.dp)
                            .shadow(
                                if (ghost) 5.dp else 7.dp, RoundedCornerShape(if (compact) 16.dp else 24.dp),
                                clip = false, ambientColor = Color(0x38DC6E46), spotColor = Color(0x38DC6E46),
                            )
                            .clip(RoundedCornerShape(if (compact) 16.dp else 24.dp))
                            .background(
                                if (ghost) Brush.verticalGradient(listOf(Color(0xFFFFFDF7), Color(0xFFFFF2DF)))
                                else Brush.verticalGradient(listOf(Color(0xFFFFB184), Color(0xFFFF8C60)))
                            )
                            .clickable(
                                interactionSource = remember { MutableInteractionSource() },
                                indication = null,
                                onClick = onClick,
                            )
                            .padding(horizontal = if (compact) 18.dp else 36.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            label,
                            color = if (ghost) KpInkStrong else Color(0xFF3E1E0E),
                            fontSize = if (compact) 14.sp else 23.sp,
                            fontWeight = FontWeight(900),
                        )
                    }
                }
            }
        }
    }
}

/** 空态/状态面板容器（.home-alt-panel / .cat-empty） */
@Composable
fun KpEmptyPanel(compact: Boolean, content: @Composable BoxScope.() -> Unit) {
    if (compact) {
        Box(
            Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 24.dp),
            contentAlignment = Alignment.Center,
            content = content,
        )
    } else {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center, content = content)
    }
}

/** 覆盖式弹层遮罩（底部抽屉用） */
@Composable
fun KpSheetScrim(onClose: () -> Unit) {
    Box(
        Modifier
            .fillMaxSize()
            .background(Color(0x94261A10))
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClose,
            )
    )
}


/** 状态插画：加载失败云朵（STATE_ART_ERROR） */
@Composable
fun KpArtError() {
    Canvas(Modifier.fillMaxSize()) {
        val s = size.width / 120f
        drawCircle(Color(0xFFEAF6FF), 50f * s, Offset(60f * s, 60f * s))
        drawPath(
            Path().apply {
                moveTo(30f * s, 72f * s)
                cubicTo(30f * s, 61f * s, 38f * s, 53f * s, 49f * s, 53f * s)
                cubicTo(54f * s, 39f * s, 74f * s, 37f * s, 82f * s, 50f * s)
                cubicTo(94f * s, 50f * s, 102f * s, 59f * s, 102f * s, 70f * s)
                cubicTo(102f * s, 82f * s, 93f * s, 90f * s, 81f * s, 90f * s)
                lineTo(47f * s, 90f * s)
                cubicTo(37f * s, 90f * s, 30f * s, 83f * s, 30f * s, 72f * s)
                close()
            },
            Color(0xFF9FD4F5),
        )
        drawCircle(Color(0xFF3F6E90), 4f * s, Offset(48f * s, 69f * s))
        drawCircle(Color(0xFF3F6E90), 4f * s, Offset(72f * s, 69f * s))
        drawPath(
            Path().apply {
                moveTo(51f * s, 84f * s)
                cubicTo(57f * s, 79f * s, 64f * s, 79f * s, 70f * s, 84f * s)
            },
            Color(0xFF3F6E90),
            style = Stroke(4f * s, cap = StrokeCap.Round),
        )
        drawPath(
            Path().apply {
                moveTo(82f * s, 28f * s)
                lineTo(90f * s, 42f * s)
                lineTo(79f * s, 42f * s)
                lineTo(86f * s, 56f * s)
            },
            Color(0xFFFF9C62),
            style = Stroke(5f * s, cap = StrokeCap.Round, join = StrokeJoin.Round),
        )
    }
}

/** 状态插画：空内容小盆栽（STATE_ART_EMPTY） */
@Composable
fun KpArtEmpty() {
    Canvas(Modifier.fillMaxSize()) {
        val s = size.width / 120f
        drawCircle(Color(0xFFF0F8E9), 50f * s, Offset(60f * s, 60f * s))
        drawOval(Color(0xFFE7D3B6), Offset(26f * s, 89f * s), Size(68f * s, 18f * s))
        drawLine(Color(0xFF6DAE65), Offset(60f * s, 96f * s), Offset(60f * s, 56f * s), 7f * s, StrokeCap.Round)
        drawPath(
            Path().apply {
                moveTo(60f * s, 70f * s)
                cubicTo(44f * s, 68f * s, 36f * s, 56f * s, 36f * s, 44f * s)
                cubicTo(50f * s, 44f * s, 60f * s, 54f * s, 60f * s, 70f * s)
                close()
            },
            Color(0xFF8FD083),
        )
        drawPath(
            Path().apply {
                moveTo(60f * s, 60f * s)
                cubicTo(74f * s, 58f * s, 82f * s, 48f * s, 82f * s, 36f * s)
                cubicTo(68f * s, 36f * s, 60f * s, 46f * s, 60f * s, 60f * s)
                close()
            },
            Color(0xFF6DC17A),
        )
        drawCircle(Color(0xFFFFD54A), 9f * s, Offset(60f * s, 42f * s))
        drawLine(Color(0xFFD99A1E), Offset(60f * s, 42f * s), Offset(65f * s, 37f * s), 3f * s, StrokeCap.Round)
    }
}

/** 圆角头像/插画块（分类头图、状态插画等） */
@Composable
fun KpArtTile(@DrawableRes art: Int, size: Dp, radius: Dp, modifier: Modifier = Modifier, bg: Color = Color.White) {
    Box(modifier.size(size).clip(RoundedCornerShape(radius)).background(bg), contentAlignment = Alignment.Center) {
        Image(
            painter = painterResource(art),
            contentDescription = null,
            contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxSize(),
        )
    }
}

/** 分集时长格式（与 Web components/kid-proto/ui.tsx fmtDur 完全一致）：X 秒 / X 分 Y 秒 / X 分钟 */
fun kpFmtDur(sec: Int): String {
    val s = sec.coerceAtLeast(0)
    if (s < 60) return "$s 秒"
    val m = s / 60
    val r = s % 60
    return if (r > 0) "$m 分 $r 秒" else "$m 分钟"
}
