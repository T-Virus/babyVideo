package com.babyvideo.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel
import kotlinx.coroutines.launch

/**
 * 家长 PIN 数字键盘门禁（V3 原型主题）：
 * 6 位数字自动验证 · 可切换键盘输入 · 忘记密码用后台授权密钥重设 · 验证通过后进入家长中心（KidSettings）。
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
    var kbMode by remember { mutableStateOf(false) }
    var recoverMode by remember { mutableStateOf(false) }
    var adminKey by remember { mutableStateOf("") }
    var newPin by remember { mutableStateOf("") }
    var confirmPin by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) {
        vm.refreshParentGate()
        if (!vm.parentPinConfigured) {
            // 尚未设置访问密码：交给家长设置页的首次设置流程
            onEnterSettings()
        } else {
            if (vm.hasParentToken) success = true
            checked = true
        }
    }

    val verify: (String) -> Unit = { p ->
        if (!busy) {
            val v = p.trim()
            if (v.length < 6) {
                err = "访问密码至少 6 位"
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
                        pin = ""
                    }
                }
            }
        }
    }

    val press: (String) -> Unit = { k ->
        if (!busy) {
            err = null
            if (k == "del") {
                pin = pin.dropLast(1)
            } else if (pin.length < 6) {
                val next = pin + k
                pin = next
                if (next.length == 6 && !kbMode) verify(next)
            }
        }
    }

    val doRecover: () -> Unit = {
        if (!busy) {
            val np = newPin.trim()
            when {
                adminKey.isBlank() -> err = "请输入后台授权密钥"
                np.length < 6 -> err = "新访问密码至少 6 位"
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

    KdSkyBackground {
        Column(
            Modifier
                .widthIn(max = 520.dp)
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(horizontal = 16.dp)
        ) {
            Spacer(Modifier.height(8.dp))
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                KdBrand(onClick = onBack)
                Spacer(Modifier.weight(1f))
                KdRoundButton(onClick = onBack) {
                    KdGlyphIcon(KdGlyph.ChevronLeft, color = KdInk, size = 20.dp)
                }
            }
            Spacer(Modifier.height(10.dp))
            Box(Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.Center) {
                Column(
                    Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(30.dp))
                        .background(Brush.verticalGradient(listOf(KdPaperTop, KdPaperBottom)))
                        .padding(horizontal = 18.dp, vertical = 20.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    when {
                        !checked -> {
                            CircularProgressIndicator(color = KdCoral, strokeWidth = 4.dp, modifier = Modifier.size(30.dp))
                            Spacer(Modifier.height(12.dp))
                            Text("正在确认家长验证…", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = KdInkSoft)
                        }

                        success -> {
                            Box(
                                Modifier
                                    .size(72.dp)
                                    .clip(CircleShape)
                                    .background(Brush.verticalGradient(listOf(Color(0xFFFFE072), KdSunYellow))),
                                contentAlignment = Alignment.Center,
                            ) {
                                KdGlyphIcon(KdGlyph.Check, color = KdInkStrong, size = 32.dp)
                            }
                            Spacer(Modifier.height(14.dp))
                            Text("家长验证通过", fontSize = 21.sp, fontWeight = FontWeight.ExtraBold, color = KdInkStrong)
                            Spacer(Modifier.height(6.dp))
                            Text(
                                "输入正确啦，可以进入家长中心查看与修改设置。",
                                fontSize = 12.5.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = KdInkSoft,
                                textAlign = TextAlign.Center,
                                lineHeight = 19.sp,
                            )
                            Spacer(Modifier.height(18.dp))
                            KdCtaButton(
                                text = "进入家长中心",
                                modifier = Modifier.fillMaxWidth(),
                                height = 54.dp,
                                showPlay = false,
                                onClick = onEnterSettings,
                            )
                            Spacer(Modifier.height(12.dp))
                            Text(
                                "返回宝宝首页",
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                color = KdInkSoft,
                                modifier = Modifier.clickable { onBack() }.padding(8.dp),
                            )
                        }

                        recoverMode -> {
                            PinLockBadge()
                            Spacer(Modifier.height(10.dp))
                            Text("用后台授权密钥重设", fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = KdInkStrong)
                            Spacer(Modifier.height(6.dp))
                            Text(
                                "忘记访问密码时，输入后台的授权密钥，就能重设一个新的访问密码。",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = KdInkSoft,
                                textAlign = TextAlign.Center,
                                lineHeight = 18.sp,
                            )
                            Spacer(Modifier.height(14.dp))
                            KdField(value = adminKey, onChange = { adminKey = it.take(200) }, placeholder = "后台授权密钥")
                            Spacer(Modifier.height(8.dp))
                            KdField(value = newPin, onChange = { newPin = it.take(32) }, placeholder = "新访问密码（6~32 位）")
                            Spacer(Modifier.height(8.dp))
                            KdField(
                                value = confirmPin,
                                onChange = { confirmPin = it.take(32) },
                                placeholder = "再输入一次新密码",
                                keyboardType = KeyboardType.Password,
                            )
                            PinError(err)
                            Spacer(Modifier.height(14.dp))
                            KdCtaButton(
                                text = if (busy) "正在重设…" else "重设访问密码",
                                modifier = Modifier.fillMaxWidth(),
                                enabled = !busy,
                                height = 54.dp,
                                showPlay = false,
                                onClick = doRecover,
                            )
                            Spacer(Modifier.height(10.dp))
                            PinLink("返回输入访问密码") {
                                recoverMode = false
                                err = null
                            }
                        }

                        else -> {
                            PinLockBadge()
                            Spacer(Modifier.height(10.dp))
                            Text("请输入访问密码", fontSize = 21.sp, fontWeight = FontWeight.ExtraBold, color = KdInkStrong)
                            Spacer(Modifier.height(6.dp))
                            Text(
                                "家长中心可以查看与修改宝宝的时间设置，输入 6 位访问密码解锁。",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = KdInkSoft,
                                textAlign = TextAlign.Center,
                                lineHeight = 18.sp,
                            )
                            Spacer(Modifier.height(14.dp))
                            if (!kbMode) {
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    for (i in 0 until 6) {
                                        Box(
                                            Modifier
                                                .size(14.dp)
                                                .clip(CircleShape)
                                                .background(if (i < pin.length) KdCoral else Color(0xFFEFE0CC))
                                        )
                                    }
                                }
                            }
                            PinError(err)
                            if (busy) {
                                Spacer(Modifier.height(6.dp))
                                Text("正在验证…", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = KdInkMuted)
                            }
                            Spacer(Modifier.height(12.dp))
                            if (kbMode) {
                                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                    KdField(
                                        value = pin,
                                        onChange = { pin = it.take(32) },
                                        placeholder = "输入访问密码",
                                        modifier = Modifier.weight(1f),
                                    )
                                    Spacer(Modifier.width(8.dp))
                                    KdClayBox(
                                        modifier = Modifier.width(88.dp).height(52.dp),
                                        shape = RoundedCornerShape(18.dp),
                                        edge = KdCoralDeep,
                                        edgeSize = 4.dp,
                                        gradient = listOf(KdCoralLight, KdCoral),
                                        onClick = { verify(pin) },
                                    ) {
                                        Text("解锁", fontSize = 15.sp, fontWeight = FontWeight.ExtraBold, color = KdOnCta)
                                    }
                                }
                            } else {
                                val rows = listOf(
                                    listOf("1", "2", "3"),
                                    listOf("4", "5", "6"),
                                    listOf("7", "8", "9"),
                                    listOf("blank", "0", "del"),
                                )
                                rows.forEach { row ->
                                    Row(
                                        Modifier.fillMaxWidth().padding(bottom = 8.dp),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    ) {
                                        row.forEach { key ->
                                            when (key) {
                                                "blank" -> Spacer(Modifier.weight(1f))
                                                "del" -> KdClayBox(
                                                    modifier = Modifier.weight(1f).height(54.dp),
                                                    shape = RoundedCornerShape(18.dp),
                                                    edge = KdEdgeSoft,
                                                    edgeSize = 4.dp,
                                                    gradient = listOf(Color(0xFFFFF9EC), Color(0xFFFFEED8)),
                                                    onClick = { press("del") },
                                                ) {
                                                    KdGlyphIcon(KdGlyph.Backspace, color = KdInkSoft, size = 22.dp)
                                                }

                                                else -> KdClayBox(
                                                    modifier = Modifier.weight(1f).height(54.dp),
                                                    shape = RoundedCornerShape(18.dp),
                                                    edge = KdEdgeSoft,
                                                    edgeSize = 4.dp,
                                                    gradient = listOf(Color(0xFFFFFEF9), Color(0xFFFFF2DD)),
                                                    onClick = { press(key) },
                                                ) {
                                                    Text(key, fontSize = 21.sp, fontWeight = FontWeight.ExtraBold, color = KdInkStrong)
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                            Spacer(Modifier.height(6.dp))
                            PinLink(if (kbMode) "用数字键盘输入" else "用键盘输入密码") {
                                kbMode = !kbMode
                                err = null
                                pin = ""
                            }
                            Spacer(Modifier.height(2.dp))
                            PinLink("忘记密码？用后台授权密钥重设") {
                                recoverMode = true
                                err = null
                                pin = ""
                            }
                            Spacer(Modifier.height(2.dp))
                            PinLink("返回儿童端", color = KdInkSoft) { onBack() }
                        }
                    }
                }
            }
            Spacer(Modifier.height(12.dp))
        }
    }
}

@Composable
private fun PinLockBadge() {
    Box(
        Modifier
            .size(64.dp)
            .clip(CircleShape)
            .background(KdCream),
        contentAlignment = Alignment.Center,
    ) {
        KdGlyphIcon(KdGlyph.Lock, color = KdInk, size = 28.dp)
    }
}

@Composable
private fun PinError(err: String?) {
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
}

@Composable
private fun PinLink(text: String, color: Color = KdInkSoft, onClick: () -> Unit) {
    Text(
        text,
        fontSize = 12.5.sp,
        fontWeight = FontWeight.Bold,
        color = color,
        modifier = Modifier.clickable { onClick() }.padding(horizontal = 8.dp, vertical = 7.dp),
    )
}

@Composable
private fun KdField(
    value: String,
    onChange: (String) -> Unit,
    placeholder: String,
    modifier: Modifier = Modifier,
    keyboardType: KeyboardType = KeyboardType.Text,
) {
    Box(
        modifier
            .fillMaxWidth()
            .height(52.dp)
            .clip(RoundedCornerShape(18.dp))
            .background(Color(0xFFFFF7EA))
            .padding(horizontal = 14.dp),
        contentAlignment = Alignment.CenterStart,
    ) {
        if (value.isEmpty()) {
            Text(placeholder, color = Color(0xFFB89C80), fontSize = 14.sp, fontWeight = FontWeight.Bold)
        }
        BasicTextField(
            value = value,
            onValueChange = onChange,
            singleLine = true,
            textStyle = TextStyle(color = KdInkStrong, fontSize = 15.sp, fontWeight = FontWeight.ExtraBold),
            cursorBrush = SolidColor(KdCoral),
            keyboardOptions = KeyboardOptions(keyboardType = keyboardType),
            modifier = Modifier.fillMaxWidth(),
        )
    }
}
