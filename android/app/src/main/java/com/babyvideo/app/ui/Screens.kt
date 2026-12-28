package com.babyvideo.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.data.CATEGORIES
import com.babyvideo.app.data.Category
import com.babyvideo.app.data.CollectionItem
import com.babyvideo.app.data.Core
import com.babyvideo.app.data.EpisodeItem
import com.babyvideo.app.data.WatchProgress
import com.babyvideo.app.data.fmtClock
import com.babyvideo.app.data.fmtDuration
import kotlinx.coroutines.launch
import kotlin.math.ceil

// ============================================================
// 儿童端界面：启动 / 首次设置 / 首页 / 合集详情 / 家长中心 / 结束页
// 按《3～5 岁儿童视频 APP 统一设计规范》重构：
// 大圆角、蓝色主色、图标优先、单页单主操作、空数据统一引导
// ============================================================

@Composable
fun LoadingScreen() {
    Box(Modifier.fillMaxSize().background(BgColor), contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Box(
                Modifier.size(92.dp).clip(CircleShape).background(BrandBlueSoft),
                contentAlignment = Alignment.Center
            ) { Text("👶", fontSize = 44.sp) }
            Spacer(Modifier.height(18.dp))
            CircularProgressIndicator(color = BrandBlue, strokeWidth = 4.dp, modifier = Modifier.size(36.dp))
            Spacer(Modifier.height(12.dp))
            Text("正在连接服务端…", color = SubColor, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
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
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 24.dp)
        ) {
            Spacer(Modifier.height(12.dp))
            Box(
                Modifier.size(84.dp).clip(CircleShape).background(BrandBlueSoft),
                contentAlignment = Alignment.Center
            ) { Text("👶", fontSize = 42.sp) }
            Spacer(Modifier.height(16.dp))
            Text("宝宝动画", fontSize = 30.sp, fontWeight = FontWeight.Bold, color = InkColor)
            Spacer(Modifier.height(6.dp))
            Text("填好宝宝生日，就能看到适合当前年龄的动画啦", fontSize = 16.sp, color = SubColor, lineHeight = 24.sp)

            if (offline != null) {
                Spacer(Modifier.height(16.dp))
                Banner("⚠️ 连接服务端失败：$offline", Color(0xFFFFF0F0), Color(0xFFC94A4A))
            }

            Spacer(Modifier.height(20.dp))
            Column(Modifier.fillMaxWidth().kidCard(28.dp).padding(20.dp)) {
                Text("服务端地址", fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = InkColor)
                Spacer(Modifier.height(8.dp))
                KidField(base, { base = it }, "http://10.0.2.2:3000", keyboardType = KeyboardType.Uri)
                Spacer(Modifier.height(6.dp))
                Text("安卓模拟器用 10.0.2.2 指向电脑；真机填电脑局域网 IP（需与手机同一网络）", fontSize = 14.sp, color = SubColor, lineHeight = 20.sp)

                Spacer(Modifier.height(18.dp))
                Text("宝宝生日", fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = InkColor)
                Spacer(Modifier.height(8.dp))
                KidField(birthday, { birthday = it }, "例如 2024-05-18")
                Spacer(Modifier.height(6.dp))
                Text("格式 YYYY-MM-DD，用于计算年龄与分区（启蒙/探索/进阶）", fontSize = 14.sp, color = SubColor, lineHeight = 20.sp)

                Spacer(Modifier.height(18.dp))
                Text("后台授权密钥", fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = InkColor)
                Spacer(Modifier.height(8.dp))
                KidField(adminKeyInput, { adminKeyInput = it }, "首次启动见服务端 data/admin-key.txt", keyboardType = KeyboardType.Password)
                Spacer(Modifier.height(6.dp))
                Text("粘贴 512-bit 随机授权密钥；验证一次后本机保存令牌", fontSize = 14.sp, color = SubColor, lineHeight = 20.sp)
            }

            if (err != null) {
                Spacer(Modifier.height(14.dp))
                Banner("⚠️ ${err ?: ""}", Color(0xFFFFF0F0), Color(0xFFC94A4A))
            }

            Spacer(Modifier.height(24.dp))
            PillButton(
                text = if (busy) "连接中…" else "保存并进入",
                enabled = !busy && base.isNotBlank() && birthday.isNotBlank() && adminKeyInput.isNotBlank(),
                height = 60.dp,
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
                "内容保存在家庭服务端，全部终端共享家庭额度",
                fontSize = 14.sp,
                color = MutedColor,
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
    val compact = screenClass() == ScreenClass.Compact

    Box(Modifier.fillMaxSize().background(BgColor)) {
        Column(
            Modifier
                .widthIn(max = 1280.dp)
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = if (compact) 16.dp else 24.dp)
        ) {
            Spacer(Modifier.height(10.dp))
            Column(Modifier.fillMaxWidth().padding(bottom = 12.dp)) {
                Text("宝宝专属动画", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = MutedColor)
                Text("宝宝动画", fontSize = 30.sp, fontWeight = FontWeight.Bold, color = InkColor)
            }

            StatusHeader(age.years, age.months, zone, dailyUsedSec, remainMin, dailyLocked, pct, onOpenSettings)

            if (dailyLocked) {
                Spacer(Modifier.height(12.dp))
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp))
                        .background(Color(0xFFEAF8F0)).padding(horizontal = 16.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("🌙", fontSize = 20.sp)
                    Spacer(Modifier.width(8.dp))
                    Text("今天的动画时间用完啦，明天再来吧", color = Color(0xFF2E7D55), fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                }
            }

            HomeContent(
                vm = vm,
                allEmpty = vm.collections.isEmpty(),
                visibleCats = visibleCats,
                visibleCollections = visibleCollections,
                currentCat = currentCat,
                activeCatObj = activeCatObj,
                shown = shown,
                dailyLocked = dailyLocked,
                onPickCat = { activeCat = it },
                onOpenCollection = onOpenCollection,
                onEnd = onEnd,
                onRefresh = { vm.refresh() },
            )
        }
    }
}

@Composable
private fun StatusHeader(
    years: Int,
    months: Int,
    zone: String,
    dailyUsedSec: Int,
    remainMin: Int,
    dailyLocked: Boolean,
    pct: Float,
    onOpenSettings: () -> Unit,
) {
    Column(Modifier.fillMaxWidth().kidCard(24.dp).padding(16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(56.dp).clip(CircleShape).background(BrandBlueSoft),
                contentAlignment = Alignment.Center
            ) { Text("👶", fontSize = 28.sp) }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    "宝宝 · ${years}岁${months}个月",
                    fontSize = 20.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = InkColor,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(Modifier.height(6.dp))
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Box(
                        Modifier.clip(RoundedCornerShape(12.dp))
                            .background(zoneColor(zone).copy(alpha = 0.14f))
                            .padding(horizontal = 10.dp, vertical = 4.dp)
                    ) {
                        Text("${zone}档", color = zoneColor(zone), fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                    }
                    Text("今天已看 ${dailyUsedSec / 60} 分钟", color = SubColor, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
                }
            }
            Spacer(Modifier.width(8.dp))
            Row(
                Modifier
                    .height(48.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(Color.White)
                    .border(1.dp, LineColor, RoundedCornerShape(16.dp))
                    .clickable { onOpenSettings() }
                    .padding(horizontal = 12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("🔒", fontSize = 14.sp)
                Spacer(Modifier.width(4.dp))
                Text("家长中心", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = InkColor)
            }
        }
        Spacer(Modifier.height(14.dp))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("今日观看进度", color = SubColor, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
            Text(
                if (dailyLocked) "今天看完啦" else "还能看 $remainMin 分钟",
                color = if (dailyLocked) SubColor else BrandBlueDeep,
                fontSize = 15.sp,
                fontWeight = FontWeight.SemiBold
            )
        }
        Spacer(Modifier.height(8.dp))
        KidProgress(pct, Modifier.fillMaxWidth())
    }
}

@Composable
private fun HomeContent(
    vm: BabyViewModel,
    allEmpty: Boolean,
    visibleCats: List<Category>,
    visibleCollections: List<CollectionItem>,
    currentCat: String?,
    activeCatObj: Category?,
    shown: List<CollectionItem>,
    dailyLocked: Boolean,
    onPickCat: (String) -> Unit,
    onOpenCollection: (String) -> Unit,
    onEnd: (String) -> Unit,
    onRefresh: () -> Unit,
) {
    Spacer(Modifier.height(18.dp))
    if (allEmpty) {
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            EmptyStateCard(
                icon = "📭",
                title = "还没有可看的动画",
                desc = "请前往管理后台新建合集、添加分集并上传视频，添加完成后这里会自动显示。",
                steps = listOf("① 新建合集", "② 添加分集", "③ 上传视频"),
                action = "↻ 刷新内容",
                onAction = onRefresh,
            )
        }
    } else {
        if (visibleCats.isNotEmpty()) {
            Row(
                Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(vertical = 2.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                visibleCats.forEach { cat ->
                    val on = cat.id == currentCat
                    val count = visibleCollections.count { it.cat.contains(cat.id) }
                    Row(
                        Modifier
                            .height(48.dp)
                            .clip(RoundedCornerShape(16.dp))
                            .background(if (on) BrandBlueSoft else Color.White)
                            .border(2.dp, if (on) BrandBlue else Color.Transparent, RoundedCornerShape(16.dp))
                            .clickable { onPickCat(cat.id) }
                            .padding(horizontal = 14.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(cat.emoji, fontSize = 20.sp)
                        Spacer(Modifier.width(6.dp))
                        Text(cat.name, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = if (on) BrandBlueDeep else SubColor)
                        Spacer(Modifier.width(6.dp))
                        Text(
                            count.toString(),
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = if (on) BrandBlueDeep.copy(alpha = 0.7f) else MutedColor
                        )
                    }
                }
            }
            Spacer(Modifier.height(16.dp))
        }

        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
            Text(
                if (activeCatObj != null) "${activeCatObj.emoji} ${activeCatObj.name}合集" else "全部合集",
                fontSize = 22.sp,
                fontWeight = FontWeight.Bold,
                color = InkColor
            )
            Spacer(Modifier.weight(1f))
            Text("共 ${shown.size} 个合集", color = SubColor, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
        }
        Spacer(Modifier.height(12.dp))

        val columns = adaptiveColumns()
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            shown.chunked(columns).forEach { rowItems ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    rowItems.forEach { c ->
                        Box(Modifier.weight(1f)) {
                            CollectionCard(
                                vm = vm,
                                c = c,
                                episodes = vm.episodesOf(c.id),
                                dimmed = dailyLocked,
                                onClick = { if (dailyLocked) onEnd("daily") else onOpenCollection(c.id) },
                            )
                        }
                    }
                    repeat(columns - rowItems.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }

        if (shown.isEmpty()) {
            Spacer(Modifier.height(4.dp))
            Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
                EmptyStateCard(
                    icon = "☁️",
                    title = "当前分类还没有可看的合集",
                    desc = "换个分类看看，或在管理后台添加适合宝宝的动画"
                )
            }
        }
    }

    Spacer(Modifier.height(28.dp))
    Text(
        "内容来自家庭服务端 · 无广告",
        color = MutedColor,
        fontSize = 14.sp,
        textAlign = TextAlign.Center,
        modifier = Modifier.fillMaxWidth()
    )
    Spacer(Modifier.height(20.dp))
}

@Composable
private fun CollectionCard(
    vm: BabyViewModel,
    c: CollectionItem,
    episodes: List<EpisodeItem>,
    dimmed: Boolean,
    onClick: () -> Unit,
) {
    val totalSec = episodes.sumOf { it.duration }
    val catName = c.cat.firstOrNull()?.let { cid -> CATEGORIES.firstOrNull { it.id == cid }?.name }
    Column(
        Modifier
            .fillMaxWidth()
            .alpha(if (dimmed) 0.55f else 1f)
            .kidCard(24.dp)
            .clickable { onClick() }
    ) {
        Box(Modifier.fillMaxWidth()) {
            CoverImage(
                vm = vm,
                cover = c.cover,
                emoji = c.emoji,
                from = c.from,
                to = c.to,
                orientation = c.orientation,
                modifier = Modifier.fillMaxWidth(),
                emojiSp = 56,
                radius = 0.dp,
            )
            Box(
                Modifier
                    .align(Alignment.TopStart)
                    .padding(10.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(Color(0x8C263238))
                    .padding(horizontal = 8.dp, vertical = 4.dp)
            ) {
                Text(
                    if (episodes.isNotEmpty()) "${episodes.size} 集" else "待添加",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Color.White
                )
            }
            if (episodes.isNotEmpty() && totalSec > 0) {
                Box(
                    Modifier
                        .align(Alignment.BottomEnd)
                        .padding(10.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(Color(0xA6263238))
                        .padding(horizontal = 8.dp, vertical = 4.dp)
                ) {
                    Text(fmtDuration(totalSec), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
                }
            }
        }
        Column(Modifier.padding(16.dp)) {
            Text(
                c.title,
                fontSize = if (screenClass() == ScreenClass.Compact) 18.sp else 20.sp,
                fontWeight = FontWeight.SemiBold,
                color = InkColor,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                lineHeight = 26.sp
            )
            Spacer(Modifier.height(4.dp))
            Text(
                c.desc.ifBlank { "适合宝宝的动画合集" },
                fontSize = 15.sp,
                color = SubColor,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                lineHeight = 22.sp
            )
            Spacer(Modifier.height(10.dp))
            Row(
                Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                if (catName != null) Tag(catName, BrandBlueDeep)
                c.zones.forEach { z -> Tag(z, zoneColor(z)) }
                if (c.pace != "正常") Tag(c.pace, Color(0xFF8A5A00))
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

    Box(Modifier.fillMaxSize().background(BgColor), contentAlignment = Alignment.TopCenter) {
        Column(
            Modifier
                .widthIn(max = 1120.dp)
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
        ) {
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                BackButton(onBack)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text("合集详情", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = MutedColor)
                    Text(
                        c?.title ?: "合集",
                        fontSize = 20.sp,
                        fontWeight = FontWeight.Bold,
                        color = InkColor,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }

            if (c == null || !Core.visibleCollection(c, age, zone, paceOnly)) {
                Column(
                    Modifier.fillMaxWidth().weight(1f).padding(20.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center
                ) {
                    Box(
                        Modifier.size(88.dp).clip(CircleShape).background(BrandBlueSoft),
                        contentAlignment = Alignment.Center
                    ) { Text("🔒", fontSize = 40.sp) }
                    Spacer(Modifier.height(16.dp))
                    Text("这个合集现在看不了哦", color = InkColor, fontSize = 22.sp, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(8.dp))
                    Text("换个适合宝宝的动画吧", color = SubColor, fontSize = 16.sp)
                    Spacer(Modifier.height(24.dp))
                    PillButton("返回首页", modifier = Modifier.width(200.dp), onClick = onBack)
                }
            } else {
                val eps = vm.episodesOf(c.id)
                val totalSec = eps.sumOf { it.duration }
                val watch = vm.watchProgress
                // 续播只在当前可见 / 可看的分集里挑，避免推荐到年龄或节奏过滤掉的分集
                val visibleEps = eps.filter { Core.visibleEpisode(it, c, age, zone, paceOnly) }
                val resume = watch.resumeTarget(c.id, visibleEps)
                val resumeEp = eps.firstOrNull { it.id == resume?.episodeId }
                val resumeEntry = resume?.let { watch.get(it.episodeId) }
                val resumePct = if (resumeEntry != null && resumeEntry.durationSec > 0)
                    (resumeEntry.posSec.toFloat() / resumeEntry.durationSec).coerceIn(0f, 1f) else 0f
                val resumeLabel = when (resume?.reason) {
                    "continue" -> "继续观看"
                    "next" -> "接着看下一集"
                    "rewatch" -> "再看一遍"
                    else -> "开始观看"
                }
                val resumeSub = when {
                    resume?.reason == "continue" && resume.posSec > 0 -> "上次看到 ${fmtClock(resume.posSec)}"
                    resume?.reason == "continue" -> "从头开始看这一集"
                    resume?.reason == "next" -> "上一集已看完，从这一集开始"
                    resume?.reason == "rewatch" -> "这个合集已全部看完啦"
                    else -> "从第一集开始看吧"
                }

                Column(Modifier.weight(1f).padding(horizontal = 16.dp)) {
                    // 紧凑合集信息：封面 + 标题 + 单行简介 + 标签，不再占用整屏
                    Row(
                        Modifier.fillMaxWidth().kidCard(22.dp).padding(10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(Modifier.width(if (c.orientation == "portrait") 54.dp else 104.dp)) {
                            CoverImage(
                                vm = vm,
                                cover = c.cover,
                                emoji = c.emoji,
                                from = c.from,
                                to = c.to,
                                orientation = c.orientation,
                                modifier = Modifier.fillMaxWidth(),
                                emojiSp = 28,
                                radius = 14.dp,
                            )
                        }
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(
                                c.title,
                                fontSize = 20.sp,
                                fontWeight = FontWeight.Bold,
                                color = InkColor,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                c.desc.ifBlank { "适合宝宝的动画合集" },
                                fontSize = 14.sp,
                                color = SubColor,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Spacer(Modifier.height(6.dp))
                            Row(
                                Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                c.cat.forEach { cid ->
                                    CATEGORIES.firstOrNull { it.id == cid }?.let { Tag(it.name, BrandBlueDeep) }
                                }
                                c.zones.forEach { z -> Tag("${z}档", zoneColor(z)) }
                                if (c.pace != "正常") Tag("${c.pace}节奏", Color(0xFF8A5A00))
                                Tag(
                                    "共 ${eps.size} 集" + if (totalSec > 0) " · ${fmtDuration(totalSec)}" else "",
                                    SubColor
                                )
                            }
                        }
                    }

                    // 继续观看：本机记住上次看到哪一集、哪一秒
                    if (resume != null && resumeEp != null) {
                        Spacer(Modifier.height(10.dp))
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(22.dp))
                                .background(BrandBlueSoft)
                                .border(2.dp, BrandBlue, RoundedCornerShape(22.dp))
                                .clickable {
                                    if (vm.dailyLocked || vm.remainDailySec <= 0) onEnd("daily")
                                    else onPlay(resume.episodeId)
                                }
                                .padding(10.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Box(
                                Modifier.width(
                                    if ((resumeEp.orientation ?: c.orientation) == "portrait") 44.dp else 82.dp
                                )
                            ) {
                                CoverImage(
                                    vm = vm,
                                    cover = resumeEp.cover ?: c.cover,
                                    emoji = resumeEp.emoji ?: c.emoji,
                                    from = resumeEp.from ?: c.from,
                                    to = resumeEp.to ?: c.to,
                                    orientation = resumeEp.orientation ?: c.orientation,
                                    modifier = Modifier.fillMaxWidth(),
                                    emojiSp = 24,
                                    radius = 12.dp,
                                )
                            }
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text("⏱ $resumeLabel", fontSize = 12.sp, color = BrandBlueDeep, fontWeight = FontWeight.Bold)
                                Text(
                                    "第 ${resumeEp.no} 集 · ${resumeEp.title}",
                                    fontSize = 16.sp, fontWeight = FontWeight.Bold, color = InkColor,
                                    maxLines = 1, overflow = TextOverflow.Ellipsis
                                )
                                Text(resumeSub, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = SubColor)
                                if (resumePct > 0f) {
                                    Spacer(Modifier.height(5.dp))
                                    KidProgress(resumePct, Modifier.fillMaxWidth(), height = 6.dp)
                                }
                            }
                            Spacer(Modifier.width(10.dp))
                            Box(
                                Modifier.size(46.dp).clip(CircleShape).background(BrandBlue),
                                contentAlignment = Alignment.Center
                            ) { Text("▶", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold) }
                        }
                    }

                    Spacer(Modifier.height(12.dp))
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
                        Text("选一集", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = InkColor)
                        Spacer(Modifier.weight(1f))
                        Text("共 ${eps.size} 集 · 可拖动进度 / 自动下一集", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = SubColor)
                    }
                    Spacer(Modifier.height(8.dp))
                    if (eps.isEmpty()) {
                        EmptyStateCard(
                            icon = "📼",
                            title = "还没有分集",
                            desc = "请前往管理后台添加分集并绑定本地视频",
                        )
                    } else {
                        Column(
                            Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(bottom = 12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            eps.forEach { ep ->
                                val playable = Core.visibleEpisode(ep, c, age, zone, paceOnly)
                                EpisodeRow(vm, c, ep, playable) {
                                    if (vm.dailyLocked || vm.remainDailySec <= 0) onEnd("daily") else onPlay(ep.id)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun EpisodeRow(
    vm: BabyViewModel,
    c: CollectionItem,
    ep: EpisodeItem,
    playable: Boolean,
    onClick: () -> Unit,
) {
    val o = ep.orientation ?: c.orientation
    val coverW = if (o == "portrait") 46.dp else 78.dp
    val saved = vm.watchProgress.get(ep.id)
    val done = vm.watchProgress.isCompleted(saved)
    val inProgress = saved != null && !done && saved.posSec >= WatchProgress.RESUME_MIN_SEC
    val epPct = if (saved != null && saved.durationSec > 0)
        (saved.posSec.toFloat() / saved.durationSec).coerceIn(0f, 1f) else 0f
    Row(
        Modifier
            .fillMaxWidth()
            .alpha(if (playable) 1f else 0.6f)
            .kidCard(18.dp)
            .border(
                if (inProgress) 2.dp else 0.dp,
                if (inProgress) BrandBlue else Color.Transparent,
                RoundedCornerShape(18.dp)
            )
            .clickable(enabled = playable) { onClick() }
            .padding(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(Modifier.width(coverW)) {
            CoverImage(
                vm = vm,
                cover = ep.cover ?: c.cover,
                emoji = ep.emoji ?: c.emoji,
                from = ep.from ?: c.from,
                to = ep.to ?: c.to,
                orientation = o,
                modifier = Modifier.fillMaxWidth(),
                emojiSp = 22,
                radius = 12.dp,
            )
        }
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(
                ep.title,
                fontSize = 16.sp,
                fontWeight = FontWeight.SemiBold,
                color = InkColor,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Spacer(Modifier.height(3.dp))
            Text(
                "第 ${ep.no} 集 · " + (if (playable) fmtDuration(ep.duration) else "还没有内容") +
                    when {
                        done -> "  ✓ 已看完"
                        inProgress -> "  ·  上次看到 ${fmtClock(saved!!.posSec)}"
                        else -> ""
                    },
                fontSize = 12.sp,
                color = if (inProgress) BrandBlueDeep else SubColor,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            if (inProgress) {
                Spacer(Modifier.height(4.dp))
                KidProgress(epPct, Modifier.fillMaxWidth(), height = 5.dp)
            }
        }
        Spacer(Modifier.width(8.dp))
        Box(
            Modifier.size(44.dp).clip(CircleShape)
                .background(if (playable) BrandBlue else Color(0xFFF1F5F9)),
            contentAlignment = Alignment.Center
        ) {
            Text(
                if (playable) "▶" else "🔒",
                color = if (playable) Color.White else MutedColor,
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold
            )
        }
    }
}

// ---------- 家长中心 ----------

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
    var pinInput by remember { mutableStateOf("") }
    var newPinInput by remember { mutableStateOf("") }
    var confirmPinInput by remember { mutableStateOf("") }
    var editingPin by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) { vm.refreshParentGate() }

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
                .widthIn(max = 880.dp)
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
        ) {
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                BackButton(onBack)
                Spacer(Modifier.width(12.dp))
                Column {
                    Text("家长中心", fontSize = 26.sp, fontWeight = FontWeight.Bold, color = InkColor)
                    Text("家长设置 · 请勿让孩子单独操作", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = MutedColor)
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
            ) {
                if (errMsg != null) {
                    Banner("⚠️ ${errMsg ?: ""}", Color(0xFFFFF0F0), Color(0xFFC94A4A))
                    Spacer(Modifier.height(8.dp))
                }
                if (okMsg != null) {
                    Banner("✓ ${okMsg ?: ""}", Color(0xFFEAF8F0), Color(0xFF2E7D55))
                    Spacer(Modifier.height(8.dp))
                }

                // 家长中心访问密码门禁：未解锁时仅展示密码设置/输入，不渲染任何设置项
                if (!vm.hasParentToken) {
                    SectionCard {
                        if (vm.parentPinConfigured) {
                            SectionTitle("🔒", "请输入访问密码")
                            Spacer(Modifier.height(10.dp))
                            Text(
                                "家长中心仅限大人进入，输入访问密码后才能查看和操作",
                                fontSize = 14.sp, color = SubColor, lineHeight = 20.sp
                            )
                            Spacer(Modifier.height(12.dp))
                            KidField(pinInput, { pinInput = it }, "访问密码（6~32 位）", keyboardType = KeyboardType.Password)
                            Spacer(Modifier.height(12.dp))
                            PillButton("解锁家长中心", modifier = Modifier.fillMaxWidth(), enabled = !busy && pinInput.length >= 6) {
                                save({ vm.verifyParentPin(pinInput) }, "家长中心已解锁") { pinInput = "" }
                            }
                        } else {
                            SectionTitle("🔑", "设置家长中心访问密码")
                            Spacer(Modifier.height(10.dp))
                            Text(
                                "设置 6~32 位访问密码，之后进入家长中心都需要输入，可随时在家长中心内修改",
                                fontSize = 14.sp, color = SubColor, lineHeight = 20.sp
                            )
                            Spacer(Modifier.height(12.dp))
                            KidField(newPinInput, { newPinInput = it }, "访问密码（6~32 位）", keyboardType = KeyboardType.Password)
                            Spacer(Modifier.height(10.dp))
                            KidField(confirmPinInput, { confirmPinInput = it }, "确认访问密码", keyboardType = KeyboardType.Password)
                            Spacer(Modifier.height(12.dp))
                            PillButton(
                                "设置密码并进入",
                                modifier = Modifier.fillMaxWidth(),
                                enabled = !busy && newPinInput.length >= 6 && newPinInput == confirmPinInput
                            ) {
                                save({ vm.setupParentPin(newPinInput) }, "访问密码已设置") {
                                    newPinInput = ""
                                    confirmPinInput = ""
                                }
                            }
                        }
                    }
                    return@Column
                }

                // 访问密码管理（宝宝端家长中心内可修改）
                SectionCard {
                    SectionTitle("🔑", "家长中心访问密码", if (vm.parentPinConfigured) "已开启" else "未设置")
                    Spacer(Modifier.height(10.dp))
                    Text(
                        "孩子进入家长中心需输入访问密码；修改密码需验证当前密码",
                        fontSize = 14.sp, color = SubColor, lineHeight = 20.sp
                    )
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        SmallButton(if (editingPin) "取消" else "修改密码") {
                            editingPin = !editingPin
                            pinInput = ""
                            newPinInput = ""
                            confirmPinInput = ""
                        }
                        SmallButton("锁定") {
                            vm.logoutParent()
                            editingPin = false
                        }
                    }
                    if (editingPin) {
                        Spacer(Modifier.height(12.dp))
                        KidField(pinInput, { pinInput = it }, "当前访问密码", keyboardType = KeyboardType.Password)
                        Spacer(Modifier.height(10.dp))
                        KidField(newPinInput, { newPinInput = it }, "新访问密码（6~32 位）", keyboardType = KeyboardType.Password)
                        Spacer(Modifier.height(10.dp))
                        KidField(confirmPinInput, { confirmPinInput = it }, "确认新密码", keyboardType = KeyboardType.Password)
                        Spacer(Modifier.height(12.dp))
                        PillButton(
                            "保存新密码",
                            modifier = Modifier.fillMaxWidth(),
                            enabled = !busy && pinInput.isNotEmpty() && newPinInput.length >= 6 && newPinInput == confirmPinInput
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
                Spacer(Modifier.height(12.dp))

                // 后台授权（修改生日/时长等设置沿用后台授权密钥约定）
                SectionCard {
                    SectionTitle("🔒", "后台授权")
                    Spacer(Modifier.height(10.dp))
                    if (vm.hasAdminToken) {
                        Text("已授权，可修改生日与观看时长", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFF2E7D55))
                    } else {
                        Text(
                            "修改生日与观看时长需粘贴后台授权密钥（见服务端 data/admin-key.txt）",
                            fontSize = 14.sp, color = SubColor, lineHeight = 20.sp
                        )
                        Spacer(Modifier.height(12.dp))
                        KidField(keyInput, { keyInput = it }, "粘贴后台授权密钥", keyboardType = KeyboardType.Password)
                        Spacer(Modifier.height(12.dp))
                        PillButton("验证授权密钥", modifier = Modifier.fillMaxWidth(), enabled = !busy && keyInput.isNotBlank()) {
                            save({ vm.login(keyInput) }, "后台授权成功") { keyInput = "" }
                        }
                    }
                }
                Spacer(Modifier.height(12.dp))

                // 宝宝生日
                SectionCard {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            Modifier.size(40.dp).clip(CircleShape).background(Color(0xFFFFF4D6)),
                            contentAlignment = Alignment.Center
                        ) { Text("🎂", fontSize = 20.sp) }
                        Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) {
                            Text("宝宝生日", fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = InkColor)
                            Spacer(Modifier.height(3.dp))
                            Text(
                                "${s.birthday} · ${s.age.years}岁${s.age.months}个月 · ${s.zone}档",
                                fontSize = 14.sp, color = SubColor, maxLines = 1, overflow = TextOverflow.Ellipsis
                            )
                        }
                        Spacer(Modifier.width(8.dp))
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
                    SectionTitle("📅", "每日观看时长", "${s.dailyLimitSec / 60} 分钟")
                    Spacer(Modifier.height(8.dp))
                    Text("今天已看 ${vm.dailyUsedSec / 60} 分钟 · 最高 60 分钟", fontSize = 14.sp, color = SubColor)
                    Spacer(Modifier.height(14.dp))
                    val perRow = if (screenClass() == ScreenClass.Compact) 4 else 6
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        DAILY_OPTIONS.chunked(perRow).forEach { row ->
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                row.forEach { m ->
                                    OptionChip(
                                        text = "${m}分",
                                        selected = s.dailyLimitSec == m * 60,
                                        modifier = Modifier.weight(1f),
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
                    SectionTitle("⏱", "单次观看时长", "$onceMin 分钟")
                    Spacer(Modifier.height(8.dp))
                    Text("${s.zone}档默认 ${rule.onceSec / 60} 分钟，最多不超过档位上限", fontSize = 14.sp, color = SubColor)
                    Spacer(Modifier.height(14.dp))
                    val perRow = if (screenClass() == ScreenClass.Compact) 4 else 6
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        options.chunked(perRow).forEach { row ->
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                row.forEach { m ->
                                    OptionChip(
                                        text = "${m}分",
                                        selected = onceMin == m,
                                        modifier = Modifier.weight(1f),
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
                        Box(
                            Modifier.size(40.dp).clip(CircleShape).background(Color(0xFFEAF8F0)),
                            contentAlignment = Alignment.Center
                        ) { Text("🐢", fontSize = 20.sp) }
                        Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) {
                            Text("只看慢节奏", fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = InkColor)
                            Spacer(Modifier.height(3.dp))
                            Text(
                                "仅显示「极慢 / 慢」的动画 · ${if (s.paceOnly) "已开启" else "已关闭"}",
                                fontSize = 14.sp, color = SubColor
                            )
                        }
                        Spacer(Modifier.width(8.dp))
                        SettingsSwitch(checked = s.paceOnly, enabled = !busy) {
                            save(
                                { vm.saveSettings(paceOnly = !s.paceOnly) },
                                if (!s.paceOnly) "已开启只看慢节奏" else "已关闭只看慢节奏"
                            )
                        }
                    }
                }
                Spacer(Modifier.height(12.dp))

                // 服务端地址
                SectionCard {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            Modifier.size(40.dp).clip(CircleShape).background(BrandBlueSoft),
                            contentAlignment = Alignment.Center
                        ) { Text("🌐", fontSize = 20.sp) }
                        Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) {
                            Text("服务端地址", fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = InkColor)
                            Spacer(Modifier.height(3.dp))
                            Text(vm.serverBase, fontSize = 14.sp, color = SubColor, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        Spacer(Modifier.width(8.dp))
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
                Spacer(Modifier.height(18.dp))
                Text(
                    "时长调小后不会补回，也不会退回已看时长；每天 0 点自动重新开始。",
                    fontSize = 14.sp,
                    color = MutedColor,
                    textAlign = TextAlign.Center,
                    lineHeight = 20.sp,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.height(28.dp))
            }
        }
    }
}

@Composable
private fun SectionCard(content: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier
            .fillMaxWidth()
            .kidCard(24.dp)
            .padding(16.dp),
        content = content
    )
}

@Composable
private fun SectionTitle(emoji: String, title: String, trailing: String? = null) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier.size(40.dp).clip(CircleShape).background(BrandBlueSoft),
            contentAlignment = Alignment.Center
        ) { Text(emoji, fontSize = 20.sp) }
        Spacer(Modifier.width(10.dp))
        Text(title, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = InkColor, modifier = Modifier.weight(1f))
        if (trailing != null) {
            Box(
                Modifier.clip(RoundedCornerShape(12.dp)).background(BrandBlueSoft)
                    .padding(horizontal = 10.dp, vertical = 5.dp)
            ) {
                Text(trailing, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = BrandBlueDeep)
            }
        }
    }
}

@Composable
private fun SmallButton(text: String, onClick: () -> Unit) {
    Box(
        Modifier
            .height(48.dp)
            .clip(RoundedCornerShape(16.dp))
            .background(FieldBg)
            .clickable { onClick() }
            .padding(horizontal = 16.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(text, color = BrandBlueDeep, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun OptionChip(
    text: String,
    selected: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Box(
        modifier
            .height(52.dp)
            .clip(RoundedCornerShape(16.dp))
            .background(if (selected) BrandBlue else FieldBg)
            .clickable(enabled = !selected) { onClick() },
        contentAlignment = Alignment.Center
    ) {
        Text(
            text,
            color = if (selected) Color.White else SubColor,
            fontWeight = FontWeight.SemiBold,
            fontSize = 16.sp
        )
    }
}

@Composable
private fun SettingsSwitch(checked: Boolean, enabled: Boolean, onToggle: () -> Unit) {
    Box(
        Modifier
            .width(64.dp)
            .height(48.dp)
            .clickable(enabled = enabled) { onToggle() },
        contentAlignment = if (checked) Alignment.CenterEnd else Alignment.CenterStart
    ) {
        Box(
            Modifier
                .width(58.dp)
                .height(34.dp)
                .clip(RoundedCornerShape(17.dp))
                .background(if (checked) BrandBlue else Color(0xFFDDE3EA))
                .padding(3.dp),
            contentAlignment = if (checked) Alignment.CenterEnd else Alignment.CenterStart
        ) {
            Box(Modifier.size(28.dp).clip(CircleShape).background(Color.White))
        }
    }
}

@Composable
private fun Banner(text: String, bg: Color, fg: Color) {
    Box(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(bg).padding(14.dp)
    ) {
        Text(text, color = fg, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, lineHeight = 22.sp)
    }
}

// ---------- 结束页 ----------

private data class EndContent(
    val emoji: String,
    val title: String,
    val desc: String,
    val btn: String,
    val bubble: Color,
)

@Composable
fun EndScreen(vm: BabyViewModel, type: String, onHome: () -> Unit) {
    val c = when (type) {
        "daily" -> EndContent(
            "🌙", "今天看完啦", "今天的动画时间用完啦，明天再来吧", "好的",
            Color(0xFFEDE9FF)
        )
        "done" -> EndContent(
            "🎉", "看完啦！", "真棒！这个动画片看完啦", "回首页",
            Color(0xFFE6F8EE)
        )
        else -> EndContent(
            "😌", "休息一下吧", "单次观看时间到啦，让眼睛放松一下，看看远处吧", "休息好了",
            Color(0xFFFFF4D6)
        )
    }
    val remainMin = ceil(vm.remainDailySec / 60.0).toInt()

    Box(
        Modifier
            .fillMaxSize()
            .background(BgColor)
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(20.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            Modifier
                .widthIn(max = 480.dp)
                .fillMaxWidth()
                .kidCard(28.dp)
                .padding(horizontal = 24.dp, vertical = 36.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Box(
                Modifier.size(104.dp).clip(CircleShape).background(c.bubble),
                contentAlignment = Alignment.Center
            ) { Text(c.emoji, fontSize = 54.sp) }
            Spacer(Modifier.height(18.dp))
            Text(c.title, fontSize = 28.sp, fontWeight = FontWeight.Bold, color = InkColor)
            Spacer(Modifier.height(10.dp))
            Text(c.desc, fontSize = 17.sp, color = SubColor, textAlign = TextAlign.Center, lineHeight = 26.sp)
            Spacer(Modifier.height(16.dp))
            Row(
                Modifier.clip(RoundedCornerShape(14.dp)).background(Color(0xFFF7F3EA))
                    .padding(horizontal = 14.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    "今天已看 ${vm.dailyUsedSec / 60} 分钟 · 还能看 $remainMin 分钟",
                    fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = SubColor
                )
            }
            Spacer(Modifier.height(26.dp))
            PillButton(
                c.btn,
                modifier = Modifier.fillMaxWidth(),
                height = 60.dp,
                onClick = onHome,
            )
        }
    }
}
