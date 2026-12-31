package com.babyvideo.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.ClickableText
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
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.BuildConfig
import com.babyvideo.app.data.CATEGORIES
import com.babyvideo.app.data.Category
import com.babyvideo.app.data.CollectionItem
import com.babyvideo.app.data.Core
import com.babyvideo.app.data.EpisodeItem
import com.babyvideo.app.data.EpisodeRange
import com.babyvideo.app.data.WatchProgress
import com.babyvideo.app.data.episodeRangeIndex
import com.babyvideo.app.data.episodeRanges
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

    Box(Modifier.fillMaxSize().background(BgColor).statusBarsPadding().navigationBarsPadding()) {
        Column(
            Modifier
                .widthIn(max = 560.dp)
                .fillMaxSize()
                .padding(horizontal = 20.dp, vertical = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            Box(
                Modifier.size(84.dp).clip(CircleShape).background(BrandBlueSoft),
                contentAlignment = Alignment.Center
            ) { Text("👶", fontSize = 42.sp) }
            Spacer(Modifier.height(16.dp))
            Text("宝宝动画", fontSize = 30.sp, fontWeight = FontWeight.Bold, color = InkColor)
            Spacer(Modifier.height(6.dp))
            Text("只需填写出生年月日，就能看到适合当前年龄的动画啦", fontSize = 16.sp, color = SubColor)

            if (offline != null) {
                Spacer(Modifier.height(16.dp))
                Banner("⚠️ 连接服务端失败：$offline", Color(0xFFFFF0F0), Color(0xFFB83C3C))
                Spacer(Modifier.height(16.dp))
                PillButton("↻ 重试连接", modifier = Modifier.fillMaxWidth(), onClick = onRetry)
            } else {
                Spacer(Modifier.height(20.dp))
                Column(Modifier.fillMaxWidth().kidCard(28.dp).padding(20.dp)) {
                    Text("宝宝的生日", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = InkColor)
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
                    Banner("⚠️ $err", Color(0xFFFFF0F0), Color(0xFFB83C3C))
                }
                Spacer(Modifier.height(24.dp))
                PillButton(
                    text = if (busy) "正在保存…" else "确定，开始看动画",
                    enabled = !busy,
                    height = 60.dp,
                    modifier = Modifier.fillMaxWidth(),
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
fun HomeScreen(
    vm: BabyViewModel,
    onOpenSettings: () -> Unit,
    onOpenCollection: (String) -> Unit,
    onOpenPlayer: (String) -> Unit,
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

    var query by remember { mutableStateOf("") }
    val visibleCollections = vm.collections.filter { Core.visibleCollection(it, age, zone, paceOnly) }
    val visibleCats = CATEGORIES.filter { cat -> visibleCollections.any { it.cat.contains(cat.id) } }
    val currentCat = if (visibleCats.any { it.id == vm.activeCat }) vm.activeCat else visibleCats.firstOrNull()?.id
    val trimmedQuery = query.trim()
    val shown = if (trimmedQuery.isNotEmpty()) {
        visibleCollections.filter { it.title.contains(trimmedQuery) }
    } else {
        visibleCollections.filter { currentCat != null && it.cat.contains(currentCat) }
    }
    val recent = remember(vm.watchProgress.revision(), visibleCollections, vm.episodes) {
        vm.watchProgress.recent(vm.episodes, visibleCollections)
    }
    val favVisible = vm.favorites.mapNotNull { id -> visibleCollections.firstOrNull { it.id == id } }
    val compact = screenClass() == ScreenClass.Compact

    // 固定视口：整页不滚动，顶栏/状态/分类/标题固定，仅卡片列表内部滚动
    Box(Modifier.fillMaxSize().background(BgColor)) {
        Column(
            Modifier
                .widthIn(max = 1280.dp)
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(horizontal = if (compact) 16.dp else 24.dp)
        ) {
            StatusHeader(age.years, age.months, zone, dailyUsedSec, remainMin, dailyLocked, pct, onOpenSettings)

            if (dailyLocked) {
                Spacer(Modifier.height(8.dp))
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp))
                        .background(Color(0xFFE8F7EE)).padding(horizontal = 16.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("🌙", fontSize = 18.sp)
                    Spacer(Modifier.width(8.dp))
                    Text("今天的动画时间用完啦，明天再来吧", color = Color(0xFF2E7D55), fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                }
            }

            Spacer(Modifier.height(10.dp))
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp))
                    .background(Color.White).padding(horizontal = 14.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("🔍", fontSize = 18.sp)
                Spacer(Modifier.width(10.dp))
                BasicTextField(
                    value = query,
                    onValueChange = { query = it },
                    singleLine = true,
                    textStyle = TextStyle(fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = InkColor),
                    modifier = Modifier.weight(1f),
                    decorationBox = { inner ->
                        if (query.isEmpty()) Text("搜索动画片", fontSize = 16.sp, color = MutedColor)
                        inner()
                    }
                )
                if (query.isNotEmpty()) {
                    Box(
                        Modifier.size(32.dp).clip(CircleShape).background(BrandBlueSoft)
                            .clickable { query = "" },
                        contentAlignment = Alignment.Center
                    ) { Text("✕", fontSize = 14.sp, color = BrandBlueDeep) }
                }
            }

            if (trimmedQuery.isEmpty() && visibleCats.isNotEmpty()) {
                Spacer(Modifier.height(12.dp))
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
                                .clickable { vm.selectCat(cat.id) }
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
            }

            // 分类栏已包含分类与数量，不再重复分区标题；卡片列表区域固定高度，内部滚动
            Spacer(Modifier.height(14.dp))

            // 卡片列表区域固定高度，内部滚动；卡片尺寸固定
            Column(
                Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(bottom = 12.dp)
            ) {
                if (trimmedQuery.isEmpty() && recent.isNotEmpty()) {
                    Text("🕒 最近播放", fontSize = 17.sp, fontWeight = FontWeight.Bold, color = InkColor)
                    Spacer(Modifier.height(8.dp))
                    Row(
                        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(bottom = 12.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        recent.forEach { (ep, entry) ->
                            val col = visibleCollections.firstOrNull { it.id == ep.collectionId }
                            val pctDone = if (entry.durationSec > 0) (entry.posSec.toFloat() / entry.durationSec).coerceIn(0f, 1f) else 0f
                            Column(
                                Modifier.width(140.dp).clip(RoundedCornerShape(18.dp))
                                    .background(Color.White).clickable { onOpenPlayer(ep.id) }
                            ) {
                                Box(
                                    Modifier.fillMaxWidth().height(78.dp).background(
                                        Brush.linearGradient(
                                            listOf(
                                                parseColorSafe(col?.from ?: "#FFF4D6", Color(0xFFFFF4D6)),
                                                parseColorSafe(col?.to ?: "#D3E8FF", Color(0xFFD3E8FF)),
                                            )
                                        )
                                    ),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(col?.emoji ?: "🎬", fontSize = 30.sp)
                                    Text(
                                        "第 ${ep.no} 集",
                                        fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.White,
                                        modifier = Modifier.align(Alignment.TopEnd).padding(6.dp)
                                            .clip(RoundedCornerShape(8.dp)).background(Color.Black.copy(alpha = 0.45f))
                                            .padding(horizontal = 6.dp, vertical = 2.dp)
                                    )
                                }
                                Column(Modifier.padding(horizontal = 10.dp, vertical = 8.dp)) {
                                    Text(
                                        col?.title ?: ep.title, fontSize = 14.sp,
                                        fontWeight = FontWeight.SemiBold, color = InkColor,
                                        maxLines = 1, overflow = TextOverflow.Ellipsis
                                    )
                                    Spacer(Modifier.height(6.dp))
                                    KidProgress(
                                        progress = pctDone, modifier = Modifier.fillMaxWidth(),
                                        track = Color(0xFFE6F2FF), start = BrandBlue, end = BrandBlue, height = 4.dp
                                    )
                                }
                            }
                        }
                    }
                }
                if (trimmedQuery.isEmpty() && favVisible.isNotEmpty()) {
                    Text("⭐ 我的收藏", fontSize = 17.sp, fontWeight = FontWeight.Bold, color = InkColor)
                    Spacer(Modifier.height(8.dp))
                    Row(
                        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(bottom = 12.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        favVisible.forEach { c ->
                            Column(
                                Modifier.width(140.dp).clip(RoundedCornerShape(18.dp))
                                    .background(Color.White).clickable { onOpenCollection(c.id) }
                            ) {
                                Box(
                                    Modifier.fillMaxWidth().height(78.dp).background(
                                        Brush.linearGradient(listOf(parseColorSafe(c.from, Color(0xFFFFF4D6)), parseColorSafe(c.to, Color(0xFFD3E8FF))))
                                    ),
                                    contentAlignment = Alignment.Center
                                ) { Text(c.emoji, fontSize = 30.sp) }
                                Text(
                                    c.title, fontSize = 14.sp, fontWeight = FontWeight.SemiBold,
                                    color = InkColor, maxLines = 1, overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp)
                                )
                            }
                        }
                    }
                }
                if (vm.collections.isEmpty()) {
                    EmptyStateCard(
                        icon = "📭",
                        title = "还没有可看的动画",
                        desc = "请前往管理后台新建合集、添加分集并上传视频，添加完成后这里会自动显示。",
                        steps = listOf("① 新建合集", "② 添加分集", "③ 上传视频"),
                        action = "↻ 刷新内容",
                        onAction = { vm.refresh() },
                    )
                } else if (shown.isEmpty()) {
                    EmptyStateCard(
                        icon = "☁️",
                        title = "当前分类还没有可看的合集",
                        desc = "换个分类看看，或在管理后台添加适合宝宝的动画"
                    )
                } else {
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
                                            compact = compact,
                                            onClick = { if (dailyLocked) onEnd("daily") else onOpenCollection(c.id) },
                                        )
                                    }
                                }
                                repeat(columns - rowItems.size) { Spacer(Modifier.weight(1f)) }
                            }
                        }
                    }
                }
            }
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
    Column(Modifier.fillMaxWidth().kidCard(24.dp).padding(14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(48.dp).clip(CircleShape).background(BrandBlueSoft),
                contentAlignment = Alignment.Center
            ) { Text("👶", fontSize = 26.sp) }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    "宝宝 · ${years}岁${months}个月",
                    fontSize = 19.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = InkColor,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(Modifier.height(5.dp))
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
            Box(
                Modifier
                    .size(48.dp)
                    .clip(CircleShape)
                    .background(Color(0xFFFFF4E5))
                    .clickable { onOpenSettings() },
                contentAlignment = Alignment.Center
            ) { Text("🔒", fontSize = 18.sp) }
        }
        Spacer(Modifier.height(12.dp))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("今日观看进度", color = SubColor, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            Text(
                if (dailyLocked) "今天看完啦" else "还能看 $remainMin 分钟",
                color = if (dailyLocked) SubColor else BrandBlueDeep,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold
            )
        }
        Spacer(Modifier.height(6.dp))
        KidProgress(pct, Modifier.fillMaxWidth())
    }
}

/** 固定尺寸卡片：封面 152dp + 信息 88dp（窄屏 132dp + 76dp），列表内部滚动 */
@Composable
private fun CollectionCard(
    vm: BabyViewModel,
    c: CollectionItem,
    episodes: List<EpisodeItem>,
    dimmed: Boolean,
    compact: Boolean,
    onClick: () -> Unit,
) {
    val totalSec = episodes.sumOf { it.duration }
    val coverH = if (compact) 132.dp else 152.dp
    val bodyH = if (compact) 48.dp else 52.dp
    val disabledRed = Color(0xFFD93934)
    Column(
        Modifier
            .fillMaxWidth()
            .height(coverH + bodyH)
            .kidCard(24.dp)
            .clickable { onClick() }
    ) {
        Box(Modifier.fillMaxWidth().height(coverH)) {
            CoverImage(
                vm = vm,
                cover = c.cover,
                emoji = c.emoji,
                from = c.from,
                to = c.to,
                orientation = c.orientation,
                modifier = Modifier.fillMaxWidth(),
                emojiSp = 48,
                radius = 0.dp,
                fixedHeight = coverH,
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
            // 今日额度用完：保留卡片原配色，仅在封面中央叠加禁用图标
            if (dimmed) {
                Box(
                    Modifier
                        .align(Alignment.Center)
                        .size(56.dp)
                        .shadow(6.dp, CircleShape)
                        .clip(CircleShape)
                        .background(Color.White),
                    contentAlignment = Alignment.Center
                ) {
                    Box(
                        Modifier
                            .size(44.dp)
                            .clip(CircleShape)
                            .border(4.dp, disabledRed, CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Box(
                            Modifier
                                .size(31.dp, 4.dp)
                                .rotate(-45f)
                                .background(disabledRed, RoundedCornerShape(2.dp))
                        )
                    }
                }
            }
        }
        Column(
            Modifier
                .fillMaxWidth()
                .height(bodyH)
                .padding(horizontal = if (compact) 12.dp else 14.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.Start
        ) {
            Text(
                c.title,
                fontSize = 16.sp,
                fontWeight = FontWeight.SemiBold,
                color = InkColor,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                textAlign = TextAlign.Start
            )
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
            if (c == null || !Core.visibleCollection(c, age, zone, paceOnly)) {
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    BackButton(onBack)
                    Spacer(Modifier.width(12.dp))
                    Text(
                        c?.title ?: "合集",
                        fontSize = 17.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = SubColor,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                }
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
                val visibleEps = eps.filter { Core.visibleEpisode(it, c, age, zone, paceOnly, vm.blockExternalLinks) }
                val resume = watch.resumeTarget(c.id, visibleEps)
                val resumeEp = eps.firstOrNull { it.id == resume?.episodeId }
                val lastPlayed = watch.lastPlayed(c.id, eps)
                val lastPct = if (lastPlayed != null && lastPlayed.durationSec > 0)
                    (lastPlayed.posSec.toFloat() / lastPlayed.durationSec).coerceIn(0f, 1f) else 0f
                val ranges = episodeRanges<EpisodeItem>(eps) { it.no }
                // 选集 Tab：全部 + 1~10 / 11~20……；手动选过则恢复，否则按上次播放的续播分集定位，无记录则「全部」
                val tabLabels = listOf("全部") + ranges.map { it.label }
                var activeRange by remember(c.id) {
                    val saved = vm.activeRangeOf(c.id)
                    val initial = saved ?: if (lastPlayed != null && resumeEp != null) {
                        val idx = episodeRangeIndex(ranges, resumeEp.no)
                        if (idx >= 0) idx + 1 else 0
                    } else 0
                    mutableStateOf(initial)
                }
                val safeRange = activeRange.coerceIn(0, ranges.size)
                val gridEps = if (safeRange == 0) eps else ranges[safeRange - 1].items
                val compactInfo = screenClass() == ScreenClass.Compact
                val desc = c.desc.ifBlank { "适合宝宝的动画合集" }
                var descExpanded by remember(c.id) { mutableStateOf(false) }
                var descCut by remember(c.id) { mutableStateOf(-1) }

                Column(Modifier.weight(1f).padding(horizontal = 16.dp)) {
                    // 顶栏：返回 + 右对齐合集标题
                    Row(
                        Modifier.fillMaxWidth().padding(vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        BackButton(onBack)
                        Spacer(Modifier.width(12.dp))
                        Text(
                            c.title,
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Bold,
                            color = InkColor,
                            textAlign = TextAlign.Right,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        val favorited = c.id in vm.favorites
                        Box(
                            Modifier.size(48.dp).clip(CircleShape).background(BrandBlueSoft)
                                .clickable { vm.toggleFavorite(c.id) },
                            contentAlignment = Alignment.Center
                        ) {
                            Text(if (favorited) "★" else "☆", fontSize = 22.sp, color = BrandBlueDeep)
                        }
                    }

                    // 合集信息卡：仅上半部分（封面区）点击即续播 / 看第一集，下半部分信息区不触发播放
                    val infoCoverH = if (compactInfo) 132.dp else 200.dp
                    Column(
                        Modifier.fillMaxWidth().kidCard(22.dp).clip(RoundedCornerShape(22.dp))
                    ) {
                        Box(
                            Modifier.fillMaxWidth().height(infoCoverH)
                                .clickable {
                                    if (vm.dailyLocked || vm.remainDailySec <= 0) onEnd("daily")
                                    else if (resume != null && resumeEp != null) onPlay(resume.episodeId)
                                }
                        ) {
                            CoverImage(
                                vm = vm,
                                cover = c.cover,
                                emoji = c.emoji,
                                from = c.from,
                                to = c.to,
                                orientation = c.orientation,
                                modifier = Modifier.fillMaxWidth(),
                                emojiSp = 48,
                                radius = 0.dp,
                                contentScale = if (c.orientation == "portrait") ContentScale.Fit else ContentScale.Crop,
                                fixedHeight = infoCoverH,
                            )
                            if (lastPlayed != null) {
                                val pill = "上次播放 第 ${lastPlayed.no} 集" +
                                    (if (lastPlayed.posSec > 0) " · ${fmtDuration(lastPlayed.posSec)}" else "")
                                Box(
                                    Modifier.align(Alignment.BottomStart)
                                        .padding(start = 12.dp, bottom = 16.dp)
                                        .background(Color(0xA6263238), RoundedCornerShape(12.dp))
                                        .padding(horizontal = 10.dp, vertical = 4.dp)
                                ) {
                                    Text(
                                        pill, color = Color.White, fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold, maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                            if (resume != null && resumeEp != null) {
                                Box(
                                    Modifier.align(Alignment.BottomEnd)
                                        .padding(end = 12.dp, bottom = 16.dp)
                                        .size(56.dp).clip(CircleShape)
                                        .background(BrandBlue)
                                        .border(3.dp, Color.White, CircleShape),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        "▶", color = Color.White, fontSize = 22.sp,
                                        fontWeight = FontWeight.Bold, textAlign = TextAlign.Center,
                                        modifier = Modifier.padding(start = 2.dp)
                                    )
                                }
                            }
                            if (lastPlayed != null && lastPct > 0f) {
                                Box(
                                    Modifier.align(Alignment.BottomCenter)
                                        .fillMaxWidth().height(3.dp)
                                        .background(Color.White.copy(alpha = 0.45f))
                                ) {
                                    Box(
                                        Modifier.fillMaxWidth(lastPct).fillMaxHeight()
                                            .background(BrandBlue)
                                    )
                                }
                            }
                        }
                        Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 14.dp)) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Tag("📺 共 ${eps.size} 集", SubColor)
                                if (totalSec > 0) Tag("⏱ ${fmtDuration(totalSec)}", SubColor)
                            }
                            Spacer(Modifier.height(10.dp))
                            val truncated = descCut >= 0 && descCut < desc.length
                            val shownDesc = if (descExpanded || descCut < 0) desc else desc.take(descCut).trimEnd()
                            val descSize = if (compactInfo) 15.sp else 16.sp
                            val annotated = buildAnnotatedString {
                                append(shownDesc)
                                if (!descExpanded && truncated) {
                                    withStyle(SpanStyle(color = SubColor)) { append("…") }
                                    pushStringAnnotation("toggle", "toggle")
                                    withStyle(SpanStyle(color = BrandBlueDeep, fontWeight = FontWeight.SemiBold)) {
                                        append("展开")
                                    }
                                    pop()
                                } else if (descExpanded && truncated) {
                                    append(" ")
                                    pushStringAnnotation("toggle", "toggle")
                                    withStyle(SpanStyle(color = BrandBlueDeep, fontWeight = FontWeight.SemiBold)) {
                                        append("收起")
                                    }
                                    pop()
                                }
                            }
                            ClickableText(
                                text = annotated,
                                style = TextStyle(
                                    fontSize = descSize,
                                    color = Color(0xFF52606D),
                                    lineHeight = descSize * 1.5f
                                ),
                                maxLines = if (descExpanded) Int.MAX_VALUE else 2,
                                overflow = TextOverflow.Ellipsis,
                                onTextLayout = { res ->
                                    if (!descExpanded && descCut < 0) {
                                        // maxLines=2 时 lineCount 最多为 2，必须用 hasVisualOverflow 判断是否被裁剪
                                        descCut = if (res.hasVisualOverflow) {
                                            (res.getLineEnd(1, visibleEnd = true) - 5).coerceAtLeast(0)
                                        } else {
                                            desc.length
                                        }
                                    }
                                },
                                onClick = { offset ->
                                    annotated.getStringAnnotations("toggle", offset, offset)
                                        .firstOrNull()?.let { descExpanded = !descExpanded }
                                }
                            )
                        }
                    }

                    Spacer(Modifier.height(14.dp))
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
                        Text("选集", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = InkColor)
                        Spacer(Modifier.weight(1f))
                        Text(
                            if (safeRange > 0) "第 ${ranges[safeRange - 1].label} 集 · 共 ${eps.size} 集" else "共 ${eps.size} 集",
                            fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = SubColor
                        )
                    }
                    Spacer(Modifier.height(10.dp))
                    if (eps.isEmpty()) {
                        EmptyStateCard(
                            icon = "📼",
                            title = "还没有分集",
                            desc = "请前往管理后台添加分集并绑定本地视频",
                        )
                    } else {
                        Row(
                            Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(bottom = 12.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            tabLabels.forEachIndexed { idx, label ->
                                val selected = idx == safeRange
                                Box(
                                    Modifier
                                        .defaultMinSize(minWidth = 84.dp, minHeight = 48.dp)
                                        .clip(RoundedCornerShape(16.dp))
                                        .background(if (selected) BrandBlue else CardColor)
                                        .border(2.dp, if (selected) BrandBlue else Color(0xFFD3E8FF), RoundedCornerShape(16.dp))
                                        .clickable {
                                            activeRange = idx
                                            vm.selectRange(c.id, idx)
                                        }
                                        .padding(horizontal = 18.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        label,
                                        fontSize = 16.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = if (selected) Color.White else BrandBlueDeep
                                    )
                                }
                            }
                        }
                        LazyVerticalGrid(
                            columns = GridCells.Adaptive(minSize = 78.dp),
                            modifier = Modifier.weight(1f).padding(bottom = 12.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            items(gridEps, key = { it.id }) { ep ->
                                val playable = Core.visibleEpisode(ep, c, age, zone, paceOnly, vm.blockExternalLinks)
                                EpisodeCell(vm, ep, playable, resumeEp?.id == ep.id) {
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
private fun EpisodeCell(
    vm: BabyViewModel,
    ep: EpisodeItem,
    playable: Boolean,
    current: Boolean,
    onClick: () -> Unit,
) {
    val saved = vm.watchProgress.get(ep.id)
    val done = vm.watchProgress.isCompleted(saved)
    val inProgress = saved != null && !done && saved.posSec >= WatchProgress.RESUME_MIN_SEC
    Box(
        Modifier
            .aspectRatio(1f)
            .alpha(if (playable || current) 1f else 0.7f)
            .clip(RoundedCornerShape(20.dp))
            .background(
                when {
                    current -> BrandBlue
                    inProgress -> Color(0xFFE6F2FF)
                    playable -> BrandBlueSoft
                    else -> Color(0xFFFFFDF9)
                }
            )
            .border(
                2.dp,
                when {
                    current -> BrandBlueDeep
                    inProgress -> BrandBlue
                    playable -> Color(0xFFD3E8FF)
                    else -> LineColor
                },
                RoundedCornerShape(20.dp)
            )
            .clickable(enabled = playable) { onClick() },
        contentAlignment = Alignment.Center
    ) {
        Text(
            "%02d".format(ep.no),
            color = if (current) Color.White else if (playable || inProgress) BrandBlueDeep else MutedColor,
            fontSize = 26.sp,
            fontWeight = FontWeight.ExtraBold
        )
        if (inProgress) {
            Box(
                Modifier.size(6.dp).clip(CircleShape)
                    .background(if (current) Color.White else BrandBlue)
                    .align(Alignment.BottomCenter)
                    .offset(y = (-6).dp)
            )
        }
        if (done) {
            Text("✓", color = Color(0xFF247A55), fontSize = 10.sp,
                modifier = Modifier.align(Alignment.TopEnd).padding(4.dp))
        }
        if (!playable) {
            Text("🔒", fontSize = 10.sp, modifier = Modifier.align(Alignment.TopEnd).padding(4.dp))
        }
    }
}

// ---------- 家长中心 ----------

private val DAILY_OPTIONS = listOf(5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60)
private val ONCE_OPTIONS = listOf(1, 2, 3, 5, 10, 15, 20, 25, 30)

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
    var showRecover by remember { mutableStateOf(false) }
    var showAdminEntry by remember { mutableStateOf(false) }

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
            ) settingsScroll@ {
                if (errMsg != null) {
                    Banner("⚠️ ${errMsg ?: ""}", Color(0xFFFFF0F0), Color(0xFFB83C3C))
                    Spacer(Modifier.height(8.dp))
                }
                if (okMsg != null) {
                    Banner("✓ ${okMsg ?: ""}", Color(0xFFE8F7EE), Color(0xFF2E7D55))
                    Spacer(Modifier.height(8.dp))
                }

                // 家长中心访问密码门禁：未解锁时仅展示密码设置/输入，不渲染任何设置项
                if (!vm.hasParentToken) {
                    SectionCard {
                        if (vm.parentPinConfigured) {
                            SectionTitle("🔒", "请输入访问密码")
                            Spacer(Modifier.height(10.dp))
                            Text(
                                "家长设置仅限大人进入，输入访问密码后才能查看与操作",
                                fontSize = 14.sp, color = SubColor, lineHeight = 20.sp
                            )
                            Spacer(Modifier.height(12.dp))
                            KidField(pinInput, { pinInput = it }, "请输入访问密码", keyboardType = KeyboardType.Password)
                            Spacer(Modifier.height(12.dp))
                            PillButton("解锁", modifier = Modifier.fillMaxWidth(), enabled = !busy && pinInput.length >= 6) {
                                save({ vm.verifyParentPin(pinInput) }, "家长中心已解锁") { pinInput = "" }
                            }
                            Spacer(Modifier.height(10.dp))
                            Text(
                                if (showRecover) "取消重设" else "忘记密码？用后台授权密钥重设",
                                fontSize = 14.sp, fontWeight = FontWeight.SemiBold,
                                color = if (showRecover) MutedColor else BrandBlueDeep,
                                modifier = Modifier.fillMaxWidth().clickable { showRecover = !showRecover }
                                    .padding(vertical = 6.dp),
                                textAlign = TextAlign.Center
                            )
                            if (showRecover) {
                                Spacer(Modifier.height(6.dp))
                                Box(
                                    Modifier.fillMaxWidth().height(1.dp).background(LineColor)
                                )
                                Spacer(Modifier.height(10.dp))
                                Text("后台授权密钥", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = SubColor)
                                KidField(keyInput, { keyInput = it }, "粘贴 data/admin-key.txt 中的密钥")
                                Spacer(Modifier.height(8.dp))
                                KidField(newPinInput, { newPinInput = it }, "新访问密码（6~32 位）", keyboardType = KeyboardType.Password)
                                Spacer(Modifier.height(8.dp))
                                KidField(confirmPinInput, { confirmPinInput = it }, "确认新访问密码", keyboardType = KeyboardType.Password)
                                Spacer(Modifier.height(10.dp))
                                PillButton(
                                    "重设访问密码并进入",
                                    modifier = Modifier.fillMaxWidth(),
                                    enabled = !busy && keyInput.isNotBlank() && newPinInput.length >= 6 && newPinInput == confirmPinInput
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
                            SectionTitle("🔑", "设置家长中心访问密码")
                            Spacer(Modifier.height(10.dp))
                            Text(
                                "设置 6~32 位访问密码，之后进入家长中心都需要输入；可随时在家长中心内修改",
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
                        Spacer(Modifier.height(10.dp))
                        Text(
                            "返回儿童端",
                            fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = MutedColor,
                            modifier = Modifier.fillMaxWidth().clickable { onBack() }
                                .padding(vertical = 6.dp),
                            textAlign = TextAlign.Center
                        )
                    }
                    return@settingsScroll
                }

                // 后台管理：与 Web 端一致，只显示「需后台授权密钥」；原生端按需展开授权与服务端地址
                SectionCard {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            Modifier.size(48.dp).clip(CircleShape).background(BrandBlueSoft),
                            contentAlignment = Alignment.Center
                        ) { Text("🔒", fontSize = 20.sp) }
                        Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) {
                            Text("后台管理", fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = InkColor)
                            Spacer(Modifier.height(3.dp))
                            Text(
                                if (vm.hasAdminToken) "已授权，可修改生日与观看时长" else "需后台授权密钥",
                                fontSize = 14.sp, color = SubColor, maxLines = 1, overflow = TextOverflow.Ellipsis
                            )
                        }
                        Spacer(Modifier.width(8.dp))
                        SmallButton(if (showAdminEntry) "收起" else "进入后台") {
                            showAdminEntry = !showAdminEntry
                        }
                    }
                    if (showAdminEntry) {
                        Spacer(Modifier.height(10.dp))
                        Box(Modifier.fillMaxWidth().height(1.dp).background(LineColor))
                        Spacer(Modifier.height(12.dp))
                        if (vm.hasAdminToken) {
                            Text("已授权，可修改生日与观看时长", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFF2E7D55))
                            Spacer(Modifier.height(10.dp))
                        } else {
                            KidField(keyInput, { keyInput = it }, "粘贴 data/admin-key.txt 中的密钥", keyboardType = KeyboardType.Password)
                            Spacer(Modifier.height(10.dp))
                            PillButton("验证授权密钥", modifier = Modifier.fillMaxWidth(), enabled = !busy && keyInput.isNotBlank()) {
                                save({ vm.login(keyInput) }, "后台授权成功") { keyInput = "" }
                            }
                            Spacer(Modifier.height(10.dp))
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("🌐", fontSize = 16.sp)
                            Spacer(Modifier.width(8.dp))
                            Text(
                                "服务端 ${vm.serverBase}",
                                fontSize = 13.sp, color = SubColor, maxLines = 1, overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                            SmallButton(if (editingBase) "取消" else "更改") {
                                editingBase = !editingBase
                                baseInput = vm.serverBase
                            }
                        }
                        if (editingBase) {
                            Spacer(Modifier.height(10.dp))
                            KidField(baseInput, { baseInput = it }, "http://47.96.161.5", keyboardType = KeyboardType.Uri)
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
                }
                Spacer(Modifier.height(12.dp))

                // 宝宝生日
                SectionCard {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            Modifier.size(48.dp).clip(CircleShape).background(Color(0xFFFFF4D6)),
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
                    Text("今天已看 ${vm.dailyUsedSec / 60} 分钟", fontSize = 14.sp, color = SubColor)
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
                    Text("${s.zone}档默认 ${rule.onceSec / 60} 分钟", fontSize = 14.sp, color = SubColor)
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
                            Modifier.size(48.dp).clip(CircleShape).background(Color(0xFFE8F7EE)),
                            contentAlignment = Alignment.Center
                        ) { Text("🐢", fontSize = 20.sp) }
                        Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) {
                            Text("只看慢节奏", fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = InkColor)
                            Spacer(Modifier.height(3.dp))
                            Text(
                                "${if (s.paceOnly) "已开启" else "已关闭"}",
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
                SectionCard {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            Modifier.size(48.dp).clip(CircleShape).background(Color(0xFFFFF4E5)),
                            contentAlignment = Alignment.Center
                        ) { Text("🔗", fontSize = 22.sp) }
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text("限制外部链接", fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = InkColor)
                            Spacer(Modifier.height(3.dp))
                            Text(
                                if (s.blockExternalLinks) "已开启：仅播放已解析的原生视频" else "已关闭",
                                fontSize = 14.sp, color = SubColor
                            )
                        }
                        Spacer(Modifier.width(8.dp))
                        SettingsSwitch(checked = s.blockExternalLinks, enabled = !busy) {
                            save(
                                { vm.saveSettings(blockExternalLinks = !s.blockExternalLinks) },
                                if (!s.blockExternalLinks) "已开启限制外部链接" else "已关闭限制外部链接"
                            )
                        }
                    }
                }
                Spacer(Modifier.height(12.dp))

                Spacer(Modifier.height(14.dp))
                Text(
                    "时长调小后不会补回，也不会退回已看时长；每天 0 点自动重新开始。",
                    fontSize = 14.sp,
                    color = MutedColor,
                    textAlign = TextAlign.Center,
                    lineHeight = 20.sp,
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp)
                )
                Spacer(Modifier.height(14.dp))

                // 访问密码：与 Web ParentPinGate 底部卡片一致，置于末尾
                SectionCard {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            Modifier.size(48.dp).clip(CircleShape).background(BrandBlueSoft),
                            contentAlignment = Alignment.Center
                        ) { Text("🔑", fontSize = 20.sp) }
                        Spacer(Modifier.width(10.dp))
                        Text(
                            "访问密码",
                            fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = InkColor,
                            modifier = Modifier.weight(1f)
                        )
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
                    }
                    if (editingPin) {
                        Spacer(Modifier.height(12.dp))
                        Box(Modifier.fillMaxWidth().height(1.dp).background(LineColor))
                        Spacer(Modifier.height(12.dp))
                        KidField(pinInput, { pinInput = it }, "当前访问密码", keyboardType = KeyboardType.Password)
                        Spacer(Modifier.height(10.dp))
                        KidField(newPinInput, { newPinInput = it }, "新访问密码（6~32 位）", keyboardType = KeyboardType.Password)
                        Spacer(Modifier.height(10.dp))
                        KidField(confirmPinInput, { confirmPinInput = it }, "确认新密码", keyboardType = KeyboardType.Password)
                        Spacer(Modifier.height(10.dp))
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

                // 关于：整卡点击即可主动检查更新
                SectionCard(Modifier.clickable { vm.checkForUpdate(manual = true) }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            Modifier.size(48.dp).clip(CircleShape).background(BrandBlueSoft),
                            contentAlignment = Alignment.Center
                        ) { Text("ℹ️", fontSize = 20.sp) }
                        Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) {
                            Text("关于", fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = InkColor)
                            Spacer(Modifier.height(3.dp))
                            Text(
                                vm.updateMessage.ifBlank { "当前版本 v${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})" },
                                fontSize = 14.sp, color = SubColor, maxLines = 2, overflow = TextOverflow.Ellipsis
                            )
                        }
                        Spacer(Modifier.width(8.dp))
                        SmallButton("检查更新") { vm.checkForUpdate(manual = true) }
                    }
                }
                Spacer(Modifier.height(28.dp))
            }
        }
    }
}

@Composable
private fun SectionCard(
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit
) {
    Column(
        modifier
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
            Modifier.size(48.dp).clip(CircleShape).background(BrandBlueSoft),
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
            .background(BrandBlueSoft)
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
            .border(1.dp, if (selected) BrandBlue else LineColor, RoundedCornerShape(16.dp))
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
                .background(if (checked) BrandBlue else Color(0xFFE8E4DC))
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
            Color(0xFFEFEDFF)
        )
        "done" -> EndContent(
            "🎉", "看完啦！", "真棒！这个动画片看完啦", "回首页",
            Color(0xFFE8F7EE)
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
                Modifier.clip(RoundedCornerShape(14.dp)).background(Color(0xFFFFFDF9))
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
