package com.babyvideo.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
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
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.data.CATEGORIES
import com.babyvideo.app.data.CollectionItem
import com.babyvideo.app.data.Core
import com.babyvideo.app.data.EpisodeItem
import com.babyvideo.app.data.fmtClock
import kotlinx.coroutines.launch
import kotlin.math.ceil

// ============================================================
// 儿童端界面：启动 / 首次设置 / 首页 / 合集详情 / 设置 / 结束页
// ============================================================

@Composable
fun LoadingScreen() {
    Box(Modifier.fillMaxSize().background(BgColor), contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text("👶", fontSize = 48.sp)
            Spacer(Modifier.height(16.dp))
            CircularProgressIndicator(color = OrangeMain, strokeWidth = 3.dp, modifier = Modifier.size(30.dp))
            Spacer(Modifier.height(12.dp))
            Text("正在连接服务端…", color = SubColor, fontSize = 14.sp, fontWeight = FontWeight.Bold)
        }
    }
}

/** 首次设置 / 服务端不可达时的连接与生日设置 */
@Composable
fun SetupScreen(
    vm: BabyViewModel,
    offline: String?,
    onDone: () -> Unit,
) {
    var base by remember { mutableStateOf(vm.serverBase) }
    var birthday by remember { mutableStateOf(vm.settings?.birthday ?: "") }
    var adminKeyInput by remember { mutableStateOf("") }
    var err by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    Box(Modifier.fillMaxSize().background(BgColor), contentAlignment = Alignment.TopCenter) {
    Column(
        Modifier
            .widthIn(max = 560.dp)
            .fillMaxWidth()
            .fillMaxHeight()
            .statusBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 24.dp)
    ) {
        Spacer(Modifier.height(16.dp))
        Text("👶", fontSize = 56.sp)
        Spacer(Modifier.height(12.dp))
        Text("宝宝动画", fontSize = 28.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
        Spacer(Modifier.height(6.dp))
        Text("填好宝宝生日，就能看到适合当前年龄的动画啦", fontSize = 14.sp, color = SubColor)

        if (offline != null) {
            Spacer(Modifier.height(16.dp))
            Box(
                Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(Color(0xFFFFF0F0))
                    .padding(12.dp)
            ) {
                Text("连接服务端失败：$offline", color = Color(0xFFD9534F), fontSize = 13.sp, fontWeight = FontWeight.Bold)
            }
        }

        Spacer(Modifier.height(22.dp))
        Text("服务端地址", fontSize = 14.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
        Spacer(Modifier.height(8.dp))
        KidField(base, { base = it }, "http://10.0.2.2:3000", keyboardType = KeyboardType.Uri)
        Spacer(Modifier.height(6.dp))
        Text(
            "安卓模拟器用 10.0.2.2 指向电脑；真机填电脑局域网 IP（需与手机同一网络）",
            fontSize = 12.sp,
            color = SubColor
        )

        Spacer(Modifier.height(20.dp))
        Text("宝宝生日", fontSize = 14.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
        Spacer(Modifier.height(8.dp))
        KidField(birthday, { birthday = it }, "例如 2024-05-18")
        Spacer(Modifier.height(6.dp))
        Text("格式 YYYY-MM-DD，用于计算年龄与分区（启蒙/探索/进阶）", fontSize = 12.sp, color = SubColor)

        Spacer(Modifier.height(20.dp))
        Text("后台授权密钥", fontSize = 14.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
        Spacer(Modifier.height(8.dp))
        KidField(adminKeyInput, { adminKeyInput = it }, "首次启动见服务端 data/admin-key.txt", keyboardType = KeyboardType.Password)
        Spacer(Modifier.height(6.dp))
        Text("粘贴 512-bit 随机授权密钥；验证一次后本机保存令牌", fontSize = 12.sp, color = SubColor)

        if (err != null) {
            Spacer(Modifier.height(14.dp))
            Text(err ?: "", color = Color(0xFFD9534F), fontSize = 13.sp, fontWeight = FontWeight.Bold)
        }

        Spacer(Modifier.height(28.dp))
        PillButton(
            text = if (busy) "连接中…" else "保存并进入",
            enabled = !busy && base.isNotBlank() && birthday.isNotBlank() && adminKeyInput.isNotBlank(),
            modifier = Modifier.fillMaxWidth(),
        ) {
            busy = true
            err = null
            scope.launch {
                val error = vm.saveSettings(
                    birthday = birthday.trim(),
                    newBase = base,
                    key = adminKeyInput.trim(),
                )
                busy = false
                if (error == null) onDone() else err = error
            }
        }
        Spacer(Modifier.height(14.dp))
        Text(
            "内容保存在家庭服务端，本机只保留设备凭证",
            fontSize = 12.sp,
            color = SubColor,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(24.dp))
    }
    }
}

@Composable
fun HomeScreen(
    vm: BabyViewModel,
    onOpenSettings: () -> Unit,
    onOpenCollection: (String) -> Unit,
    onEnd: (String) -> Unit,
) {
    val age = vm.age
    val zone = vm.zone
    val paceOnly = vm.paceOnly
    val dailyUsedSec = vm.dailyUsedSec
    val dailyLimitSec = vm.dailyLimitSec
    val dailyLocked = vm.dailyLocked
    val remainMin = ceil(vm.remainDailySec / 60.0).toInt()
    val pct = if (dailyLimitSec > 0) dailyUsedSec.toFloat() / dailyLimitSec else 0f

    val visibleCollections = vm.collections.filter { Core.visibleCollection(it, age, zone, paceOnly) }
    val visibleCats = CATEGORIES.filter { cat -> visibleCollections.any { it.cat.contains(cat.id) } }
    var activeCat by remember { mutableStateOf(CATEGORIES[0].id) }
    val currentCat = if (visibleCats.any { it.id == activeCat }) activeCat else visibleCats.firstOrNull()?.id
    val shown = visibleCollections.filter { currentCat != null && it.cat.contains(currentCat) }
    val activeCatObj = CATEGORIES.firstOrNull { it.id == currentCat }

    Box(Modifier.fillMaxSize().background(BgColor)) {
        BoxWithConstraints(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
            val columns = if (maxWidth >= 900.dp) 3 else 2
            Column(
                Modifier
                    .widthIn(max = 1040.dp)
                    .fillMaxWidth()
                    .fillMaxHeight()
                    .verticalScroll(rememberScrollState())
                    .statusBarsPadding()
                    .navigationBarsPadding()
                    .padding(horizontal = 16.dp)
            ) {
                Spacer(Modifier.height(12.dp))

        // 顶部：宝宝信息 + 今日进度 + 设置入口
        Column(
            Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(26.dp))
                .background(Color.White)
                .padding(16.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier
                        .size(50.dp)
                        .clip(RoundedCornerShape(18.dp))
                        .background(SoftOrange),
                    contentAlignment = Alignment.Center
                ) {
                    Text("👶", fontSize = 26.sp)
                }
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(
                        "宝宝 · ${age.years}岁${age.months}个月",
                        fontSize = 19.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = InkColor,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Spacer(Modifier.height(4.dp))
                    Box(
                        Modifier
                            .clip(RoundedCornerShape(999.dp))
                            .background(zoneColor(zone))
                            .padding(horizontal = 10.dp, vertical = 3.dp)
                    ) {
                        Text("${zone}档", color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                }
                Box(
                    Modifier
                        .size(44.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(SoftOrange)
                        .clickable { onOpenSettings() },
                    contentAlignment = Alignment.Center
                ) {
                    Text("⚙️", fontSize = 20.sp)
                }
            }
            Spacer(Modifier.height(16.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("今天已看 ${dailyUsedSec / 60} 分钟", color = SubColor, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                Text(
                    if (dailyLocked) "今天看完啦" else "还能看 $remainMin 分钟",
                    color = if (dailyLocked) SubColor else OrangeDeep,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold
                )
            }
            Spacer(Modifier.height(8.dp))
            KidProgress(pct, Modifier.fillMaxWidth())
        }

        if (dailyLocked) {
            Spacer(Modifier.height(12.dp))
            Box(
                Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(20.dp))
                    .background(Color(0xFFEAF9F4))
                    .padding(horizontal = 16.dp, vertical = 12.dp)
            ) {
                Text("🌙 今天的动画时间用完啦，明天再来吧", color = Color(0xFF0E9F7E), fontSize = 14.sp, fontWeight = FontWeight.Bold)
            }
        }

        Spacer(Modifier.height(16.dp))
        // 分类 chips
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            visibleCats.forEach { cat ->
                val on = cat.id == currentCat
                val color = parseColorSafe(cat.colorHex, OrangeMain)
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier
                        .clip(RoundedCornerShape(18.dp))
                        .background(if (on) Color.White else Color.White.copy(alpha = 0.6f))
                        .then(if (on) Modifier.border(2.dp, color, RoundedCornerShape(18.dp)) else Modifier)
                        .clickable { activeCat = cat.id }
                        .padding(horizontal = 16.dp, vertical = 8.dp)
                ) {
                    Text(cat.emoji, fontSize = 20.sp)
                    Spacer(Modifier.height(2.dp))
                    Text(cat.name, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = color)
                }
            }
        }

        Spacer(Modifier.height(16.dp))
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.SpaceBetween) {
            Text(
                if (activeCatObj != null) "${activeCatObj.emoji} ${activeCatObj.name}合集" else "合集",
                fontSize = 19.sp,
                fontWeight = FontWeight.ExtraBold,
                color = InkColor
            )
            Text("共 ${shown.size} 个合集", color = SubColor, fontSize = 12.sp, fontWeight = FontWeight.Bold)
        }
        Spacer(Modifier.height(12.dp))

        // 两列宫格（平板宽屏自动 3 列；非懒加载，合集数量少且整页已纵向滚动）
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            shown.chunked(columns).forEach { rowItems ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    rowItems.forEach { c ->
                        Box(Modifier.weight(1f)) {
                            CollectionCard(
                                vm = vm,
                                c = c,
                                episodes = vm.episodesOf(c.id),
                                bound = vm.boundCountOf(c.id),
                                dimmed = dailyLocked,
                                onClick = {
                                    if (dailyLocked) onEnd("daily") else onOpenCollection(c.id)
                                },
                            )
                        }
                    }
                    repeat(columns - rowItems.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }

        if (shown.isEmpty()) {
            Column(
                Modifier.fillMaxWidth().padding(vertical = 48.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text("☁️", fontSize = 48.sp)
                Spacer(Modifier.height(10.dp))
                Text("这个分类还没有合集哦", color = SubColor, fontSize = 15.sp, fontWeight = FontWeight.Bold)
            }
        }

        Spacer(Modifier.height(24.dp))
        Text(
            "内容来自家庭服务端 · 无广告",
            color = SubColor,
            fontSize = 12.sp,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(16.dp))
            }
        }
    }
}

@Composable
private fun CollectionCard(
    vm: BabyViewModel,
    c: CollectionItem,
    episodes: List<EpisodeItem>,
    bound: Int,
    dimmed: Boolean,
    onClick: () -> Unit,
) {
    val from = parseColorSafe(c.from, Color(0xFFFFF0DC))
    val to = parseColorSafe(c.to, Color(0xFFFFD39E))
    Column(
        Modifier
            .fillMaxWidth()
            .alpha(if (dimmed) 0.55f else 1f)
            .clip(RoundedCornerShape(22.dp))
            .background(Color.White)
            .clickable { onClick() }
    ) {
        Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f)) {
            Box(Modifier.matchParentSize().background(Brush.linearGradient(listOf(from, to))))
            if (c.cover.isNotEmpty()) {
                AsyncImage(
                    model = vm.absoluteUrl(c.cover),
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.matchParentSize()
                )
            } else {
                Text(c.emoji, fontSize = 42.sp, modifier = Modifier.align(Alignment.Center))
            }
            Box(
                Modifier
                    .align(Alignment.TopEnd)
                    .padding(8.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(Color.White.copy(alpha = 0.88f))
                    .padding(horizontal = 8.dp, vertical = 3.dp)
            ) {
                Text(
                    if (episodes.isNotEmpty()) "${episodes.size} 集" else "还没有内容",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = InkColor.copy(alpha = 0.72f)
                )
            }
            if (episodes.isNotEmpty()) {
                Box(
                    Modifier
                        .align(Alignment.BottomStart)
                        .padding(8.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(Color.Black.copy(alpha = 0.28f))
                        .padding(horizontal = 8.dp, vertical = 3.dp)
                ) {
                    Text("已绑定 $bound/${episodes.size}", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.White)
                }
            }
        }
        Column(Modifier.padding(horizontal = 12.dp, vertical = 10.dp)) {
            Text(
                c.title,
                fontSize = 16.sp,
                fontWeight = FontWeight.ExtraBold,
                color = InkColor,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Spacer(Modifier.height(4.dp))
            Text(
                c.desc,
                fontSize = 12.sp,
                color = SubColor,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                lineHeight = 17.sp
            )
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                c.zones.forEach { z -> Tag(z, zoneColor(z)) }
                if (c.pace != "正常") Tag(c.pace, BlueMain)
            }
        }
    }
}

@Composable
fun CollectionScreen(
    vm: BabyViewModel,
    collectionId: String,
    onBack: () -> Unit,
    onPlay: (String) -> Unit,
    onEnd: (String) -> Unit,
) {
    val c = vm.collectionOf(collectionId)
    val age = vm.age
    val zone = vm.zone
    val paceOnly = vm.paceOnly

    val wide = LocalConfiguration.current.screenWidthDp >= 900
    Box(Modifier.fillMaxSize().background(BgColor), contentAlignment = Alignment.TopCenter) {
    Column(
        Modifier
            .widthIn(max = 1040.dp)
            .fillMaxWidth()
            .fillMaxHeight()
            .statusBarsPadding()
            .navigationBarsPadding()
    ) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            BackButton(onBack)
            Spacer(Modifier.width(12.dp))
            Text(
                c?.title ?: "合集",
                fontSize = 20.sp,
                fontWeight = FontWeight.ExtraBold,
                color = InkColor,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }

        if (c == null || !Core.visibleCollection(c, age, zone, paceOnly)) {
            Column(
                Modifier.fillMaxWidth().weight(1f),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center
            ) {
                Text("🙈", fontSize = 52.sp)
                Spacer(Modifier.height(12.dp))
                Text("这个合集现在看不了哦", color = SubColor, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(20.dp))
                PillButton("返回首页", modifier = Modifier.width(180.dp), onClick = onBack)
            }
        } else {
            val eps = vm.episodesOf(c.id)
            Column(
                Modifier
                    .weight(1f)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp)
            ) {
                val from = parseColorSafe(c.from, Color(0xFFFFF0DC))
                val to = parseColorSafe(c.to, Color(0xFFFFD39E))
                Box(
                    Modifier
                        .fillMaxWidth()
                        .then(if (wide) Modifier.height(280.dp) else Modifier.aspectRatio(16f / 9f))
                        .clip(RoundedCornerShape(24.dp))
                ) {
                    Box(Modifier.matchParentSize().background(Brush.linearGradient(listOf(from, to))))
                    if (c.cover.isNotEmpty()) {
                        AsyncImage(
                            model = vm.absoluteUrl(c.cover),
                            contentDescription = null,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.matchParentSize()
                        )
                    } else {
                        Text(c.emoji, fontSize = 76.sp, modifier = Modifier.align(Alignment.Center))
                    }
                }
                Spacer(Modifier.height(14.dp))
                Text(c.desc, fontSize = 14.sp, color = SubColor, lineHeight = 21.sp)
                Spacer(Modifier.height(10.dp))
                Row(
                    Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    c.cat.forEach { cid ->
                        CATEGORIES.firstOrNull { it.id == cid }?.let {
                            Tag(it.name, parseColorSafe(it.colorHex, OrangeMain))
                        }
                    }
                    c.zones.forEach { z -> Tag(z, zoneColor(z)) }
                    Tag(c.pace, BlueMain)
                }
                Spacer(Modifier.height(18.dp))
                Text("分集（${eps.size}）", fontSize = 17.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
                Spacer(Modifier.height(10.dp))
                if (eps.isEmpty()) {
                    Text("还没有分集，家长可在后台添加", color = SubColor, fontSize = 14.sp)
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        eps.forEach { ep ->
                            val playable = Core.visibleEpisode(ep, c, age, zone, paceOnly)
                            EpisodeRow(ep, playable) {
                                if (vm.dailyLocked || vm.remainDailySec <= 0) onEnd("daily") else onPlay(ep.id)
                            }
                        }
                    }
                }
                Spacer(Modifier.height(26.dp))
            }
        }
    }
    }
}

@Composable
private fun EpisodeRow(ep: EpisodeItem, playable: Boolean, onClick: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(Color.White)
            .clickable(enabled = playable) { onClick() }
            .padding(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            Modifier.size(42.dp).clip(RoundedCornerShape(13.dp)).background(SoftOrange),
            contentAlignment = Alignment.Center
        ) {
            Text("${ep.no}", color = OrangeDeep, fontSize = 16.sp, fontWeight = FontWeight.ExtraBold)
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(
                ep.title,
                fontSize = 15.sp,
                fontWeight = FontWeight.Bold,
                color = if (playable) InkColor else SubColor,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Spacer(Modifier.height(3.dp))
            Text("${fmtClock(ep.duration)} · ${ep.pace}节奏", fontSize = 12.sp, color = SubColor)
        }
        Spacer(Modifier.width(8.dp))
        if (playable) {
            Box(
                Modifier.size(34.dp).clip(CircleShape).background(SoftOrange),
                contentAlignment = Alignment.Center
            ) {
                Text("▶", color = OrangeDeep, fontSize = 14.sp, fontWeight = FontWeight.Bold)
            }
        } else {
            val label = if (!ep.playable || ep.file.isEmpty()) "待绑定" else "不可看"
            Box(
                Modifier.clip(RoundedCornerShape(10.dp)).background(Color(0xFFF2F0ED))
                    .padding(horizontal = 8.dp, vertical = 4.dp)
            ) {
                Text(label, color = SubColor, fontSize = 11.sp, fontWeight = FontWeight.Bold)
            }
        }
    }
}

// ---------- 后台设置 ----------

private val DAILY_OPTIONS = listOf(5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60)
private val ONCE_OPTIONS = listOf(1, 2, 3, 5, 10, 15, 20)

@Composable
fun SettingsScreen(vm: BabyViewModel, onBack: () -> Unit) {
    val s = vm.settings
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var errMsg by remember { mutableStateOf<String?>(null) }
    var okMsg by remember { mutableStateOf<String?>(null) }
    var editingBirthday by remember { mutableStateOf(false) }
    var birthdayInput by remember { mutableStateOf(s?.birthday ?: "") }
    var editingBase by remember { mutableStateOf(false) }
    var baseInput by remember { mutableStateOf(vm.serverBase) }
    var keyInput by remember { mutableStateOf("") }
    var deviceTokenInput by remember { mutableStateOf("") }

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
            .widthIn(max = 720.dp)
            .fillMaxWidth()
            .fillMaxHeight()
            .statusBarsPadding()
            .navigationBarsPadding()
    ) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            BackButton(onBack)
            Spacer(Modifier.width(12.dp))
            Text("设置", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
        }

        if (s == null) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text("设置加载中…", color = SubColor, fontSize = 14.sp)
            }
            return@Column
        }

        Column(
            Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp)
        ) {
            if (errMsg != null) {
                Banner(errMsg ?: "", Color(0xFFFFF0F0), Color(0xFFD9534F))
                Spacer(Modifier.height(8.dp))
            }
            if (okMsg != null) {
                Banner(okMsg ?: "", Color(0xFFEAF9F4), Color(0xFF0E9F7E))
                Spacer(Modifier.height(8.dp))
            }

            // 后台授权
            SectionCard {
                Text("🔑 后台授权", fontSize = 16.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
                Spacer(Modifier.height(4.dp))
                if (vm.hasAdminToken) {
                    Text("已授权，可修改生日与观看时长", fontSize = 12.sp, color = Color(0xFF0E9F7E))
                } else {
                    Text("修改设置前请粘贴后台授权密钥（见服务端 data/admin-key.txt）", fontSize = 12.sp, color = SubColor)
                    Spacer(Modifier.height(10.dp))
                    KidField(keyInput, { keyInput = it }, "粘贴后台授权密钥", keyboardType = KeyboardType.Password)
                    Spacer(Modifier.height(10.dp))
                    PillButton("验证授权密钥", modifier = Modifier.fillMaxWidth(), enabled = !busy && keyInput.isNotBlank()) {
                        save({ vm.login(keyInput) }, "后台授权成功") { keyInput = "" }
                    }
                }
            }
            Spacer(Modifier.height(12.dp))

            // 宝宝生日
            SectionCard {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("🎂 宝宝生日", fontSize = 16.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
                        Spacer(Modifier.height(4.dp))
                        Text(
                            "${s.birthday} · ${s.age.years}岁${s.age.months}个月 · ${s.zone}档",
                            fontSize = 13.sp,
                            color = SubColor
                        )
                    }
                    SmallButton(if (editingBirthday) "取消" else "修改") {
                        editingBirthday = !editingBirthday
                        birthdayInput = s.birthday
                    }
                }
                if (editingBirthday) {
                    Spacer(Modifier.height(12.dp))
                    KidField(birthdayInput, { birthdayInput = it }, "YYYY-MM-DD")
                    Spacer(Modifier.height(10.dp))
                    PillButton("保存生日", modifier = Modifier.fillMaxWidth(), enabled = !busy) {
                        save({ vm.saveSettings(birthday = birthdayInput.trim()) }, "生日已更新") {
                            editingBirthday = false
                        }
                    }
                }
            }
            Spacer(Modifier.height(12.dp))

            // 每日观看时长
            SectionCard {
                InfoRow("📅 每日观看时长", "${s.dailyLimitSec / 60} 分钟")
                Spacer(Modifier.height(4.dp))
                Text("今天已看 ${vm.dailyUsedSec / 60} 分钟 · 最高 60 分钟", fontSize = 12.sp, color = SubColor)
                Spacer(Modifier.height(12.dp))
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    DAILY_OPTIONS.chunked(4).forEach { row ->
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            row.forEach { m ->
                                OptionChip(
                                    text = "${m}分",
                                    selected = s.dailyLimitSec == m * 60,
                                    activeColor = OrangeMain,
                                ) {
                                    save({ vm.saveSettings(dailyLimitMin = m) }, "每日时长已设为 $m 分钟")
                                }
                            }
                        }
                    }
                }
            }
            Spacer(Modifier.height(12.dp))

            // 单次观看时长
            SectionCard {
                val rule = Core.ruleOf(s.zone)
                val onceMin = s.onceLimitSec / 60
                val options = ONCE_OPTIONS.filter { it <= rule.onceSec / 60 }
                InfoRow("⏱ 单次观看时长", "$onceMin 分钟")
                Spacer(Modifier.height(4.dp))
                Text("${s.zone}档默认 ${rule.onceSec / 60} 分钟，最多不超过档位上限", fontSize = 12.sp, color = SubColor)
                Spacer(Modifier.height(12.dp))
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    options.chunked(4).forEach { row ->
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            row.forEach { m ->
                                OptionChip(
                                    text = "${m}分",
                                    selected = onceMin == m,
                                    activeColor = BlueMain,
                                ) {
                                    save({ vm.saveSettings(onceLimitMin = m) }, "单次时长已设为 $m 分钟")
                                }
                            }
                        }
                    }
                }
            }
            Spacer(Modifier.height(12.dp))

            // 只看慢节奏
            SectionCard {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("🐢 只看慢节奏", fontSize = 16.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
                        Spacer(Modifier.height(4.dp))
                        Text("仅显示「极慢 / 慢」的动画", fontSize = 12.sp, color = SubColor)
                    }
                    Box(
                        Modifier
                            .width(52.dp)
                            .height(30.dp)
                            .clip(RoundedCornerShape(15.dp))
                            .background(if (s.paceOnly) Color(0xFF34D399) else Color(0xFFE3E1DE))
                            .clickable(enabled = !busy) {
                                save(
                                    { vm.saveSettings(paceOnly = !s.paceOnly) },
                                    if (!s.paceOnly) "已开启只看慢节奏" else "已关闭只看慢节奏"
                                )
                            }
                            .padding(3.dp),
                        contentAlignment = if (s.paceOnly) Alignment.CenterEnd else Alignment.CenterStart
                    ) {
                        Box(Modifier.size(24.dp).clip(CircleShape).background(Color.White))
                    }
                }
            }
            Spacer(Modifier.height(12.dp))

            // 服务端地址
            SectionCard {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("🌐 服务端地址", fontSize = 16.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
                        Spacer(Modifier.height(4.dp))
                        Text(vm.serverBase, fontSize = 12.sp, color = SubColor, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    SmallButton(if (editingBase) "取消" else "更改") {
                        editingBase = !editingBase
                        baseInput = vm.serverBase
                    }
                }
                if (editingBase) {
                    Spacer(Modifier.height(12.dp))
                    KidField(baseInput, { baseInput = it }, "http://192.168.1.10:3000", keyboardType = KeyboardType.Uri)
                    Spacer(Modifier.height(10.dp))
                    PillButton("保存并重新连接", modifier = Modifier.fillMaxWidth(), enabled = !busy) {
                        save(
                            { vm.saveSettings(newBase = baseInput, key = keyInput.trim().takeIf { it.isNotBlank() }) },
                            "服务端已更新"
                        ) {
                            editingBase = false
                            keyInput = ""
                            vm.refresh()
                        }
                    }
                }
            }
            Spacer(Modifier.height(12.dp))

            // 专属设备凭证
            SectionCard {
                Text("📱 专属设备凭证", fontSize = 16.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
                Spacer(Modifier.height(4.dp))
                Text(
                    if (vm.hasDeviceToken) "已绑定独立每日额度（无法自行重置）" else "未绑定，使用家庭默认额度",
                    fontSize = 12.sp,
                    color = SubColor
                )
                Spacer(Modifier.height(10.dp))
                KidField(deviceTokenInput, { deviceTokenInput = it }, "在管理后台「设备管理」签发的 deviceToken")
                Spacer(Modifier.height(10.dp))
                PillButton("绑定凭证", modifier = Modifier.fillMaxWidth(), enabled = !busy && deviceTokenInput.isNotBlank()) {
                    save({ vm.saveDeviceToken(deviceTokenInput) }, "设备凭证已保存") { deviceTokenInput = "" }
                }
            }

            Spacer(Modifier.height(16.dp))
            Text(
                "时长调小后不会补回，也不会退回已看时长；每天 0 点自动重新开始。",
                fontSize = 12.sp,
                color = SubColor,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(6.dp))
            Text(
                if (vm.hasDeviceToken) "设备凭证：已绑定独立额度" else "设备凭证：未绑定（使用家庭默认额度）",
                fontSize = 11.sp,
                color = SubColor,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(24.dp))
        }
    }
    }
}

@Composable
private fun SectionCard(content: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(24.dp))
            .background(Color.White)
            .padding(16.dp),
        content = content
    )
}

@Composable
private fun SmallButton(text: String, onClick: () -> Unit) {
    Box(
        Modifier
            .clip(RoundedCornerShape(12.dp))
            .background(SoftOrange)
            .clickable { onClick() }
            .padding(horizontal = 12.dp, vertical = 8.dp)
    ) {
        Text(text, color = OrangeDeep, fontSize = 13.sp, fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun OptionChip(
    text: String,
    selected: Boolean,
    activeColor: Color,
    onClick: () -> Unit,
) {
    Box(
        Modifier
            .width(64.dp)
            .height(40.dp)
            .clip(RoundedCornerShape(14.dp))
            .background(if (selected) activeColor else Color(0xFFF1F0EE))
            .clickable(enabled = !selected) { onClick() },
        contentAlignment = Alignment.Center
    ) {
        Text(
            text,
            color = if (selected) Color.White else Color(0xFF7A7469),
            fontWeight = FontWeight.Bold,
            fontSize = 14.sp
        )
    }
}

@Composable
private fun Banner(text: String, bg: Color, fg: Color) {
    Box(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(bg).padding(12.dp)
    ) {
        Text(text, color = fg, fontSize = 13.sp, fontWeight = FontWeight.Bold)
    }
}

// ---------- 结束页 ----------

private data class EndContent(
    val emoji: String,
    val title: String,
    val desc: String,
    val btn: String,
    val bgTop: Color,
    val bgBottom: Color,
    val accent: Color,
)

@Composable
fun EndScreen(vm: BabyViewModel, type: String, onHome: () -> Unit) {
    val c = when (type) {
        "daily" -> EndContent(
            "🌙", "今天看完啦", "今天的动画时间用完啦，明天再来吧", "好的",
            Color(0xFFE7E9FF), Color(0xFFF1E4FF), Color(0xFF5F27CD)
        )
        "done" -> EndContent(
            "🎉", "看完啦！", "真棒！这个动画片看完啦", "回首页",
            Color(0xFFDDF7EE), Color(0xFFD5F5F0), Color(0xFF0E9F7E)
        )
        else -> EndContent(
            "😌", "休息一下吧", "单次观看时间到啦，让眼睛放松一下哦", "休息好了",
            Color(0xFFFFF1D6), Color(0xFFFFE4CC), Color(0xFFE67E22)
        )
    }
    val remainMin = ceil(vm.remainDailySec / 60.0).toInt()

    Box(
        Modifier
            .fillMaxSize()
            .background(Brush.verticalGradient(listOf(c.bgTop, c.bgBottom)))
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(20.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            Modifier
                .widthIn(max = 560.dp)
                .fillMaxWidth()
                .clip(RoundedCornerShape(28.dp))
                .background(Color.White)
                .padding(horizontal = 24.dp, vertical = 36.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(c.emoji, fontSize = 64.sp)
            Spacer(Modifier.height(14.dp))
            Text(c.title, fontSize = 26.sp, fontWeight = FontWeight.ExtraBold, color = c.accent)
            Spacer(Modifier.height(10.dp))
            Text(c.desc, fontSize = 15.sp, color = SubColor, textAlign = TextAlign.Center)
            Spacer(Modifier.height(10.dp))
            Text(
                "今天已看 ${vm.dailyUsedSec / 60} 分钟 · 还能看 $remainMin 分钟",
                fontSize = 12.sp,
                color = SubColor
            )
            Spacer(Modifier.height(26.dp))
            PillButton(c.btn, modifier = Modifier.fillMaxWidth(), background = c.accent, onClick = onHome)
        }
    }
}
