package com.babyvideo.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.data.Core
import com.babyvideo.app.data.PLAYBACK_SPEEDS
import com.babyvideo.app.data.fmtDuration
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.abs

private val DAILY_OPTIONS = listOf(5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60)
private val ONCE_OPTIONS = listOf(1, 2, 3, 5, 10, 15, 20, 25, 30)

private fun speedLabel(v: Float): String {
    val i = v.toInt()
    return if (v == i.toFloat()) "${i}x" else "${v}x"
}

/**
 * 家长设置（V2 极简版）：外层访问密码门禁，解锁后分块展示
 * 宝宝资料 / 每天看多久 / 每次看多久 / 播放与内容（慢节奏、外链、自动连播）/
 * 画面与播放（清晰度、倍速）/ 家长帮忙找动画 / 后台与版本 / 访问密码。
 * 写入规则全部沿用 vm.saveSettings（服务端 PATCH /api/settings）与本地偏好。
 */
@Composable
fun SettingsScreen(
    vm: BabyViewModel,
    onBack: () -> Unit,
    onOpenCollection: (String) -> Unit,
) {
    val s = vm.settings
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var errMsg by remember { mutableStateOf<String?>(null) }
    var okMsg by remember { mutableStateOf<String?>(null) }

    var pinInput by remember { mutableStateOf("") }
    var newPinInput by remember { mutableStateOf("") }
    var confirmPinInput by remember { mutableStateOf("") }
    var showRecover by remember { mutableStateOf(false) }
    var keyInput by remember { mutableStateOf("") }

    var editingBirthday by remember { mutableStateOf(false) }
    var birthdayInput by remember { mutableStateOf(s?.birthday ?: "") }
    var showAdmin by remember { mutableStateOf(false) }
    var editingBase by remember { mutableStateOf(false) }
    var baseInput by remember { mutableStateOf(vm.serverBase) }
    var editingPin by remember { mutableStateOf(false) }

    var autoNext by remember { mutableStateOf(vm.watchProgress.autoNext) }
    var qualityOptions by remember { mutableStateOf(listOf("auto" to "自动")) }
    var query by remember { mutableStateOf("") }
    var submittedQuery by remember { mutableStateOf("") }

    LaunchedEffect(Unit) { vm.refreshParentGate() }

    // 清晰度选项来自真实播放清单（与播放页同一数据源）
    LaunchedEffect(Unit) {
        val sample = vm.episodes.firstOrNull { it.playable && it.file.isNotEmpty() } ?: return@LaunchedEffect
        try {
            val m = vm.playbackManifest(sample.id)
            val qs = m.sources.flatMap { it.qualities }.distinctBy { it.id }
            if (qs.isNotEmpty()) {
                qualityOptions = qs.map { q -> q.id to q.label.ifBlank { q.id } }
            }
        } catch (_: Exception) {
            // 保持「自动」唯一选项
        }
    }

    LaunchedEffect(okMsg) {
        if (okMsg != null) {
            delay(1800)
            okMsg = null
        }
    }

    fun save(action: suspend () -> String?, successText: String, onSuccess: () -> Unit = {}) {
        if (busy) return
        busy = true
        errMsg = null
        okMsg = null
        scope.launch {
            val err = action()
            busy = false
            if (err != null) errMsg = err else {
                okMsg = successText
                onSuccess()
            }
        }
    }

    Box(Modifier.fillMaxSize().background(BgColor), contentAlignment = Alignment.TopCenter) {
        Column(
            Modifier
                .widthIn(max = 760.dp)
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
        ) {
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 16.dp).padding(top = 14.dp, bottom = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                VBackButton(onBack = onBack)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text("家长设置", fontSize = 25.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
                    Spacer(Modifier.height(2.dp))
                    Text("宝宝的观看与内容管理", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = MutedColor)
                }
            }

            if (s == null) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text("设置加载中…", color = SubColor, fontSize = 16.sp)
                }
                return@Column
            }

            Column(
                Modifier
                    .weight(1f)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp)
            ) settingsScroll@ {
                if (errMsg != null) {
                    VNotice("⚠️ ${errMsg ?: ""}", ok = false)
                    Spacer(Modifier.height(10.dp))
                }
                if (okMsg != null) {
                    VNotice("✓ ${okMsg ?: ""}", ok = true)
                    Spacer(Modifier.height(10.dp))
                }

                // 访问密码门禁：未解锁时不渲染任何设置项
                if (!vm.hasParentToken) {
                    VSectionCard(
                        icon = "🔒",
                        iconBg = BrandBlueSoft,
                        title = if (vm.parentPinConfigured) "请输入访问密码" else "设置家长中心访问密码",
                        desc = if (vm.parentPinConfigured) {
                            "家长设置仅限大人进入，输入访问密码后才能查看与操作"
                        } else {
                            "设置 6~32 位访问密码，之后进入家长中心都需要输入；可随时在家长中心内修改"
                        },
                    ) {
                        Spacer(Modifier.height(14.dp))
                        if (vm.parentPinConfigured) {
                            KidField(pinInput, { pinInput = it }, "请输入访问密码", keyboardType = KeyboardType.Password)
                            Spacer(Modifier.height(12.dp))
                            VCtaButton(
                                "解锁",
                                modifier = Modifier.fillMaxWidth(),
                                height = 56.dp,
                                enabled = !busy && pinInput.length >= 6,
                            ) {
                                save({ vm.verifyParentPin(pinInput) }, "家长中心已解锁") { pinInput = "" }
                            }
                            Spacer(Modifier.height(6.dp))
                            Box(
                                Modifier.fillMaxWidth().height(48.dp).clickable { showRecover = !showRecover },
                                contentAlignment = Alignment.Center,
                            ) {
                                Text(
                                    if (showRecover) "取消重设" else "忘记密码？用后台授权密钥重设",
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = SubColor,
                                )
                            }
                            if (showRecover) {
                                VRowDivider()
                                Spacer(Modifier.height(12.dp))
                                Text("后台授权密钥", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = SubColor)
                                Spacer(Modifier.height(6.dp))
                                KidField(keyInput, { keyInput = it }, "粘贴 data/admin-key.txt 中的密钥")
                                Spacer(Modifier.height(8.dp))
                                KidField(newPinInput, { newPinInput = it }, "新访问密码（6~32 位）", keyboardType = KeyboardType.Password)
                                Spacer(Modifier.height(8.dp))
                                KidField(confirmPinInput, { confirmPinInput = it }, "确认新访问密码", keyboardType = KeyboardType.Password)
                                Spacer(Modifier.height(12.dp))
                                VCtaButton(
                                    "重设访问密码并进入",
                                    modifier = Modifier.fillMaxWidth(),
                                    height = 56.dp,
                                    enabled = !busy && keyInput.isNotBlank() && newPinInput.length >= 6 && newPinInput == confirmPinInput,
                                ) {
                                    save({ vm.recoverParentPin(keyInput, newPinInput) }, "访问密码已重设") {
                                        showRecover = false
                                        keyInput = ""
                                        newPinInput = ""
                                        confirmPinInput = ""
                                    }
                                }
                            }
                        } else {
                            KidField(newPinInput, { newPinInput = it }, "访问密码（6~32 位）", keyboardType = KeyboardType.Password)
                            Spacer(Modifier.height(8.dp))
                            KidField(confirmPinInput, { confirmPinInput = it }, "确认访问密码", keyboardType = KeyboardType.Password)
                            Spacer(Modifier.height(12.dp))
                            VCtaButton(
                                "设置密码并进入",
                                modifier = Modifier.fillMaxWidth(),
                                height = 56.dp,
                                enabled = !busy && newPinInput.length >= 6 && newPinInput == confirmPinInput,
                            ) {
                                save({ vm.setupParentPin(newPinInput) }, "访问密码已设置") {
                                    newPinInput = ""
                                    confirmPinInput = ""
                                }
                            }
                        }
                        Spacer(Modifier.height(6.dp))
                        Box(
                            Modifier.fillMaxWidth().height(48.dp).clickable { onBack() },
                            contentAlignment = Alignment.Center,
                        ) {
                            Text("返回儿童端", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = MutedColor)
                        }
                    }
                    return@settingsScroll
                }

                // 宝宝资料
                VSectionCard(
                    icon = "👶",
                    iconBg = YellowSoft,
                    title = "宝宝 · ${s.age.years} 岁 ${s.age.months} 个月",
                    desc = "生日 ${s.birthday} · ${s.zone}档",
                    trailing = {
                        VSmallButton(if (editingBirthday) "取消" else "修改生日") {
                            editingBirthday = !editingBirthday
                            birthdayInput = s.birthday
                        }
                    },
                ) {
                    if (editingBirthday) {
                        Spacer(Modifier.height(14.dp))
                        KidField(birthdayInput, { birthdayInput = it }, "YYYY-MM-DD")
                        Spacer(Modifier.height(10.dp))
                        VCtaButton(
                            "保存生日",
                            modifier = Modifier.fillMaxWidth(),
                            height = 56.dp,
                            enabled = !busy,
                        ) {
                            save({ vm.saveSettings(birthday = birthdayInput.trim()) }, "生日已更新") {
                                editingBirthday = false
                            }
                        }
                    }
                }
                Spacer(Modifier.height(12.dp))

                // 每天看多久
                VSectionCard(
                    icon = "📅",
                    iconBg = BlueSoft,
                    title = "每天看多久",
                    desc = "今天已看 ${vm.dailyUsedSec / 60} 分钟",
                    trailing = { VPill("${s.dailyLimitSec / 60} 分钟", BrandBlueSoft, BrandBlueDeep) },
                ) {
                    Spacer(Modifier.height(14.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        DAILY_OPTIONS.chunked(4).forEach { row ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                row.forEach { m ->
                                    VChip(
                                        text = "$m 分钟",
                                        selected = s.dailyLimitSec == m * 60,
                                        modifier = Modifier.weight(1f),
                                    ) {
                                        save({ vm.saveSettings(dailyLimitMin = m) }, "每天时长已设为 $m 分钟")
                                    }
                                }
                                repeat(4 - row.size) { Spacer(Modifier.weight(1f)) }
                            }
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    Text(
                        "每天 0 点自动重置，最高不超过 60 分钟；调小后不会补回已看时长。",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        color = MutedColor,
                        lineHeight = 19.sp,
                    )
                }
                Spacer(Modifier.height(12.dp))

                // 每次看多久
                val rule = Core.ruleOf(s.zone)
                val onceMin = s.onceLimitSec / 60
                val onceOptions = ONCE_OPTIONS.filter { it <= rule.onceSec / 60 }
                VSectionCard(
                    icon = "⏱",
                    iconBg = MintSoft,
                    title = "每次看多久",
                    desc = "${s.zone}档默认 ${rule.onceSec / 60} 分钟",
                    trailing = { VPill("$onceMin 分钟", BrandBlueSoft, BrandBlueDeep) },
                ) {
                    Spacer(Modifier.height(14.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        onceOptions.chunked(4).forEach { row ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                row.forEach { m ->
                                    VChip(
                                        text = "$m 分钟",
                                        selected = onceMin == m,
                                        modifier = Modifier.weight(1f),
                                    ) {
                                        save({ vm.saveSettings(onceLimitMin = m) }, "单次时长已设为 $m 分钟")
                                    }
                                }
                                repeat(4 - row.size) { Spacer(Modifier.weight(1f)) }
                            }
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    Text(
                        "单次上限随宝宝年龄档自动限制；时间到后会进入休息提醒。",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        color = MutedColor,
                        lineHeight = 19.sp,
                    )
                }
                Spacer(Modifier.height(12.dp))

                // 播放与内容
                VSectionCard(icon = "🧸", iconBg = MintSoft, title = "播放与内容") {
                    Spacer(Modifier.height(8.dp))
                    SwitchRow(
                        title = "只看慢节奏动画",
                        desc = "减少画面切换快的内容 · ${if (s.paceOnly) "已开启" else "已关闭"}",
                        checked = s.paceOnly,
                        enabled = !busy,
                    ) {
                        save(
                            { vm.saveSettings(paceOnly = !s.paceOnly) },
                            if (!s.paceOnly) "已开启只看慢节奏动画" else "已关闭只看慢节奏动画",
                        )
                    }
                    VRowDivider()
                    SwitchRow(
                        title = "限制外部链接",
                        desc = "避免误打开第三方页面，仅播放已解析的原生视频 · ${if (s.blockExternalLinks) "已开启" else "已关闭"}",
                        checked = s.blockExternalLinks,
                        enabled = !busy,
                    ) {
                        save(
                            { vm.saveSettings(blockExternalLinks = !s.blockExternalLinks) },
                            if (!s.blockExternalLinks) "已开启限制外部链接" else "已关闭限制外部链接",
                        )
                    }
                    VRowDivider()
                    SwitchRow(
                        title = "自动播放下一集",
                        desc = "一集结束后继续下一集 · ${if (autoNext) "已开启" else "已关闭"}",
                        checked = autoNext,
                        enabled = true,
                    ) {
                        autoNext = !autoNext
                        vm.watchProgress.autoNext = autoNext
                        okMsg = if (autoNext) "已开启自动播放下一集" else "已关闭自动播放下一集"
                    }
                }
                Spacer(Modifier.height(12.dp))

                // 画面与播放
                VSectionCard(icon = "🎬", iconBg = LilacSoft, title = "画面与播放") {
                    Spacer(Modifier.height(14.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("画面清晰度", fontSize = 15.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
                        Spacer(Modifier.width(8.dp))
                        Text(
                            "当前：${qualityOptions.firstOrNull { it.first == vm.playerQuality }?.second ?: "自动"}",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = SubColor,
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    Row(
                        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        qualityOptions.forEach { (id, label) ->
                            VChip(
                                text = label,
                                selected = vm.playerQuality == id,
                                modifier = Modifier.widthIn(min = 76.dp),
                            ) {
                                vm.selectPlayerQuality(id)
                                okMsg = "清晰度已设为 $label"
                            }
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(
                        if (qualityOptions.size <= 1) {
                            "当前视频源只提供自动清晰度；播放时按视频源与网络自动选择。"
                        } else {
                            "清晰度以视频源实际提供的档位为准，切换后下次起播生效。"
                        },
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        color = MutedColor,
                        lineHeight = 19.sp,
                    )
                    VRowDivider()
                    Spacer(Modifier.height(8.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("播放速度", fontSize = 15.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
                        Spacer(Modifier.width(8.dp))
                        Text(
                            "当前：${speedLabel(vm.playerSpeed)}",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = SubColor,
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        PLAYBACK_SPEEDS.forEach { raw ->
                            val v = raw.toFloat()
                            VChip(
                                text = speedLabel(v),
                                selected = abs(vm.playerSpeed - v) < 0.01f,
                                modifier = Modifier.weight(1f),
                            ) {
                                vm.selectPlayerSpeed(v)
                                okMsg = "播放速度已设为 ${speedLabel(v)}"
                            }
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(
                        "建议保持正常速度；部分平台内嵌视频不支持调整倍速。",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        color = MutedColor,
                        lineHeight = 19.sp,
                    )
                }
                Spacer(Modifier.height(12.dp))

                // 家长帮忙找动画
                VSectionCard(icon = "🔍", iconBg = YellowSoft, title = "家长帮忙找动画") {
                    Spacer(Modifier.height(14.dp))
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.weight(1f)) {
                            KidField(query, { query = it }, "输入动画名称")
                        }
                        Spacer(Modifier.width(8.dp))
                        VCtaButton(
                            text = "查找",
                            modifier = Modifier.width(88.dp),
                            height = 56.dp,
                        ) { submittedQuery = query.trim() }
                    }
                    Spacer(Modifier.height(10.dp))
                    Text(
                        "搜索只在家长区域使用，不把键盘和复杂筛选留给宝宝；结果只显示适合当前年龄档的合集。",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        color = MutedColor,
                        lineHeight = 19.sp,
                    )
                    if (submittedQuery.isNotEmpty()) {
                        val results = vm.collections.filter { c ->
                            Core.visibleCollection(c, s.age, s.zone, s.paceOnly) && c.title.contains(submittedQuery)
                        }
                        Spacer(Modifier.height(12.dp))
                        if (results.isEmpty()) {
                            Text(
                                "没有找到「$submittedQuery」相关的动画",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold,
                                color = SubColor,
                            )
                        } else {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                results.take(8).forEach { c ->
                                    Row(
                                        Modifier
                                            .fillMaxWidth()
                                            .height(64.dp)
                                            .clip(RoundedCornerShape(18.dp))
                                            .background(FieldBg)
                                            .clickable { onOpenCollection(c.id) }
                                            .padding(horizontal = 8.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        CoverImage(
                                            vm = vm,
                                            cover = c.cover,
                                            emoji = c.emoji,
                                            from = c.from,
                                            to = c.to,
                                            orientation = c.orientation,
                                            modifier = Modifier.width(64.dp),
                                            emojiSp = 24,
                                            radius = 12.dp,
                                            contentScale = if (c.orientation == "portrait") androidx.compose.ui.layout.ContentScale.Fit else androidx.compose.ui.layout.ContentScale.Crop,
                                            fixedHeight = 48.dp,
                                        )
                                        Spacer(Modifier.width(10.dp))
                                        Column(Modifier.weight(1f)) {
                                            Text(
                                                c.title,
                                                fontSize = 15.sp,
                                                fontWeight = FontWeight.ExtraBold,
                                                color = InkColor,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                            )
                                            Text(
                                                "${vm.episodesOf(c.id).count { it.playable && it.file.isNotEmpty() }} 个故事",
                                                fontSize = 12.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = MutedColor,
                                            )
                                        }
                                        Text("›", fontSize = 22.sp, color = MutedColor)
                                    }
                                }
                            }
                        }
                    }
                }
                Spacer(Modifier.height(12.dp))

                // 后台与版本
                VSectionCard(icon = "🛠", iconBg = LilacSoft, title = "后台与版本") {
                    Spacer(Modifier.height(8.dp))
                    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("后台管理", fontSize = 16.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
                            Spacer(Modifier.height(2.dp))
                            Text(
                                if (vm.hasAdminToken) "已授权，可修改生日与观看时长" else "沿用现有后台授权流程",
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = SubColor,
                            )
                        }
                        Spacer(Modifier.width(8.dp))
                        VSmallButton(if (showAdmin) "收起" else "进入后台") { showAdmin = !showAdmin }
                    }
                    if (showAdmin) {
                        VRowDivider()
                        Spacer(Modifier.height(10.dp))
                        if (vm.hasAdminToken) {
                            Text("已授权，可修改生日与观看时长", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = SuccessColor)
                        } else {
                            KidField(keyInput, { keyInput = it }, "粘贴 data/admin-key.txt 中的密钥", keyboardType = KeyboardType.Password)
                            Spacer(Modifier.height(8.dp))
                            VSmallButton(
                                "验证授权密钥",
                                modifier = Modifier.fillMaxWidth(),
                                enabled = !busy && keyInput.isNotBlank(),
                            ) {
                                save({ vm.login(keyInput) }, "后台授权成功") { keyInput = "" }
                            }
                        }
                        Spacer(Modifier.height(10.dp))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text("服务端", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = MutedColor)
                                Text(
                                    vm.serverBase,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = SubColor,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                            Spacer(Modifier.width(8.dp))
                            VSmallButton(if (editingBase) "取消" else "更改") {
                                editingBase = !editingBase
                                baseInput = vm.serverBase
                            }
                        }
                        if (editingBase) {
                            Spacer(Modifier.height(8.dp))
                            KidField(baseInput, { baseInput = it }, "http://47.96.161.5", keyboardType = KeyboardType.Uri)
                            Spacer(Modifier.height(8.dp))
                            VCtaButton(
                                "保存并重新连接",
                                modifier = Modifier.fillMaxWidth(),
                                height = 56.dp,
                                enabled = !busy,
                            ) {
                                save(
                                    { vm.saveSettings(newBase = baseInput, key = keyInput.trim().takeIf { it.isNotBlank() }) },
                                    "服务端已更新",
                                ) {
                                    editingBase = false
                                    keyInput = ""
                                    vm.refresh()
                                }
                            }
                        }
                    }
                    VRowDivider()
                    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("版本检查", fontSize = 16.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
                            Spacer(Modifier.height(2.dp))
                            Text("Android / Harmony 客户端", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = SubColor)
                        }
                        Spacer(Modifier.width(8.dp))
                        VSmallButton("检查") { vm.checkForUpdate(manual = true) }
                    }
                    Spacer(Modifier.height(4.dp))
                    Text(
                        vm.updateMessage.ifBlank { "宝宝动画 · 点按检查最新客户端版本" },
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = SubColor,
                    )
                }
                Spacer(Modifier.height(18.dp))

                VCtaButton(
                    "完成，返回宝宝模式",
                    modifier = Modifier.fillMaxWidth(),
                    height = 60.dp,
                    onClick = onBack,
                )
                Spacer(Modifier.height(12.dp))
                Text(
                    "宝宝端只保留选动画、播放、暂停和下一集；所有设置都在家长区域完成。",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = MutedColor,
                    textAlign = TextAlign.Center,
                    lineHeight = 19.sp,
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp),
                )
                Spacer(Modifier.height(18.dp))

                // 访问密码
                VSectionCard(icon = "🔑", iconBg = BrandBlueSoft, title = "访问密码") {
                    Spacer(Modifier.height(12.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        VSmallButton(if (editingPin) "取消" else "修改密码", modifier = Modifier.weight(1f)) {
                            editingPin = !editingPin
                            pinInput = ""
                            newPinInput = ""
                            confirmPinInput = ""
                        }
                        VSmallButton("锁定", modifier = Modifier.weight(1f)) {
                            vm.logoutParent()
                            editingPin = false
                        }
                    }
                    if (editingPin) {
                        Spacer(Modifier.height(12.dp))
                        KidField(pinInput, { pinInput = it }, "当前访问密码", keyboardType = KeyboardType.Password)
                        Spacer(Modifier.height(8.dp))
                        KidField(newPinInput, { newPinInput = it }, "新访问密码（6~32 位）", keyboardType = KeyboardType.Password)
                        Spacer(Modifier.height(8.dp))
                        KidField(confirmPinInput, { confirmPinInput = it }, "确认新密码", keyboardType = KeyboardType.Password)
                        Spacer(Modifier.height(10.dp))
                        VCtaButton(
                            "保存新密码",
                            modifier = Modifier.fillMaxWidth(),
                            height = 56.dp,
                            enabled = !busy && pinInput.isNotEmpty() && newPinInput.length >= 6 && newPinInput == confirmPinInput,
                        ) {
                            save({ vm.changeParentPin(pinInput, newPinInput) }, "访问密码已修改") {
                                editingPin = false
                                pinInput = ""
                                newPinInput = ""
                                confirmPinInput = ""
                            }
                        }
                    }
                }
                Spacer(Modifier.height(28.dp))
            }
        }
    }
}

@Composable
private fun VNotice(text: String, ok: Boolean) {
    Box(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(if (ok) SuccessSoft else ErrorSoft)
            .padding(horizontal = 14.dp, vertical = 12.dp)
    ) {
        Text(
            text,
            color = if (ok) SuccessColor else ErrorColor,
            fontSize = 14.sp,
            fontWeight = FontWeight.Bold,
            lineHeight = 20.sp,
        )
    }
}

@Composable
private fun VRowDivider() {
    Box(
        Modifier
            .fillMaxWidth()
            .padding(vertical = 8.dp)
            .height(1.dp)
            .background(Color(0xFFF1ECE1))
    )
}

@Composable
private fun SwitchRow(
    title: String,
    desc: String,
    checked: Boolean,
    enabled: Boolean,
    onToggle: () -> Unit,
) {
    Row(
        Modifier.fillMaxWidth().padding(vertical = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, fontSize = 16.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
            Spacer(Modifier.height(2.dp))
            Text(desc, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = SubColor, lineHeight = 18.sp)
        }
        Spacer(Modifier.width(8.dp))
        VSwitch(checked = checked, enabled = enabled, onChange = onToggle)
    }
}
