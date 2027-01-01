package com.babyvideo.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * 家长门禁（严格对齐 Web app/parent/page.tsx）：
 * 无外框排版：天空渐变 + 云朵 + 右上太阳光晕；居中 PIN 区（锁图标 / 标题 / 说明 / 提示胶囊 /
 * 6 位圆点 / 3×4 数字键盘或键盘输入 / 链接）；支持后台授权密钥重设与验证通过态。
 */
@Composable
fun ParentPinScreen(
    vm: BabyViewModel,
    onBack: () -> Unit,
    onEnterSettings: () -> Unit,
) {
    var checked by remember { mutableStateOf(false) }
    var success by remember { mutableStateOf(false) }
    var pin by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }
    var lockedLeft by remember { mutableStateOf(0) }
    var kbMode by remember { mutableStateOf(false) }
    var recoverMode by remember { mutableStateOf(false) }
    var adminKey by remember { mutableStateOf("") }
    var newPin by remember { mutableStateOf("") }
    var confirmPin by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) {
        // 家长入口每次进入都必须重新输入访问密码，不沿用上次的解锁状态
        vm.logoutParent()
        vm.refreshParentGate()
        if (!vm.parentPinConfigured) {
            onEnterSettings()
        } else {
            checked = true
        }
    }
    LaunchedEffect(lockedLeft) {
        if (lockedLeft > 0) {
            delay(1000)
            lockedLeft = (lockedLeft - 1).coerceAtLeast(0)
        }
    }

    val verify: (String) -> Unit = { p ->
        if (!busy && lockedLeft <= 0) {
            val v = p.trim()
            if (v.isEmpty()) {
                // 不处理
            } else {
                busy = true
                err = null
                scope.launch {
                    val msg = vm.verifyParentPin(v)
                    busy = false
                    if (msg == null) {
                        success = true
                        pin = ""
                    } else {
                        err = msg
                        val m = Regex("(\\d+)\\s*秒").find(msg)
                        if (m != null) lockedLeft = m.groupValues[1].toIntOrNull() ?: 0
                        pin = ""
                    }
                }
            }
        }
    }
    val press: (String) -> Unit = { k ->
        if (!busy && !success && lockedLeft <= 0) {
            if (k == "del") {
                pin = pin.dropLast(1)
            } else if (k != "blank" && pin.length < 6) {
                val next = pin + k
                pin = next
                if (next.length == 6) verify(next)
            }
        }
    }
    val doRecover: () -> Unit = {
        if (!busy) {
            val np = newPin.trim()
            when {
                np.length < 6 || np.length > 32 -> err = "新访问密码需为 6~32 位字符"
                np != confirmPin.trim() -> err = "两次输入的新密码不一致"
                else -> {
                    busy = true
                    err = null
                    scope.launch {
                        val msg = vm.recoverParentPin(adminKey, np)
                        busy = false
                        if (msg == null) {
                            success = true
                            recoverMode = false
                            adminKey = ""
                            newPin = ""
                            confirmPin = ""
                        } else {
                            err = msg
                        }
                    }
                }
            }
        }
    }

    KpRoot { compact ->
        Box(
            Modifier.fillMaxSize().background(
                Brush.verticalGradient(listOf(Color(0xFFB7E6FC), Color(0xFFDFF4FF), Color(0xFFFFF3DE)))
            )
        ) {
            // 太阳光晕 + 云朵（与 Web 一致：宽/紧凑同一组位置，超出部分由屏幕裁掉）
            Box(
                Modifier.align(Alignment.TopEnd).offset(x = 100.dp, y = (-190).dp)
                    .size(560.dp)
            ) {
                KpSunGlow()
            }
            KpCloud(Modifier.offset(120.dp, 86.dp).graphicsLayer { alpha = 0.72f; scaleX = 0.9f; scaleY = 0.9f })
            KpCloud(Modifier.offset(1240.dp, 120.dp).graphicsLayer { alpha = 0.6f; scaleX = 0.7f; scaleY = 0.7f })
            KpCloud(Modifier.offset(200.dp, 760.dp).graphicsLayer { alpha = 0.5f; scaleX = 0.8f; scaleY = 0.8f })
            val cardMod: Modifier = if (compact) {
                Modifier.fillMaxSize().verticalScroll(rememberScrollState())
                    .statusBarsPadding().navigationBarsPadding()
                    .padding(start = 19.dp, end = 19.dp, top = 76.dp, bottom = 32.dp)
            } else {
                Modifier.align(Alignment.Center).fillMaxWidth().padding(start = 28.dp, end = 28.dp, top = 84.dp, bottom = 44.dp)
            }
            if (compact) {
                Column(
                    cardMod,
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    PinCardBody(
                        compact = true, checked = checked, success = success, recoverMode = recoverMode,
                        kbMode = kbMode, pin = pin, busy = busy, err = err, lockedLeft = lockedLeft,
                        adminKey = adminKey, newPin = newPin, confirmPin = confirmPin,
                        onPinChange = { pin = it }, onAdminKey = { adminKey = it.take(200) },
                        onNewPin = { newPin = it.take(32) }, onConfirmPin = { confirmPin = it.take(32) },
                        onPress = press, onVerify = { verify(pin) }, onRecover = doRecover,
                        onToggleKb = { kbMode = !kbMode; err = null; pin = "" },
                        onRecoverMode = { recoverMode = true; err = null; pin = "" },
                        onBackToPad = { recoverMode = false; err = null },
                        onBack = onBack, onEnterSettings = onEnterSettings,
                    )
                }
            } else {
                Box(
                    Modifier.fillMaxSize().padding(start = 28.dp, end = 28.dp, top = 84.dp, bottom = 44.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Column(
                        Modifier.widthIn(max = 560.dp).fillMaxWidth().verticalScroll(rememberScrollState()),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        PinCardBody(
                            compact = false, checked = checked, success = success, recoverMode = recoverMode,
                            kbMode = kbMode, pin = pin, busy = busy, err = err, lockedLeft = lockedLeft,
                            adminKey = adminKey, newPin = newPin, confirmPin = confirmPin,
                            onPinChange = { pin = it }, onAdminKey = { adminKey = it.take(200) },
                            onNewPin = { newPin = it.take(32) }, onConfirmPin = { confirmPin = it.take(32) },
                            onPress = press, onVerify = { verify(pin) }, onRecover = doRecover,
                            onToggleKb = { kbMode = !kbMode; err = null; pin = "" },
                            onRecoverMode = { recoverMode = true; err = null; pin = "" },
                            onBackToPad = { recoverMode = false; err = null },
                            onBack = onBack, onEnterSettings = onEnterSettings,
                        )
                    }
                }
            }
            // 返回圆钮放在最上层：紧凑模式内容列是铺满全屏的滚动容器，
            // 若画在它下层会被滚动容器拦截点击导致返回无效。
            Box(
                Modifier
                    .then(if (compact) Modifier.statusBarsPadding().padding(start = 16.dp, top = 14.dp) else Modifier.offset(40.dp, 32.dp))
            ) {
                KpRoundButton(compact = compact, onClick = onBack) {
                    KpIcon(KpIconKind.Back, KpInk, if (compact) 23.dp else 32.dp)
                }
            }
        }
    }
}

@Composable
private fun KpSunGlow() {
    androidx.compose.foundation.Canvas(Modifier.fillMaxSize()) {
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(Color(0xEBFFF7C9), Color(0x00FFF7C9)),
                center = Offset(size.width / 2f, size.height / 2f),
                radius = size.width / 2f,
            ),
            radius = size.width / 2f,
            center = Offset(size.width / 2f, size.height / 2f),
        )
    }
}

@Composable
private fun PinCardBody(
    compact: Boolean,
    checked: Boolean,
    success: Boolean,
    recoverMode: Boolean,
    kbMode: Boolean,
    pin: String,
    busy: Boolean,
    err: String?,
    lockedLeft: Int,
    adminKey: String,
    newPin: String,
    confirmPin: String,
    onPinChange: (String) -> Unit,
    onAdminKey: (String) -> Unit,
    onNewPin: (String) -> Unit,
    onConfirmPin: (String) -> Unit,
    onPress: (String) -> Unit,
    onVerify: () -> Unit,
    onRecover: () -> Unit,
    onToggleKb: () -> Unit,
    onRecoverMode: () -> Unit,
    onBackToPad: () -> Unit,
    onBack: () -> Unit,
    onEnterSettings: () -> Unit,
) {
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        when {
            !checked -> {
                Text("正在确认家长验证…", color = KpInkSoft, fontSize = if (compact) 13.sp else 19.sp, fontWeight = FontWeight(700)
                )
            }
            success -> {
                // 绿色勾（外环 + 硬边 + 投影）
                val ck = if (compact) 98.dp else 132.dp
                val ring = if (compact) 7.dp else 10.dp
                val hard = if (compact) 8.dp else 10.dp
                Box(Modifier.size(ck), contentAlignment = Alignment.Center) {
                    Box(
                        Modifier.requiredSize(ck + ring * 2).clip(CircleShape).background(Color(0x8CFFFFFF))
                    )
                    Box(
                        Modifier.requiredSize(ck).offset(y = hard).clip(CircleShape).background(Color(0xFF6FBF76))
                    )
                    Box(
                        Modifier.size(ck)
                            .shadow(
                                if (compact) 26.dp else 36.dp, CircleShape, clip = false,
                                ambientColor = Color(0x478C5A47), spotColor = Color(0x478C5A47),
                            )
                            .clip(CircleShape)
                            .background(Brush.verticalGradient(listOf(Color(0xFFBFE9AF), Color(0xFF8FD58A)))),
                        contentAlignment = Alignment.Center,
                    ) {
                        KpIcon(KpIconKind.Check, Color(0xFF234E2B), if (compact) 46.dp else 64.dp)
                    }
                }
                Spacer(Modifier.height(if (compact) 20.dp else 28.dp))
                Text(
                    "家长验证通过", color = KpInkStrong,
                    fontSize = if (compact) 27.sp else 42.sp, fontWeight = FontWeight(900),
                    letterSpacing = (-0.4).sp,
                )
                Spacer(Modifier.height(if (compact) 8.dp else 12.dp))
                Text(
                    "输入正确啦，可以进入家长中心查看与修改设置。",
                    color = KpInkSoft, fontSize = if (compact) 14.sp else 20.sp, fontWeight = FontWeight(700),
                    lineHeight = if (compact) 23.1.sp else 33.sp, textAlign = TextAlign.Center,
                    modifier = Modifier.widthIn(max = if (compact) 300.dp else 480.dp),
                )
                Spacer(Modifier.height(if (compact) 22.dp else 28.dp))
                KpCta(
                    text = "进入家长中心", compact = compact, showPlay = false,
                    modifier = if (compact) Modifier.widthIn(min = 230.dp) else Modifier.widthIn(min = 320.dp),
                    onClick = onEnterSettings,
                )
                Spacer(Modifier.height(if (compact) 8.dp else 8.dp))
                PinTextLink("返回宝宝首页", compact = compact, soft = true, onClick = onBack)
            }
            recoverMode -> {
                PinLock(compact)
                Spacer(Modifier.height(if (compact) 16.dp else 20.dp))
                Text(
                    "用后台授权密钥重设", color = KpInkStrong,
                    fontSize = if (compact) 27.sp else 40.sp, fontWeight = FontWeight(900),
                    letterSpacing = (-0.4).sp, textAlign = TextAlign.Center,
                )
                Spacer(Modifier.height(if (compact) 8.dp else 10.dp))
                Text(
                    "粘贴 data/admin-key.txt 中的后台授权密钥，设置新的访问密码",
                    color = KpInkSoft, fontSize = if (compact) 14.sp else 19.sp, fontWeight = FontWeight(700),
                    lineHeight = if (compact) 21.7.sp else 29.45.sp, textAlign = TextAlign.Center,
                    modifier = Modifier.widthIn(max = if (compact) 440.dp else 520.dp),
                )
                Spacer(Modifier.height(if (compact) 10.dp else 14.dp))
                Column(
                    Modifier.fillMaxWidth().widthIn(max = 470.dp),
                    verticalArrangement = Arrangement.spacedBy(if (compact) 8.dp else 10.dp),
                ) {
                    KpPinField(adminKey, onAdminKey, "后台授权密钥", compact)
                    KpPinField(newPin, onNewPin, "新访问密码（6~32 位）", compact, password = true)
                    KpPinField(confirmPin, onConfirmPin, "确认新访问密码", compact, password = true)
                }
                if (err != null) {
                    Spacer(Modifier.height(if (compact) 12.dp else 16.dp))
                    PinHint("⚠️ $err", compact, isError = true)
                }
                Spacer(Modifier.height(if (compact) 10.dp else 14.dp))
                KpCta(
                    text = if (busy) "正在重设…" else "重设访问密码", compact = compact, showPlay = false,
                    enabled = !busy, modifier = Modifier.fillMaxWidth(), onClick = onRecover,
                )
                Spacer(Modifier.height(if (compact) 12.dp else 14.dp))
                PinTextLink("返回输入访问密码", compact = compact, soft = false, onClick = onBackToPad)
            }
            else -> {
                PinLock(compact)
                Spacer(Modifier.height(if (compact) 16.dp else 20.dp))
                Text(
                    "请输入访问密码", color = KpInkStrong,
                    fontSize = if (compact) 27.sp else 40.sp, fontWeight = FontWeight(900),
                    letterSpacing = (-0.4).sp, textAlign = TextAlign.Center,
                )
                Spacer(Modifier.height(if (compact) 8.dp else 10.dp))
                Text(
                    "家长设置仅限大人进入，输入访问密码后才能查看与操作",
                    color = KpInkSoft, fontSize = if (compact) 14.sp else 19.sp, fontWeight = FontWeight(700),
                    lineHeight = if (compact) 21.7.sp else 29.45.sp, textAlign = TextAlign.Center,
                    modifier = Modifier.widthIn(max = if (compact) 440.dp else 520.dp),
                )
                Spacer(Modifier.height(if (compact) 12.dp else 16.dp))
                val hintText = when {
                    busy -> "正在验证…"
                    lockedLeft > 0 -> "请 $lockedLeft 秒后重试"
                    err != null -> err
                    kbMode -> "请输入访问密码"
                    else -> "请输入 6 位访问密码"
                }
                PinHint(hintText, compact, isError = err != null || lockedLeft > 0)
                Spacer(Modifier.height(if (compact) 14.dp else 18.dp))
                // 圆点
                Row(horizontalArrangement = Arrangement.spacedBy(if (compact) 13.dp else 18.dp)) {
                    val d = if (compact) 14.dp else 20.dp
                    for (i in 0 until 6) {
                        val on = i < pin.length
                        Box(Modifier.size(d), contentAlignment = Alignment.Center) {
                            Box(
                                Modifier.requiredSize(d + 6.dp).clip(CircleShape).background(Color(0x8CFFFFFF))
                            )
                            if (on) {
                                Box(
                                    Modifier.requiredSize(d)
                                        .graphicsLayer { scaleX = 1.12f; scaleY = 1.12f }
                                        .clip(CircleShape)
                                        .background(Brush.verticalGradient(listOf(Color(0xFFFFB184), Color(0xFFFF8C60))))
                                )
                            } else {
                                Box(
                                    Modifier.requiredSize(d).clip(CircleShape).background(Color(0xFFEFE1CD))
                                )
                            }
                        }
                    }
                }
                Spacer(Modifier.height(if (compact) 14.dp else 16.dp))
                if (kbMode) {
                    Column(
                        Modifier.fillMaxWidth().widthIn(max = 470.dp).padding(top = 4.dp),
                        verticalArrangement = Arrangement.spacedBy(if (compact) 8.dp else 10.dp),
                    ) {
                        KpPinField(pin, { onPinChange(it.take(32)) }, "请输入访问密码", compact, password = true)
                        KpCta(
                            text = if (busy) "正在验证…" else "解锁", compact = compact, showPlay = false,
                            enabled = !busy && lockedLeft <= 0 && pin.isNotEmpty(),
                            modifier = Modifier.fillMaxWidth(), onClick = onVerify,
                        )
                    }
                } else {
                    val rowGap = if (compact) 10.dp else 14.dp
                    val colGap = if (compact) 11.dp else 16.dp
                    Column(
                        Modifier.fillMaxWidth().widthIn(max = 470.dp),
                        verticalArrangement = Arrangement.spacedBy(rowGap),
                    ) {
                        listOf(
                            listOf("1", "2", "3"),
                            listOf("4", "5", "6"),
                            listOf("7", "8", "9"),
                            listOf("blank", "0", "del"),
                        ).forEach { row ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(colGap)) {
                                row.forEach { k ->
                                    when (k) {
                                        "blank" -> Spacer(Modifier.weight(1f).height(if (compact) 56.dp else 76.dp))
                                        else -> PinKey(
                                            label = if (k == "del") null else k,
                                            del = k == "del",
                                            soft = k == "del",
                                            compact = compact,
                                            enabled = lockedLeft <= 0,
                                            onClick = { onPress(k) },
                                            modifier = Modifier.weight(1f),
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
                Spacer(Modifier.height(if (compact) 12.dp else 14.dp))
                PinTextLink(if (kbMode) "用数字键盘输入" else "用键盘输入密码", compact, soft = false, onClick = onToggleKb)
                Spacer(Modifier.height(if (compact) 12.dp else 14.dp))
                PinTextLink("忘记密码？用后台授权密钥重设", compact, soft = false, onClick = onRecoverMode)
                Spacer(Modifier.height(if (compact) 8.dp else 8.dp))
                PinTextLink("返回儿童端", compact, soft = true, onClick = onBack)
            }
        }
    }
}

@Composable
private fun PinLock(compact: Boolean) {
    val size: Dp = if (compact) 84.dp else 104.dp
    val radius: Dp = if (compact) 28.dp else 34.dp
    Box(Modifier.size(size), contentAlignment = Alignment.Center) {
        // 白色外环 7px
        Box(
            Modifier.requiredSize(size + 14.dp).clip(RoundedCornerShape(radius + 7.dp))
                .background(Color(0x8CFFFFFF))
        )
        // 底部硬边 0 10px 0 rgba(160,90,50,.12)
        Box(
            Modifier.requiredSize(size).offset(y = 10.dp).clip(RoundedCornerShape(radius))
                .background(Color(0x1FA05A32))
        )
        Box(
            Modifier.size(size)
                .shadow(34.dp, RoundedCornerShape(radius), clip = false, ambientColor = Color(0x2E785028), spotColor = Color(0x2E785028))
                .clip(RoundedCornerShape(radius))
                .background(Brush.verticalGradient(listOf(Color(0xFFFFE7D6), Color(0xFFFFD5BC)))),
            contentAlignment = Alignment.Center,
        ) {
            KpIcon(KpIconKind.Lock, Color(0xFFA45A2E), if (compact) 38.dp else 46.dp)
        }
    }
}

@Composable
private fun PinHint(text: String, compact: Boolean, isError: Boolean) {
    Box(
        Modifier.heightIn(min = if (compact) 34.dp else 40.dp)
            .clip(RoundedCornerShape(999.dp))
            .background(if (isError) Color(0xFFFFE4DC) else Color(0xF2FFF6E2))
            .padding(horizontal = if (compact) 16.dp else 20.dp, vertical = if (compact) 7.dp else 0.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text,
            color = if (isError) Color(0xFFB3472A) else Color(0xFF9B6A25),
            fontSize = if (compact) 13.sp else 15.sp,
            fontWeight = FontWeight(800),
            maxLines = 1,
        )
    }
}

@Composable
private fun PinKey(
    label: String?,
    del: Boolean,
    soft: Boolean,
    compact: Boolean,
    enabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val h = if (compact) 56.dp else 76.dp
    val r = if (compact) 18.dp else 26.dp
    val hardColor = if (soft) Color(0xFFDDD0BC) else Color(0xFFE7D6BE)
    Box(
        modifier.height(h)
            .shadow(
                if (compact) 8.dp else 12.dp, RoundedCornerShape(r), clip = false,
                ambientColor = hardColor, spotColor = hardColor,
            )
            .clip(RoundedCornerShape(r))
            .background(
                if (soft) Brush.verticalGradient(listOf(Color(0xFFF4EEE4), Color(0xFFF4EEE4)))
                else Brush.verticalGradient(listOf(Color(0xFFFFF7EA), Color(0xFFFFF7EA)))
            )
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null, enabled = enabled, onClick = onClick,
            ),
        contentAlignment = Alignment.Center,
    ) {
        if (del) KpIcon(KpIconKind.Del, KpInkStrong, if (compact) 22.dp else 30.dp)
        else Text(
            label ?: "",
            color = KpInkStrong,
            fontSize = if (compact) 28.sp else 36.sp,
            fontWeight = FontWeight(800),
        )
    }
}

@Composable
private fun PinTextLink(text: String, compact: Boolean, soft: Boolean, onClick: () -> Unit) {
    Text(
        text,
        color = if (soft) KpInkMuted else Color(0xFF8C6A4B),
        fontSize = when {
            compact && soft -> 13.sp
            compact -> 14.sp
            soft -> 16.sp
            else -> 17.sp
        },
        fontWeight = FontWeight(800),
        textDecoration = if (soft) null else TextDecoration.Underline,
        modifier = Modifier.clickable(
            interactionSource = remember { MutableInteractionSource() },
            indication = null, onClick = onClick,
        ).padding(horizontal = 6.dp, vertical = if (compact) 4.dp else 5.dp),
    )
}

@Composable
private fun KpPinField(
    value: String,
    onChange: (String) -> Unit,
    placeholder: String,
    compact: Boolean,
    password: Boolean = false,
) {
    Box(
        Modifier.fillMaxWidth().height(if (compact) 44.dp else 56.dp)
            .clip(RoundedCornerShape(if (compact) 14.dp else 20.dp))
            .background(Color(0xFFFFF7EA))
            .padding(horizontal = if (compact) 13.dp else 18.dp),
        contentAlignment = Alignment.CenterStart,
    ) {
        if (value.isEmpty()) {
            Text(
                placeholder, color = Color(0xFFB89C80),
                fontSize = if (compact) 15.sp else 19.sp, fontWeight = FontWeight(700),
            )
        }
        BasicTextField(
            value = value,
            onValueChange = onChange,
            singleLine = true,
            visualTransformation = if (password) PasswordVisualTransformation() else VisualTransformation.None,
            textStyle = TextStyle(
                color = KpInkStrong,
                fontSize = if (compact) 15.sp else 19.sp,
                fontWeight = FontWeight(800),
            ),
            cursorBrush = SolidColor(KpCoral),
            keyboardOptions = KeyboardOptions(
                keyboardType = if (password) KeyboardType.Password else KeyboardType.Text,
            ),
            modifier = Modifier.fillMaxWidth(),
        )
    }
}
