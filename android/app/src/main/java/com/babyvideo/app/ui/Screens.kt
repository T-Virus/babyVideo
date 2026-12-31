package com.babyvideo.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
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
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel
import kotlinx.coroutines.launch

// ============================================================
// 宝宝端：启动加载页 / 首次设置（只填生日）页面
// 首页、分类、收藏、合集、家长设置、结束页见 KidHome / KidBrowse /
// KidCollection / KidSettings / KidEnd / KidEpisodeSheet
// ============================================================

@Composable
fun LoadingScreen() {
    Box(Modifier.fillMaxSize().background(BgColor), contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Box(
                Modifier.size(92.dp).clip(CircleShape).background(BrandBlueSoft),
                contentAlignment = Alignment.Center,
            ) { Text("👶", fontSize = 44.sp) }
            Spacer(Modifier.height(18.dp))
            CircularProgressIndicator(color = BrandBlue, strokeWidth = 4.dp, modifier = Modifier.size(36.dp))
            Spacer(Modifier.height(12.dp))
            Text("正在连接服务端…", color = SubColor, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}

/** 首启设置：只需填写宝宝出生年月日，服务端地址与授权均不需要 */
@Composable
fun SetupScreen(
    vm: BabyViewModel,
    offline: String?,
    onRetry: () -> Unit,
) {
    var year by remember { mutableStateOf("2023") }
    var month by remember { mutableStateOf("6") }
    var day by remember { mutableStateOf("1") }
    var err by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    val submit: () -> Unit = {
        val y = year.trim().toIntOrNull() ?: 0
        val m = month.trim().toIntOrNull() ?: 0
        val d = day.trim().toIntOrNull() ?: 0
        val date = if (y in 1900..2200 && m in 1..12 && d in 1..31) {
            runCatching { java.time.LocalDate.of(y, m, d) }.getOrNull()
        } else null
        if (date == null || date.year < 2018 || date.isAfter(java.time.LocalDate.now())) {
            err = "请选择宝宝的真实出生年月日"
        } else {
            busy = true
            err = null
            scope.launch {
                val msg = vm.firstTimeSetup("%04d-%02d-%02d".format(y, m, d))
                busy = false
                if (msg != null) err = msg
            }
        }
    }

    Box(
        Modifier.fillMaxSize().background(BgColor).statusBarsPadding().navigationBarsPadding(),
        contentAlignment = Alignment.Center,
    ) {
        Column(
            Modifier
                .widthIn(max = 560.dp)
                .fillMaxSize()
                .padding(horizontal = 20.dp, vertical = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Box(
                Modifier.size(84.dp).clip(RoundedCornerShape(26.dp)).background(YellowSoft),
                contentAlignment = Alignment.Center,
            ) { Text("👶", fontSize = 42.sp) }
            Spacer(Modifier.height(16.dp))
            Text("宝宝动画", fontSize = 30.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
            Spacer(Modifier.height(6.dp))
            Text("只需填写出生年月日，就能看到适合当前年龄的动画啦", fontSize = 15.sp, color = SubColor, textAlign = TextAlign.Center)

            if (offline != null) {
                Spacer(Modifier.height(16.dp))
                Banner("⚠️ 连接服务端失败：$offline", ErrorSoft, ErrorColor)
                Spacer(Modifier.height(16.dp))
                VCtaButton("↻ 重试连接", modifier = Modifier.fillMaxWidth(), height = 56.dp, onClick = onRetry)
            } else {
                Spacer(Modifier.height(20.dp))
                Column(Modifier.fillMaxWidth().vCard(28.dp).padding(20.dp)) {
                    Text("宝宝的生日", fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
                    Spacer(Modifier.height(6.dp))
                    Text("格式 YYYY-MM-DD，用于计算年龄与分区（启蒙/探索/进阶/成长）", fontSize = 14.sp, color = SubColor)
                    Spacer(Modifier.height(18.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        DateField("年", year, { year = it }, Modifier.weight(1.1f))
                        DateField("月", month, { month = it }, Modifier.weight(0.9f))
                        DateField("日", day, { day = it }, Modifier.weight(0.9f))
                    }
                }
                if (err != null) {
                    Spacer(Modifier.height(14.dp))
                    Banner("⚠️ $err", ErrorSoft, ErrorColor)
                }
                Spacer(Modifier.height(24.dp))
                VCtaButton(
                    text = if (busy) "正在保存…" else "确定，开始看动画",
                    modifier = Modifier.fillMaxWidth(),
                    enabled = !busy,
                    height = 60.dp,
                    onClick = submit,
                )
            }
            Spacer(Modifier.height(14.dp))
            Text("内容来自家庭服务端 · 无广告", fontSize = 14.sp, color = MutedColor, textAlign = TextAlign.Center)
        }
    }
}

@Composable
private fun DateField(
    label: String,
    value: String,
    onChange: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        Text(label, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = SubColor)
        Spacer(Modifier.height(6.dp))
        KidField(
            value = value,
            onChange = onChange,
            placeholder = label,
            modifier = Modifier.fillMaxWidth(),
            keyboardType = KeyboardType.Number,
        )
    }
}

@Composable
private fun Banner(text: String, bg: Color, fg: Color) {
    Box(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(bg).padding(14.dp)
    ) {
        Text(text, color = fg, fontSize = 15.sp, fontWeight = FontWeight.Bold, lineHeight = 22.sp)
    }
}
