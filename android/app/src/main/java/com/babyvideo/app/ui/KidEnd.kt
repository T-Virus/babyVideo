package com.babyvideo.app.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel

/**
 * 休息提醒 / 每日结束 / 看完啦（V3 原型主题）：
 * 天空插画 + 正向语言，唯一主 CTA「回到首页」，不展示统计数字。
 */
@Composable
fun EndScreen(vm: BabyViewModel, type: String, onHome: () -> Unit) {
    val key = if (type == "daily" || type == "done") type else "rest"
    val meta = kidEndMeta(key)
    val sky = when (key) {
        "daily" -> listOf(Color(0xFFC7E3FF), Color(0xFFE5EEFF), Color(0xFFFFF2E4))
        "done" -> listOf(Color(0xFFFFE7B5), Color(0xFFFFF1CF), Color(0xFFFFF8EC))
        else -> listOf(Color(0xFFBDEAFB), Color(0xFFDDF5FF), Color(0xFFFFF4E2))
    }

    Box(
        Modifier
            .fillMaxSize()
            .background(Brush.verticalGradient(sky))
    ) {
        Column(
            Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(horizontal = 22.dp)
        ) {
            Spacer(Modifier.height(8.dp))
            KdBrand(onClick = onHome)
            Column(
                Modifier.fillMaxWidth().weight(1f),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                Box(Modifier.size(176.dp)) {
                    Box(
                        Modifier
                            .align(Alignment.Center)
                            .size(150.dp)
                            .clip(RoundedCornerShape(46.dp))
                            .background(Color(0xFFFFFDF7)),
                        contentAlignment = Alignment.Center,
                    ) {
                        Image(
                            painter = painterResource(id = meta.art),
                            contentDescription = null,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize(),
                        )
                    }
                    // 小星星点缀
                    Box(Modifier.align(Alignment.TopEnd).padding(top = 14.dp, end = 4.dp).size(16.dp).clip(CircleShape).background(KdSunYellow))
                    Box(Modifier.align(Alignment.BottomStart).padding(start = 2.dp, bottom = 26.dp).size(10.dp).clip(CircleShape).background(KdCoralLight))
                    Box(Modifier.align(Alignment.BottomEnd).padding(end = 14.dp, bottom = 2.dp).size(8.dp).clip(CircleShape).background(Color(0xFF9ED7F4)))
                }
                Spacer(Modifier.height(22.dp))
                Text(
                    meta.title,
                    fontSize = 27.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = KdInkStrong,
                    textAlign = TextAlign.Center,
                )
                Spacer(Modifier.height(10.dp))
                Text(
                    meta.desc,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = KdInkSoft,
                    textAlign = TextAlign.Center,
                    lineHeight = 24.sp,
                    modifier = Modifier.widthIn(max = 310.dp),
                )
                Spacer(Modifier.height(28.dp))
                KdCtaButton(
                    text = meta.btn,
                    modifier = Modifier.fillMaxWidth(),
                    height = 58.dp,
                    showPlay = true,
                    onClick = onHome,
                )
                if (meta.mini.isNotBlank()) {
                    Spacer(Modifier.height(12.dp))
                    Text(
                        meta.mini,
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = KdInkMuted,
                        textAlign = TextAlign.Center,
                    )
                }
            }
        }
    }
}
