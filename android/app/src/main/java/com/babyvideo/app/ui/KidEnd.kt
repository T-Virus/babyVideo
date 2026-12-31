package com.babyvideo.app.ui

import androidx.compose.foundation.background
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel

/**
 * 休息提醒 / 每日结束 / 看完啦（V2 极简版）：
 * 柔和插画 + 正向语言，唯一操作「回到首页」，不展示统计数字、不做弹跳动画。
 */
@Composable
fun EndScreen(vm: BabyViewModel, type: String, onHome: () -> Unit) {
    val artBg = when (type) {
        "daily" -> LilacSoft
        "done" -> YellowSoft
        else -> BlueSoft
    }
    val emoji = when (type) {
        "daily" -> "🌙"
        "done" -> "🎉"
        else -> "🌙"
    }
    val title = when (type) {
        "daily" -> "今天看完啦"
        "done" -> "真棒，看完啦！"
        else -> "眼睛休息时间到啦"
    }
    val desc = when (type) {
        "daily" -> "今天的动画时间用完啦，明天再来吧。"
        "done" -> "今天的故事看完啦，明天再发现新的故事吧。"
        else -> "看了好多有趣的故事啦！现在起来走一走、喝点水，等会儿再来玩吧。"
    }
    val btn = when (type) {
        "done" -> "回到首页"
        else -> "好呀，回到首页"
    }
    val btnBg = if (type == "rest") Color(0xFF96BD9F) else BrandBlue

    Box(
        Modifier
            .fillMaxSize()
            .background(BgColor)
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = 24.dp),
        contentAlignment = Alignment.Center,
    ) {
        Column(
            Modifier.widthIn(max = 420.dp).fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Box(
                Modifier.size(132.dp).clip(RoundedCornerShape(36.dp)).background(artBg),
                contentAlignment = Alignment.Center,
            ) { Text(emoji, fontSize = 64.sp) }
            Spacer(Modifier.height(26.dp))
            Text(
                title,
                fontSize = 27.sp,
                fontWeight = FontWeight.ExtraBold,
                color = InkColor,
                textAlign = TextAlign.Center,
            )
            Spacer(Modifier.height(12.dp))
            Text(
                desc,
                fontSize = 16.sp,
                fontWeight = FontWeight.Medium,
                color = SubColor,
                textAlign = TextAlign.Center,
                lineHeight = 26.sp,
            )
            Spacer(Modifier.height(30.dp))
            VCtaButton(
                text = btn,
                modifier = Modifier.fillMaxWidth(),
                height = 60.dp,
                background = btnBg,
                onClick = onHome,
            )
        }
    }
}
