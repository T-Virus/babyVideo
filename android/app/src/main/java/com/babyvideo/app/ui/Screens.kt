package com.babyvideo.app.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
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
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.R
import com.babyvideo.app.data.Core
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.YearMonth

// ============================================================
// 宝宝端：启动加载页 / 首次设置（生日滚轮引导，严格对齐 Web app/birthday/birthday-view.tsx）
// ============================================================

@Composable
fun LoadingScreen() {
    KpRoot { compact ->
        Box(
            Modifier.fillMaxSize().background(
                Brush.verticalGradient(listOf(Color(0xFFB8E7FC), Color(0xFFDDF4FF), Color(0xFFFFF4E2)))
            )
        ) {
            Column(
                Modifier.fillMaxSize(),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                KpBrand(compact = compact)
                Spacer(Modifier.height(if (compact) 18.dp else 26.dp))
                Box(
                    Modifier.size(if (compact) 84.dp else 128.dp)
                        .clip(RoundedCornerShape(if (compact) 28.dp else 42.dp)).background(Color(0xFFFFFDF7)),
                    contentAlignment = Alignment.Center,
                ) {
                    Image(
                        painter = painterResource(id = R.drawable.kid_bunny),
                        contentDescription = null,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize(),
                    )
                }
                Spacer(Modifier.height(if (compact) 16.dp else 24.dp))
                CircularProgressIndicator(
                    color = KpCoral, strokeWidth = 4.dp,
                    modifier = Modifier.size(if (compact) 30.dp else 40.dp),
                )
                Spacer(Modifier.height(if (compact) 10.dp else 14.dp))
                Text(
                    "正在准备今天的故事…",
                    color = KpInkSoft,
                    fontSize = if (compact) 14.sp else 21.sp,
                    fontWeight = FontWeight(700),
                )
            }
        }
    }
}

@Composable
fun SetupScreen(
    vm: BabyViewModel,
    offline: String?,
    onRetry: () -> Unit,
    editing: Boolean = false,
    initialBirthday: String = "",
    onSaved: (() -> Unit)? = null,
    onHome: (() -> Unit)? = null,
) {
    val today = remember { LocalDate.now() }
    val currentYear = today.year
    val years = remember(currentYear) { (currentYear - 11..currentYear).toList() }
    val initParts = remember(initialBirthday) { initialBirthday.split("-").mapNotNull { it.toIntOrNull() } }
    var year by remember {
        mutableStateOf(
            initParts.getOrNull(0)?.coerceIn(years.first(), years.last()) ?: (currentYear - 2).coerceAtLeast(2018)
        )
    }
    var month by remember { mutableStateOf(initParts.getOrNull(1)?.coerceIn(1, 12) ?: 6) }
    var day by remember { mutableStateOf(initParts.getOrNull(2)?.coerceIn(1, 31) ?: 1) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    // 家长中心修改生日：点击品牌头部返回宝宝端首页；首次引导没有首页可回，不启用点击
    val brandClick = if (onHome != null) {
        Modifier.clickable(
            interactionSource = remember { MutableInteractionSource() },
            indication = null,
            onClick = onHome,
        )
    } else Modifier

    val dim = remember(year, month) { YearMonth.of(year, month).lengthOfMonth() }
    val safeDay = day.coerceIn(1, dim)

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

    val stepYear: (Int) -> Unit = { delta ->
        if (!busy) {
            year = (year + delta).coerceIn(years.first(), years.last())
            day = day.coerceIn(1, YearMonth.of(year, month).lengthOfMonth())
        }
    }
    val stepMonth: (Int) -> Unit = { delta ->
        if (!busy) {
            var y = year
            var m = month + delta
            if (m < 1) {
                if (y > years.first()) { y -= 1; m = 12 }
            } else if (m > 12) {
                if (y < years.last()) { y += 1; m = 1 }
            }
            year = y
            month = if (m < 1 || m > 12) month else m
            day = day.coerceIn(1, YearMonth.of(year, month).lengthOfMonth())
        }
    }
    val stepDay: (Int) -> Unit = { delta ->
        if (!busy) day = (day + delta).coerceIn(1, YearMonth.of(year, month).lengthOfMonth())
    }
    val confirm: () -> Unit = {
        if (!busy) {
            if (safeDay > YearMonth.of(year, month).lengthOfMonth()) {
                kpToast("请选择有效的日期")
            } else {
                busy = true
                val value = "%04d-%02d-%02d".format(year, month, safeDay)
                scope.launch {
                    if (editing) {
                        // 家长中心修改生日：与 Web /birthday?from=settings 一致，走 PATCH /api/settings
                        val msg = vm.saveSettings(birthday = value)
                        busy = false
                        if (msg != null) {
                            kpToast("未通过后台授权或保存失败，生日未修改")
                        } else {
                            onSaved?.invoke()
                        }
                    } else {
                        val msg = vm.firstTimeSetup(value)
                        busy = false
                        if (msg != null) {
                            kpToast("保存失败，请检查网络后重试")
                        }
                    }
                }
            }
        }
    }

    KpRoot { compact ->
        Box(
            Modifier.fillMaxSize().background(
                Brush.verticalGradient(listOf(Color(0xFFB9E8FD), Color(0xFFE1F6FF), Color(0xFFFFF3DE)))
            )
        ) {
            // 太阳光晕 + 云朵（与 Web 一致：宽/紧凑同一组位置，超出部分由屏幕裁掉）
            Box(
                Modifier.align(Alignment.TopEnd).offset(x = 80.dp, y = (-180).dp)
                    .size(560.dp)
            ) {
                androidx.compose.foundation.Canvas(Modifier.fillMaxSize()) {
                    drawCircle(
                        brush = Brush.radialGradient(
                            colors = listOf(Color(0xEBFFF7C9), Color(0x00FFF7C9)),
                            center = Offset(size.width / 2f, size.height / 2f),
                            radius = size.width / 2f,
                        ),
                        radius = size.width / 2f, center = Offset(size.width / 2f, size.height / 2f),
                    )
                }
            }
            KpCloud(Modifier.offset(640.dp, 74.dp).graphicsLayer { alpha = 0.55f; scaleX = 0.72f; scaleY = 0.72f })
            KpCloud(Modifier.offset(40.dp, 450.dp).graphicsLayer { alpha = 0.55f; scaleX = 0.7f; scaleY = 0.7f })

            if (compact) {
                Column(Modifier.fillMaxSize()) {
                    Row(
                        Modifier.statusBarsPadding().padding(start = 18.dp, top = 14.dp).then(brandClick),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        KpBrandLogo(38.dp)
                        Spacer(Modifier.width(13.dp))
                        Text("BabyVideo", color = KpInk, fontSize = 22.sp, fontWeight = FontWeight(800), letterSpacing = 0.2.sp)
                    }
                    Column(
                        Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState())
                    ) {
                        BirthScene(compact = true)
                        BirthCard(
                            compact = true, offline = offline, onRetry = onRetry,
                            year = year, month = month, day = safeDay, years = years,
                            yPrev = years[(years.indexOf(year) - 1).coerceIn(0, years.size - 1)],
                            yNext = years[(years.indexOf(year) + 1).coerceIn(0, years.size - 1)],
                            mPrev = ((month - 2 + 12) % 12) + 1, mNext = (month % 12) + 1,
                            dPrev = ((safeDay - 2 + dim) % dim) + 1, dNext = (safeDay % dim) + 1,
                            previewText = previewText, busy = busy,
                            onStepYear = stepYear, onStepMonth = stepMonth, onStepDay = stepDay,
                            onConfirm = confirm,
                        )
                    }
                }
            } else {
                Row(
                    Modifier.offset(48.dp, 36.dp).then(brandClick),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    KpBrandLogo(58.dp)
                    Spacer(Modifier.width(13.dp))
                    Text("BabyVideo", color = KpInk, fontSize = 36.sp, fontWeight = FontWeight(800), letterSpacing = 0.2.sp)
                }
                BirthScene(compact = false)
                Box(
                    Modifier.align(Alignment.TopEnd).padding(top = 106.dp, end = 72.dp).width(660.dp)
                ) {
                    BirthCard(
                        compact = false, offline = offline, onRetry = onRetry,
                        year = year, month = month, day = safeDay, years = years,
                        yPrev = years[(years.indexOf(year) - 1).coerceIn(0, years.size - 1)],
                        yNext = years[(years.indexOf(year) + 1).coerceIn(0, years.size - 1)],
                        mPrev = ((month - 2 + 12) % 12) + 1, mNext = (month % 12) + 1,
                        dPrev = ((safeDay - 2 + dim) % dim) + 1, dNext = (safeDay % dim) + 1,
                        previewText = previewText, busy = busy,
                        onStepYear = stepYear, onStepMonth = stepMonth, onStepDay = stepDay,
                        onConfirm = confirm,
                    )
                }
            }
        }
    }
}

@Composable
private fun BirthArt(res: Int, w: Dp, h: Dp, radius: Dp, rotation: Float, ring: Dp) {
    Box(
        Modifier
            .size(w + ring * 2, h + ring * 2)
            .rotate(rotation),
        contentAlignment = Alignment.Center,
    ) {
        Box(
            Modifier.size(w + ring * 2, h + ring * 2).clip(RoundedCornerShape(radius + ring))
                .background(Color(0xB8FFFFFF))
        )
    }
    Box(
        Modifier
            .size(w + ring * 2, h + ring * 2)
            .rotate(rotation),
        contentAlignment = Alignment.Center,
    ) {
        Box(
            Modifier.size(w, h).shadow(12.dp, RoundedCornerShape(radius), clip = false, ambientColor = Color(0x386E4B30), spotColor = Color(0x386E4B30))
                .clip(RoundedCornerShape(radius)).background(Color.White)
        ) {
            Image(
                painter = painterResource(res), contentDescription = null,
                contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize(),
            )
        }
    }
}

@Composable
private fun BirthScene(compact: Boolean) {
    if (compact) {
        BoxWithConstraints(Modifier.fillMaxWidth().height(210.dp)) {
            val w = maxWidth
            // 气泡
            Box(
                Modifier.offset(18.dp, 18.dp).rotate(-3f)
                    .clip(RoundedCornerShape(topStart = 20.dp, topEnd = 20.dp, bottomEnd = 20.dp, bottomStart = 6.dp))
                    .background(Color(0xFFFFFDF7)).padding(horizontal = 16.dp, vertical = 8.dp)
            ) {
                Text("嗨，宝贝！", color = KpInkStrong, fontSize = 20.sp, fontWeight = FontWeight(900))
            }
            // 三张倾斜插画
            Box(Modifier.offset(x = w * 0.16f, y = 92.dp)) { BirthArt(R.drawable.kid_bunny, 104.dp, 80.dp, 22.dp, -6f, 5.dp) }
            Box(Modifier.offset(x = w * 0.41f, y = 60.dp)) { BirthArt(R.drawable.kid_star, 94.dp, 74.dp, 22.dp, 5f, 5.dp) }
            Box(Modifier.offset(x = w * 0.66f, y = 104.dp)) { BirthArt(R.drawable.kid_moon, 102.dp, 78.dp, 22.dp, -3f, 5.dp) }
            Spark(Modifier.offset(x = w * 0.54f, y = 34.dp), 16.dp, Color(0xFFFFE072), 5.dp, 0.25f)
            Spark(Modifier.offset(x = w * 0.09f, y = 176.dp), 12.dp, Color(0xFFFFB0B0), 4.dp, 0.24f)
            Spark(Modifier.offset(x = w * 0.88f, y = 180.dp), 14.dp, Color(0xFFA8E4C3), 5.dp, 0.25f)
        }
    } else {
        Box(Modifier.fillMaxSize()) {
            // 气泡
            Box(
                Modifier.offset(108.dp, 162.dp).rotate(-3f)
                    .clip(RoundedCornerShape(topStart = 38.dp, topEnd = 38.dp, bottomEnd = 38.dp, bottomStart = 10.dp))
                    .background(Color(0xFFFFFDF7)).padding(horizontal = 30.dp, vertical = 15.dp)
            ) {
                Text("嗨，宝贝！", color = KpInkStrong, fontSize = 38.sp, fontWeight = FontWeight(900))
            }
            Box(Modifier.offset(x = 116.dp, y = 300.dp)) { BirthArt(R.drawable.kid_bunny, 350.dp, 256.dp, 40.dp, -7f, 8.dp) }
            Box(Modifier.offset(x = 410.dp, y = 232.dp)) { BirthArt(R.drawable.kid_star, 300.dp, 226.dp, 40.dp, 6f, 8.dp) }
            Box(Modifier.offset(x = 330.dp, y = 548.dp)) { BirthArt(R.drawable.kid_moon, 330.dp, 238.dp, 40.dp, -3f, 8.dp) }
            Spark(Modifier.offset(496.dp, 150.dp), 26.dp, Color(0xFFFFE072), 8.dp, 0.25f)
            Spark(Modifier.offset(84.dp, 606.dp), 20.dp, Color(0xFFFFB0B0), 7.dp, 0.24f)
            Spark(Modifier.offset(702.dp, 646.dp), 24.dp, Color(0xFFA8E4C3), 8.dp, 0.25f)
        }
    }
}

@Composable
private fun Spark(modifier: Modifier, size: Dp, color: Color, ring: Dp, ringAlpha: Float) {
    Box(modifier.size(size + ring * 2), contentAlignment = Alignment.Center) {
        Box(
            Modifier.size(size + ring * 2).clip(CircleShape).background(color.copy(alpha = ringAlpha))
        )
        Box(Modifier.size(size).clip(CircleShape).background(color))
    }
}

@Composable
private fun BirthCard(
    compact: Boolean,
    offline: String?,
    onRetry: () -> Unit,
    year: Int,
    month: Int,
    day: Int,
    years: List<Int>,
    yPrev: Int,
    yNext: Int,
    mPrev: Int,
    mNext: Int,
    dPrev: Int,
    dNext: Int,
    previewText: String,
    busy: Boolean,
    onStepYear: (Int) -> Unit,
    onStepMonth: (Int) -> Unit,
    onStepDay: (Int) -> Unit,
    onConfirm: () -> Unit,
) {
    val shape = RoundedCornerShape(if (compact) 30.dp else 50.dp)
    Column(
        Modifier
            .then(if (compact) Modifier.fillMaxWidth().padding(start = 14.dp, end = 14.dp, top = 4.dp).padding(bottom = 20.dp)
            else Modifier.fillMaxWidth().heightInMin(812.dp))
            .shadow(if (compact) 14.dp else 24.dp, shape, clip = false, ambientColor = Color(0x40784E1C), spotColor = Color(0x40784E1C))
            .clip(shape)
            .background(Brush.verticalGradient(listOf(Color(0xFFFFFCF6), Color(0xFFFFF8EC))))
            .padding(
                start = if (compact) 18.dp else 50.dp, end = if (compact) 18.dp else 50.dp,
                top = if (compact) 20.dp else 42.dp, bottom = if (compact) 18.dp else 34.dp,
            )
    ) {
        if (offline != null) {
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                Spacer(Modifier.height(if (compact) 8.dp else 40.dp))
                Box(
                    Modifier.size(if (compact) 112.dp else 168.dp).clip(RoundedCornerShape(if (compact) 34.dp else 54.dp)).background(Color(0xFFFFF3D6)),
                    contentAlignment = Alignment.Center,
                ) { Box(Modifier.size(if (compact) 76.dp else 112.dp)) { KpArtError() } }
                Spacer(Modifier.height(if (compact) 14.dp else 24.dp))
                Text("暂时连不上家里的服务端", color = KpInkStrong, fontSize = if (compact) 23.sp else 42.sp, fontWeight = FontWeight(900), textAlign = TextAlign.Center)
                Spacer(Modifier.height(if (compact) 8.dp else 14.dp))
                Text(
                    offline, color = KpInkSoft, fontSize = if (compact) 13.5.sp else 22.sp, fontWeight = FontWeight(700),
                    lineHeight = if (compact) 21.6.sp else 36.3.sp, textAlign = TextAlign.Center,
                )
                Spacer(Modifier.height(if (compact) 18.dp else 26.dp))
                KpCta(text = "重试连接", compact = compact, showPlay = false, onClick = onRetry)
            }
            return@Column
        }
        Text(
            "欢迎来到 BabyVideo", color = Color(0xFF8C6A4B),
            fontSize = if (compact) 12.sp else 20.sp, fontWeight = FontWeight(800),
            letterSpacing = if (compact) 0.6.sp else 1.2.sp,
        )
        Spacer(Modifier.height(if (compact) 7.dp else 12.dp))
        Text(
            "宝贝的生日是哪一天？", color = KpInkStrong,
            fontSize = if (compact) 26.sp else 48.sp, fontWeight = FontWeight(900),
            lineHeight = if (compact) 32.5.sp else 56.6.sp,
            letterSpacing = if (compact) (-0.3).sp else (-0.8).sp,
        )
        Spacer(Modifier.height(if (compact) 8.dp else 14.dp))
        Text(
            "只需填写出生年月日，就能看到适合当前年龄的动画啦", color = KpInkSoft,
            fontSize = if (compact) 13.sp else 21.sp, fontWeight = FontWeight(700),
            lineHeight = if (compact) 20.15.sp else 33.6.sp,
        )
        Spacer(Modifier.height(if (compact) 14.dp else 24.dp))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(if (compact) 8.dp else 16.dp)) {
            BirthWheel(
                compact = compact, prev = "$yPrev", cur = "$year", next = "$yNext", unit = "年",
                modifier = Modifier.weight(1f),
                onUp = { onStepYear(-1) }, onDown = { onStepYear(1) },
            )
            BirthWheel(
                compact = compact, prev = "$mPrev", cur = "$month", next = "$mNext", unit = "月",
                modifier = Modifier.weight(1f),
                onUp = { onStepMonth(-1) }, onDown = { onStepMonth(1) },
            )
            BirthWheel(
                compact = compact, prev = "$dPrev", cur = "$day", next = "$dNext", unit = "日",
                modifier = Modifier.weight(1f),
                onUp = { onStepDay(-1) }, onDown = { onStepDay(1) },
            )
        }
        Spacer(Modifier.height(if (compact) 12.dp else 18.dp))
        // 分区预览
        Row(
            Modifier.fillMaxWidth().heightInMin(if (compact) 44.dp else 62.dp)
                .clip(RoundedCornerShape(if (compact) 16.dp else 24.dp)).background(Color(0xFFEAF4E3))
                .padding(horizontal = if (compact) 10.dp else 18.dp, vertical = if (compact) 8.dp else 11.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(Modifier.size(if (compact) 10.dp else 14.dp).clip(CircleShape).background(Color(0xFF6CBF77)))
            Spacer(Modifier.width(if (compact) 7.dp else 10.dp))
            Text(
                previewText, color = Color(0xFF3F5F47),
                fontSize = if (compact) 12.sp else 18.sp, fontWeight = FontWeight(800),
                lineHeight = if (compact) 17.4.sp else 26.1.sp,
            )
        }
        Spacer(Modifier.height(if (compact) 12.dp else 18.dp))
        KpCta(
            text = if (busy) "正在保存…" else "确定，开始看动画",
            compact = compact, enabled = !busy, showPlay = true,
            modifier = Modifier.fillMaxWidth(), onClick = onConfirm,
        )
        Spacer(Modifier.height(if (compact) 10.dp else 16.dp))
        Text(
            "生日只在第一次使用时填写，之后可由家长在家长中心修改",
            color = KpInkMuted, fontSize = if (compact) 11.sp else 16.sp, fontWeight = FontWeight(700),
            lineHeight = if (compact) 16.5.sp else 24.sp, textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

private fun Modifier.heightInMin(min: Dp): Modifier = this.then(Modifier.height(min))

@Composable
private fun BirthWheel(
    compact: Boolean,
    prev: String,
    cur: String,
    next: String,
    unit: String,
    modifier: Modifier = Modifier,
    onUp: () -> Unit,
    onDown: () -> Unit,
) {
    val shape = RoundedCornerShape(if (compact) 22.dp else 34.dp)
    val upNow = rememberUpdatedState(onUp)
    val downNow = rememberUpdatedState(onDown)
    // 触摸滑动一档所需距离：紧凑 30dp / 宽屏 46dp
    val stepPx = with(LocalDensity.current) { (if (compact) 30.dp else 46.dp).toPx() }
    Box(
        modifier.height(if (compact) 176.dp else 254.dp).clip(shape).background(Color(0xFFFFF4E1))
            // 支持在滚轮上直接上下滑动选择（与箭头点击并存）
            .pointerInput(stepPx) {
                var acc = 0f
                detectVerticalDragGestures(
                    onDragStart = { acc = 0f },
                    onDragEnd = { acc = 0f },
                    onDragCancel = { acc = 0f },
                ) { change, dragAmount ->
                    change.consume()
                    acc += dragAmount
                    // 手指下滑（dragAmount > 0）把上方一档拖到中间 → 上一档；上滑 → 下一档
                    while (acc >= stepPx) {
                        acc -= stepPx
                        upNow.value()
                    }
                    while (acc <= -stepPx) {
                        acc += stepPx
                        downNow.value()
                    }
                }
            }
    ) {
        Column(
            Modifier.fillMaxSize().padding(horizontal = if (compact) 4.dp else 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            // ▲
            Box(
                Modifier.fillMaxWidth().height(if (compact) 28.dp else 38.dp)
                    .clip(RoundedCornerShape(if (compact) 10.dp else 14.dp))
                    .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null, onClick = onUp),
                contentAlignment = Alignment.Center,
            ) {
                Text("▲", color = Color(0xFFB58B5E), fontSize = if (compact) 13.sp else 19.sp, fontWeight = FontWeight(900))
            }
            Text(
                prev, color = Color(0xFFC7AC8D),
                fontSize = if (compact) 14.sp else 24.sp, fontWeight = FontWeight(800),
                lineHeight = if (compact) 19.6.sp else 33.6.sp,
                modifier = Modifier.height(if (compact) 22.dp else 34.dp),
            )
            Text(
                cur, color = KpInkStrong,
                fontSize = if (compact) 34.sp else 54.sp, fontWeight = FontWeight(800),
                lineHeight = if (compact) 40.8.sp else 64.8.sp,
                modifier = Modifier.height(if (compact) 42.dp else 66.dp),
            )
            Text(
                next, color = Color(0xFFC7AC8D),
                fontSize = if (compact) 14.sp else 24.sp, fontWeight = FontWeight(800),
                lineHeight = if (compact) 19.6.sp else 33.6.sp,
                modifier = Modifier.height(if (compact) 22.dp else 34.dp),
            )
            // ▼
            Box(
                Modifier.fillMaxWidth().height(if (compact) 28.dp else 38.dp)
                    .clip(RoundedCornerShape(if (compact) 10.dp else 14.dp))
                    .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null, onClick = onDown),
                contentAlignment = Alignment.Center,
            ) {
                Text("▼", color = Color(0xFFB58B5E), fontSize = if (compact) 13.sp else 19.sp, fontWeight = FontWeight(900))
            }
        }
        Text(
            unit, color = Color(0xFFB18C66),
            fontSize = if (compact) 10.5.sp else 17.sp, fontWeight = FontWeight(900),
            modifier = Modifier.align(Alignment.BottomEnd).padding(end = if (compact) 8.dp else 16.dp, bottom = if (compact) 8.dp else 14.dp),
        )
    }
}
