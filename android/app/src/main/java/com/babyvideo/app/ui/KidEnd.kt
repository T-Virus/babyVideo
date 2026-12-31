package com.babyvideo.app.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.R
import kotlin.math.roundToInt

/**
 * 结束页（100% 对齐 Web app/end/end-view.tsx）：
 * 休息提醒 / 今日到点 / 看完啦 三态，天空渐变 + 云朵 + 品牌 + 插画（带 ✦ ✦ ● 点缀）+ 文案 + 唯一 CTA。
 */
@Composable
fun EndScreen(vm: BabyViewModel, type: String, onHome: () -> Unit) {
    val key = if (type == "daily" || type == "done") type else "rest"
    val art: Int
    val title: String
    val desc: String
    val btn: String
    when (key) {
        "daily" -> {
            art = R.drawable.kid_star; title = "今天看完啦"
            desc = "今天的动画时间用完啦，明天再来一起玩吧。"; btn = "好呀，回到首页"
        }
        "done" -> {
            art = R.drawable.kid_palette; title = "这个故事看完啦"
            desc = "真棒！今天又认识了好多新朋友，明天再来听新故事吧。"; btn = "回到首页"
        }
        else -> {
            art = R.drawable.kid_moon; title = "眼睛休息时间到啦"
            desc = "看了好多有趣的故事啦！现在起来走一走、喝点水，等会儿再来玩吧。"; btn = "好呀，回到首页"
        }
    }
    val mini: String = when (key) {
        "rest" -> "单次最多看 ${(vm.onceLimitSec / 60f).roundToInt()} 分钟，保护小眼睛"
        "done" -> {
            val usedMin = ((vm.dailyLimitSec - vm.remainDailySec) / 60f).roundToInt().coerceAtLeast(0)
            if (usedMin > 0) "今天已经看了 $usedMin 分钟，记得休息一下" else "明天再来听新故事吧"
        }
        else -> "今天已经好好休息啦，明天见"
    }
    val bg = when (key) {
        "daily" -> listOf(Color(0xFFFFE7A8), Color(0xFFFFF5D9), Color(0xFFFFF9EE))
        "done" -> listOf(Color(0xFFC8EEDC), Color(0xFFEDFAF3), Color(0xFFFFF9EE))
        else -> listOf(Color(0xFFD8F0FF), Color(0xFFF4FBFF), Color(0xFFFFF6E8))
    }

    KpRoot { compact ->
        if (compact) {
            Box(Modifier.fillMaxSize().background(Brush.verticalGradient(bg))) {
                // 云朵
                KpCloud(Modifier.offset(20.dp, 30.dp).graphicsLayer { alpha = 0.72f; scaleX = 0.58f; scaleY = 0.58f })
                KpCloud(Modifier.align(Alignment.TopEnd).offset((-24).dp, 62.dp).graphicsLayer { alpha = 0.6f; scaleX = 0.48f; scaleY = 0.48f })
                Column(Modifier.fillMaxSize()) {
                    Row(
                        Modifier.statusBarsPadding().padding(start = 18.dp, top = 14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        KpBrandLogo(38.dp)
                        Spacer(Modifier.width(8.dp))
                        Text("BabyVideo", color = KpInk, fontSize = 22.sp, fontWeight = FontWeight(800), letterSpacing = 0.2.sp)
                    }
                    Column(
                        Modifier.fillMaxWidth().weight(1f).navigationBarsPadding()
                            .padding(start = 22.dp, end = 22.dp, top = 16.dp, bottom = 28.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Spacer(Modifier.weight(1f))
                        EndArt(art, size = 176.dp, radius = 46.dp, ring = 7.dp, sparkSize = 24)
                        Spacer(Modifier.height(18.dp))
                        Text(title, color = KpInkStrong, fontSize = 28.sp, fontWeight = FontWeight(900), letterSpacing = (-0.4).sp, textAlign = TextAlign.Center)
                        Spacer(Modifier.height(10.dp))
                        Text(
                            desc, color = KpInkSoft, fontSize = 14.sp, fontWeight = FontWeight(700),
                            lineHeight = 23.1.sp, textAlign = TextAlign.Center, modifier = Modifier.widthIn(max = 300.dp),
                        )
                        Spacer(Modifier.height(20.dp))
                        KpCta(
                            text = btn, compact = true, showPlay = false, height = 56.dp,
                            modifier = Modifier.fillMaxWidth().widthIn(max = 280.dp),
                            onClick = onHome,
                        )
                        Spacer(Modifier.height(12.dp))
                        Text(mini, color = KpInkMuted, fontSize = 12.sp, fontWeight = FontWeight(800), textAlign = TextAlign.Center)
                        Spacer(Modifier.weight(1f))
                    }
                }
            }
        } else {
            Box(Modifier.fillMaxSize().background(Brush.verticalGradient(bg))) {
                // 云朵（宽屏 1536×1024 坐标）
                KpCloud(Modifier.offset(130.dp, 98.dp).graphicsLayer { alpha = 0.75f; scaleX = 0.9f; scaleY = 0.9f })
                KpCloud(Modifier.offset(1240.dp, 150.dp).graphicsLayer { alpha = 0.65f; scaleX = 0.72f; scaleY = 0.72f })
                KpCloud(Modifier.offset(240.dp, 790.dp).graphicsLayer { alpha = 0.5f; scaleX = 0.8f; scaleY = 0.8f })
                // 品牌
                Row(
                    Modifier.offset(48.dp, 36.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    KpBrandLogo(58.dp)
                    Spacer(Modifier.width(13.dp))
                    Text("BabyVideo", color = KpInk, fontSize = 36.sp, fontWeight = FontWeight(800), letterSpacing = 0.2.sp)
                }
                // 主体
                Column(
                    Modifier.fillMaxSize().padding(start = 24.dp, end = 24.dp, top = 112.dp, bottom = 36.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center,
                ) {
                    EndArt(art, size = 292.dp, radius = 76.dp, ring = 12.dp, sparkSize = 36, wide = true)
                    Spacer(Modifier.height(28.dp))
                    Text(title, color = KpInkStrong, fontSize = 58.sp, fontWeight = FontWeight(900), letterSpacing = (-1).sp, textAlign = TextAlign.Center)
                    Spacer(Modifier.height(18.dp))
                    Text(
                        desc, color = KpInkSoft, fontSize = 24.sp, fontWeight = FontWeight(700),
                        lineHeight = 40.8.sp, textAlign = TextAlign.Center, modifier = Modifier.widthIn(max = 780.dp),
                    )
                    Spacer(Modifier.height(34.dp))
                    KpCta(
                        text = btn, compact = false, showPlay = false,
                        modifier = Modifier.width(460.dp),
                        onClick = onHome,
                    )
                    Spacer(Modifier.height(22.dp))
                    Text(mini, color = KpInkMuted, fontSize = 18.sp, fontWeight = FontWeight(800), textAlign = TextAlign.Center)
                }
            }
        }
    }
}

@Composable
private fun EndArt(art: Int, size: Dp, radius: Dp, ring: Dp, sparkSize: Int, wide: Boolean = false) {
    Box(Modifier.size(size)) {
        if (wide) {
            // 白圈（0 0 0 12px rgba(255,255,255,.66)）
            Box(
                Modifier.align(Alignment.Center).size(size + ring * 2).clip(RoundedCornerShape(radius + ring))
                    .background(Color(0xA8FFFFFF))
            )
        }
        Box(
            Modifier
                .align(Alignment.Center)
                .size(size)
                .shadow(if (wide) 22.dp else 10.dp, RoundedCornerShape(radius), clip = false, ambientColor = Color(0x406E4B30), spotColor = Color(0x406E4B30))
                .clip(RoundedCornerShape(radius))
                .background(Color.White)
        ) {
            Image(
                painter = painterResource(art), contentDescription = null,
                contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize(),
            )
        }
        // ✦ ✦ ●
        Text(
            "✦", color = Color(0xFFFFC84A), fontSize = sparkSize.sp, fontWeight = FontWeight(900),
            modifier = Modifier.align(Alignment.TopStart).offset(x = (-34).dp * (sparkSize / 36f), y = 10.dp * (sparkSize / 36f)),
        )
        Text(
            "✦", color = Color(0xFFFF9E86), fontSize = (sparkSize * 28 / 36).sp, fontWeight = FontWeight(900),
            modifier = Modifier.align(Alignment.TopEnd).offset(x = (26).dp * (sparkSize / 36f), y = 44.dp * (sparkSize / 36f)),
        )
        Text(
            "●", color = Color(0xFF87D38F), fontSize = (sparkSize * 22 / 36).sp, fontWeight = FontWeight(900),
            modifier = Modifier.align(Alignment.BottomEnd).offset(x = 12.dp, y = (-8).dp),
        )
    }
}
