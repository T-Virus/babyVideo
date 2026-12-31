package com.babyvideo.app.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.R
import com.babyvideo.app.data.Core
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.YearMonth
import java.util.Calendar

// ============================================================
// 宝宝端：启动加载页 / 首次设置（生日滚轮引导）页面（V3 原型主题）
// 首页、分类、收藏、合集、选集、结束页、家长 PIN 门禁见
// KidHome / KidBrowse / KidCollection / KidEpisodeSheet / KidEnd / KidParentPin
// ============================================================

@Composable
fun LoadingScreen() {
    KdSkyBackground {
        Column(
            Modifier.fillMaxSize(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            KdBrand()
            Spacer(Modifier.height(22.dp))
            Box(
                Modifier.size(84.dp).clip(RoundedCornerShape(28.dp)).background(Color(0xFFFFFDF7)),
                contentAlignment = Alignment.Center,
            ) {
                Image(
                    painter = painterResource(id = R.drawable.kid_bunny),
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize(),
                )
            }
            Spacer(Modifier.height(18.dp))
            CircularProgressIndicator(color = KdCoral, strokeWidth = 4.dp, modifier = Modifier.size(32.dp))
            Spacer(Modifier.height(12.dp))
            Text("正在连接服务端…", color = KdInkSoft, fontSize = 14.sp, fontWeight = FontWeight.Bold)
        }
    }
}

/** 首启设置（V3 生日引导）：年 / 月 / 日滚轮 + 分区与时长实时预览 */
@Composable
fun SetupScreen(
    vm: BabyViewModel,
    offline: String?,
    onRetry: () -> Unit,
) {
    val today = remember { LocalDate.now() }
    val currentYear = today.year
    val years = remember(currentYear) { (currentYear - 11..currentYear).toList() }
    var year by remember { mutableStateOf((currentYear - 2).coerceAtLeast(2018)) }
    var month by remember { mutableStateOf(6) }
    var day by remember { mutableStateOf(1) }
    var err by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    val maxDay = remember(year, month) { YearMonth.of(year, month).lengthOfMonth() }
    val safeDay = day.coerceIn(1, maxDay)

    val previewText = remember(year, month, safeDay) {
        val birth = "%04d-%02d-%02d".format(year, month, safeDay)
        val age = Core.computeAge(birth)
        val zone = Core.zoneOf(age)
        val rule = Core.ruleOf(zone)
        buildString {
            append("${age.years} 岁")
            if (age.months > 0) append(" ${age.months} 个月")
            append(" · ${zone}分区 · 每天最多 ${rule.dailySec / 60} 分钟 · 单次 ${rule.onceSec / 60} 分钟")
        }
    }

    val submit: () -> Unit = {
        val date = runCatching { LocalDate.of(year, month, safeDay) }.getOrNull()
        if (date == null || date.isAfter(today)) {
            err = "请选择宝宝的真实出生年月日"
        } else {
            busy = true
            err = null
            scope.launch {
                val msg = vm.firstTimeSetup("%04d-%02d-%02d".format(year, month, safeDay))
                busy = false
                if (msg != null) err = msg
            }
        }
    }

    KdSkyBackground {
        Column(
            Modifier
                .widthIn(max = 560.dp)
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp)
        ) {
            Spacer(Modifier.height(8.dp))
            KdBrand()
            Spacer(Modifier.height(10.dp))
            // 气泡 + 三张小插画
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Box(
                        Modifier
                            .clip(RoundedCornerShape(topStart = 18.dp, topEnd = 18.dp, bottomEnd = 18.dp, bottomStart = 4.dp))
                            .background(Color(0xFFFFFDF7))
                            .padding(horizontal = 12.dp, vertical = 8.dp)
                    ) {
                        Text("嗨，宝贝！", fontSize = 14.sp, fontWeight = FontWeight.ExtraBold, color = KdInkStrong)
                    }
                    Spacer(Modifier.height(8.dp))
                    Text("欢迎来到 BabyVideo", fontSize = 10.5.sp, fontWeight = FontWeight.Bold, color = Color(0xFF8B6B50))
                    Spacer(Modifier.height(2.dp))
                    Text(
                        "宝贝的生日是哪一天？",
                        fontSize = 22.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = KdInkStrong,
                        lineHeight = 28.sp,
                    )
                }
                Spacer(Modifier.width(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                    listOf(R.drawable.kid_bunny, R.drawable.kid_star, R.drawable.kid_moon).forEach { art ->
                        Box(
                            Modifier
                                .size(42.dp)
                                .clip(RoundedCornerShape(14.dp))
                                .background(Color(0xFFFFFDF7))
                        ) {
                            Image(
                                painter = painterResource(id = art),
                                contentDescription = null,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxSize(),
                            )
                        }
                    }
                }
            }
            Spacer(Modifier.height(14.dp))

            if (offline != null) {
                Box(
                    Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(26.dp))
                        .background(Brush.verticalGradient(listOf(KdPaperTop, KdPaperBottom)))
                        .padding(16.dp)
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("暂时连不上家里的服务端", fontSize = 18.sp, fontWeight = FontWeight.ExtraBold, color = KdInkStrong)
                        Spacer(Modifier.height(6.dp))
                        Text(
                            offline,
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = KdInkSoft,
                            textAlign = TextAlign.Center,
                            lineHeight = 19.sp,
                        )
                        Spacer(Modifier.height(14.dp))
                        KdCtaButton(
                            text = "重试连接",
                            enabled = true,
                            height = 54.dp,
                            showPlay = false,
                            onClick = onRetry,
                        )
                    }
                }
            } else {
                Column(
                    Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(28.dp))
                        .background(Brush.verticalGradient(listOf(KdPaperTop, KdPaperBottom)))
                        .padding(horizontal = 14.dp, vertical = 16.dp)
                ) {
                    Text(
                        "欢迎来到 BabyVideo",
                        fontSize = 10.5.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color(0xFF8B6B50),
                        modifier = Modifier.fillMaxWidth(),
                        textAlign = TextAlign.Center,
                    )
                    Spacer(Modifier.height(2.dp))
                    Text(
                        "选一选宝宝的生日",
                        fontSize = 20.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = KdInkStrong,
                        modifier = Modifier.fillMaxWidth(),
                        textAlign = TextAlign.Center,
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "我们会按生日算出年龄和分区，准备好今天能看的故事。",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = KdInkSoft,
                        textAlign = TextAlign.Center,
                        lineHeight = 18.sp,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Spacer(Modifier.height(14.dp))
                    Row(
                        Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.Top,
                    ) {
                        KdWheel(
                            value = "$year",
                            unit = "年",
                            modifier = Modifier.weight(1.25f),
                            onUp = {
                                val idx = years.indexOf(year)
                                if (idx >= 0 && idx < years.size - 1) {
                                    year = years[idx + 1]
                                    day = day.coerceAtMost(YearMonth.of(year, month).lengthOfMonth())
                                }
                            },
                            onDown = {
                                val idx = years.indexOf(year)
                                if (idx > 0) {
                                    year = years[idx - 1]
                                    day = day.coerceAtMost(YearMonth.of(year, month).lengthOfMonth())
                                }
                            },
                        )
                        KdWheel(
                            value = "%02d".format(month),
                            unit = "月",
                            modifier = Modifier.weight(1f),
                            onUp = {
                                month = if (month >= 12) 1 else month + 1
                                day = day.coerceAtMost(YearMonth.of(year, month).lengthOfMonth())
                            },
                            onDown = {
                                month = if (month <= 1) 12 else month - 1
                                day = day.coerceAtMost(YearMonth.of(year, month).lengthOfMonth())
                            },
                        )
                        KdWheel(
                            value = "%02d".format(safeDay),
                            unit = "日",
                            modifier = Modifier.weight(1f),
                            onUp = { day = if (safeDay >= maxDay) 1 else safeDay + 1 },
                            onDown = { day = if (safeDay <= 1) maxDay else safeDay - 1 },
                        )
                    }
                    Spacer(Modifier.height(12.dp))
                    // 分区 / 时长预览
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(999.dp))
                            .background(Color(0xFFFFF3E2))
                            .padding(horizontal = 12.dp, vertical = 9.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(Modifier.size(8.dp).clip(CircleShape).background(KdCoral))
                        Spacer(Modifier.width(8.dp))
                        Text(
                            previewText,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = KdInk,
                            lineHeight = 16.sp,
                        )
                    }
                    if (err != null) {
                        Spacer(Modifier.height(10.dp))
                        Text(
                            "⚠ $err",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFFC4472B),
                            textAlign = TextAlign.Center,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                    Spacer(Modifier.height(14.dp))
                    KdCtaButton(
                        text = if (busy) "正在保存…" else "确定，开始看动画",
                        modifier = Modifier.fillMaxWidth(),
                        enabled = !busy,
                        height = 56.dp,
                        showPlay = true,
                        onClick = submit,
                    )
                    Spacer(Modifier.height(10.dp))
                    Text(
                        "以后可以在家长中心修改生日",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = KdInkMuted,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
            Spacer(Modifier.height(12.dp))
            Text(
                "内容来自家庭服务端 · 无广告",
                fontSize = 11.5.sp,
                fontWeight = FontWeight.SemiBold,
                color = KdInkMuted,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable
private fun KdWheel(
    value: String,
    unit: String,
    onUp: () -> Unit,
    onDown: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        KdClayBox(
            modifier = Modifier.size(34.dp),
            shape = CircleShape,
            edge = KdEdgeSoft,
            edgeSize = 3.dp,
            gradient = listOf(Color(0xFFFFFEF9), Color(0xFFFFF2DD)),
            onClick = onUp,
        ) {
            KdGlyphIcon(KdGlyph.ArrowDown, color = KdInkSoft, size = 14.dp, modifier = Modifier.rotate(180f))
        }
        Spacer(Modifier.height(6.dp))
        Box(
            Modifier
                .fillMaxWidth()
                .height(54.dp)
                .clip(RoundedCornerShape(18.dp))
                .background(Color(0xFFFFF7EA))
                .border(1.dp, KdCreamLine, RoundedCornerShape(18.dp)),
            contentAlignment = Alignment.Center,
        ) {
            Text(value, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = KdInkStrong)
        }
        Spacer(Modifier.height(6.dp))
        KdClayBox(
            modifier = Modifier.size(34.dp),
            shape = CircleShape,
            edge = KdEdgeSoft,
            edgeSize = 3.dp,
            gradient = listOf(Color(0xFFFFFEF9), Color(0xFFFFF2DD)),
            onClick = onDown,
        ) {
            KdGlyphIcon(KdGlyph.ArrowDown, color = KdInkSoft, size = 14.dp)
        }
        Spacer(Modifier.height(4.dp))
        Text(unit, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = KdInkMuted)
    }
}
