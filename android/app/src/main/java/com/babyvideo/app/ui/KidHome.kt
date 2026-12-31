package com.babyvideo.app.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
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
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.R
import com.babyvideo.app.data.CollectionItem
import com.babyvideo.app.data.Core
import com.babyvideo.app.data.EpisodeItem
import com.babyvideo.app.data.WatchProgressEntry
import kotlin.math.ceil

/**
 * 宝宝首页（V3 原型主题）：
 * 天空背景 + 品牌/家长入口 + 问候 + 时长横幅 → 三页分页：
 * ① 分类磁贴（2×4：我的收藏 + 7 大内容分类） ② 接着看 ③ 我的收藏；底部圆点 + 左右滑动切换。
 * 加载/空/无可看内容走状态卡；数据仍走 Core.visibleCollection / evaluate / watchProgress。
 */
@Composable
fun HomeScreen(
    vm: BabyViewModel,
    onOpenParent: () -> Unit,
    onOpenCategory: (String) -> Unit,
    onOpenFavorites: () -> Unit,
    onOpenCollection: (String) -> Unit,
    onOpenPlayer: (String) -> Unit,
    onEnd: (String) -> Unit,
) {
    val age = vm.age
    val zone = vm.zone
    val paceOnly = vm.paceOnly
    val dailyLocked = vm.dailyLocked
    val remainMin = ceil(vm.remainDailySec / 60.0).toInt().coerceAtLeast(0)
    val lockedNow = dailyLocked || remainMin <= 0

    val visibleCollections = vm.collections.filter { Core.visibleCollection(it, age, zone, paceOnly) }
    val recent = remember(vm.watchProgress.revision(), visibleCollections, vm.episodes) {
        vm.watchProgress.recent(vm.episodes, visibleCollections)
    }
    val continueList: List<Triple<EpisodeItem, CollectionItem, WatchProgressEntry>> = recent.mapNotNull { (ep, entry) ->
        val c = visibleCollections.firstOrNull { it.id == ep.collectionId } ?: return@mapNotNull null
        if (vm.watchProgress.isCompleted(entry)) return@mapNotNull null
        if (entry.posSec < WatchProgressMinSec) return@mapNotNull null
        if (Core.evaluate(ep, c, age, zone, paceOnly, vm.dailyUsedSec, vm.dailyLimitSec, 0, vm.onceLimitSec, dailyLocked) == "NotVisible") {
            return@mapNotNull null
        }
        Triple(ep, c, entry)
    }.take(8)
    val favCollections: List<CollectionItem> = vm.favorites.mapNotNull { id ->
        visibleCollections.firstOrNull { it.id == id }
    }.take(8)

    val showLoading = vm.loading && vm.collections.isEmpty()
    val showEmpty = !showLoading && vm.collections.isEmpty()
    val showNoMatch = !showLoading && !showEmpty && visibleCollections.isEmpty()
    val isNormal = !showLoading && !showEmpty && !showNoMatch

    var page by remember { mutableStateOf(1) }
    var popOpen by remember { mutableStateOf(false) }
    val goPage: (Int) -> Unit = { p -> page = p.coerceIn(1, 3) }
    // 每日时间用完时回到第一页
    androidx.compose.runtime.LaunchedEffect(lockedNow) {
        if (lockedNow) page = 1
    }

    val bannerText = when {
        showLoading -> "正在准备今天的故事…"
        lockedNow -> "今天的动画时间用完啦，明天再来吧"
        else -> "今天还有 $remainMin 分钟动画时间"
    }

    KdSkyBackground {
        Column(
            Modifier
                .widthIn(max = 620.dp)
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
        ) {
            Column(
                Modifier
                    .fillMaxWidth()
                    .weight(1f)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp)
            ) {
                Spacer(Modifier.height(8.dp))
                // 品牌 + 家长入口
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    KdBrand(onClick = { goPage(1) })
                    Spacer(Modifier.weight(1f))
                    KdParentButton(onClick = onOpenParent)
                }
                Spacer(Modifier.height(6.dp))
                // 问候
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("嗨，宝贝！", fontSize = 26.sp, fontWeight = FontWeight.ExtraBold, color = KdInkStrong)
                        Spacer(Modifier.height(2.dp))
                        Text("今天也有新发现", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = KdInkSoft)
                    }
                    Image(
                        painter = painterResource(id = R.drawable.kid_bunny),
                        contentDescription = null,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.size(64.dp).clip(RoundedCornerShape(20.dp)),
                    )
                }
                Spacer(Modifier.height(10.dp))
                // 时长横幅
                KdClayBox(
                    modifier = Modifier.fillMaxWidth().height(48.dp),
                    shape = RoundedCornerShape(999.dp),
                    edge = KdEdgeSoft,
                    edgeSize = 4.dp,
                    gradient = if (lockedNow) listOf(Color(0xFFEEF1FF), Color(0xFFE1E7FF))
                    else listOf(Color(0xFFFFFEF9), Color(0xFFFFF2DD)),
                    alignment = Alignment.CenterStart,
                    onClick = if (isNormal) ({ popOpen = true }) else null,
                ) {
                    Row(
                        Modifier.fillMaxWidth().padding(horizontal = 14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Image(
                            painter = painterResource(id = if (lockedNow) R.drawable.kid_moon else R.drawable.kid_star),
                            contentDescription = null,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.size(26.dp).clip(RoundedCornerShape(8.dp)),
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            bannerText,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = if (lockedNow) Color(0xFF3C4C9E) else KdInk,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f),
                        )
                        if (isNormal) {
                            KdGlyphIcon(KdGlyph.ArrowRight, color = KdInkMuted, size = 14.dp)
                        }
                    }
                }

                if (showLoading) {
                    Spacer(Modifier.height(16.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        repeat(4) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                KdSkelTile(Modifier.weight(1f))
                                KdSkelTile(Modifier.weight(1f))
                            }
                        }
                    }
                } else if (showEmpty || showNoMatch) {
                    Spacer(Modifier.height(8.dp))
                    KdStateCard(
                        art = if (showEmpty) R.drawable.kid_book else R.drawable.kid_moon,
                        title = if (showEmpty) "还没有可看的动画" else "今天没有适合的动画",
                        desc = if (showEmpty) "请前往管理后台新建合集、添加分集并上传视频，添加完成后这里会自动显示。"
                        else "宝宝的年龄分区里暂时没有可播放的故事，晚点再来看看吧。",
                        actions = listOf("↻ 刷新内容" to { vm.refresh() }),
                    )
                } else {
                    Spacer(Modifier.height(12.dp))
                    // 分页内容（可左右滑动切换）
                    var dragX by remember { mutableStateOf(0f) }
                    Box(
                        Modifier
                            .fillMaxWidth()
                            .pointerInput(page) {
                                detectHorizontalDragGestures(
                                    onDragStart = { dragX = 0f },
                                    onDragEnd = {
                                        if (dragX < -60f) goPage(page + 1) else if (dragX > 60f) goPage(page - 1)
                                        dragX = 0f
                                    },
                                    onHorizontalDrag = { _, amount -> dragX += amount },
                                )
                            }
                    ) {
                        when (page) {
                            1 -> Column {
                                KdSecHead("想看哪一种？", trailing = "挑一个喜欢的吧")
                                Spacer(Modifier.height(10.dp))
                                KID_CAT_ORDER.chunked(2).forEach { rowIds ->
                                    Row(
                                        Modifier.fillMaxWidth().padding(bottom = 12.dp),
                                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                                    ) {
                                        rowIds.forEach { id ->
                                            val cat = kidCat(id)
                                            KdTile(
                                                cat = cat,
                                                label = cat.name,
                                                modifier = Modifier.weight(1f),
                                                onClick = {
                                                    if (id == "favorites") onOpenFavorites() else onOpenCategory(id)
                                                },
                                            )
                                        }
                                    }
                                }
                            }
                            2 -> Column {
                                KdSecHead("接着看", trailing = if (continueList.isEmpty()) "还没有记录" else "上次看到这里")
                                Spacer(Modifier.height(10.dp))
                                if (continueList.isEmpty()) {
                                    KdStateCard(
                                        art = R.drawable.kid_book,
                                        title = "还没有接着看的故事",
                                        desc = "挑一个喜欢的故事，看一会儿就会出现在这里啦。",
                                        actions = listOf("去挑一个故事" to { goPage(1) }),
                                    )
                                } else {
                                    val cells: List<Any> = continueList.toList() + (if (continueList.size < 8) listOf("add") else emptyList())
                                    cells.chunked(2).forEach { rowCells ->
                                        Row(
                                            Modifier.fillMaxWidth().padding(bottom = 12.dp),
                                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                                        ) {
                                            rowCells.forEach { cell ->
                                                if (cell is String) {
                                                    KdAddTile(
                                                        label = "去挑一个故事",
                                                        sub = "回到分类",
                                                        modifier = Modifier.weight(1f),
                                                        onClick = { goPage(1) },
                                                    )
                                                } else {
                                                    @Suppress("UNCHECKED_CAST")
                                                    val t = cell as Triple<EpisodeItem, CollectionItem, WatchProgressEntry>
                                                    val ep = t.first
                                                    val col = t.second
                                                    val entry = t.third
                                                    val meta = kidCatOfCollection(col.cat)
                                                    val pct = if (entry.durationSec > 0) {
                                                        ((entry.posSec * 100f) / entry.durationSec).toInt().coerceIn(0, 100)
                                                    } else 0
                                                    KdTile(
                                                        cat = meta,
                                                        label = col.title,
                                                        modifier = Modifier.weight(1f),
                                                        badge = "第 ${ep.no} 集 · $pct%",
                                                        progress = pct,
                                                        onClick = {
                                                            if (lockedNow) onEnd("daily") else onOpenPlayer(ep.id)
                                                        },
                                                    )
                                                }
                                            }
                                            if (rowCells.size == 1) Spacer(Modifier.weight(1f))
                                        }
                                    }
                                }
                            }
                            else -> Column {
                                KdSecHead("我的收藏", trailing = if (favCollections.isEmpty()) "还没有收藏" else "喜欢的故事都在这里")
                                Spacer(Modifier.height(10.dp))
                                if (favCollections.isEmpty()) {
                                    KdStateCard(
                                        art = R.drawable.kid_star,
                                        title = "还没有喜欢的故事",
                                        desc = "点开喜欢的动画，按一下星星就能收藏啦。",
                                        actions = listOf("去挑一个故事" to { goPage(1) }),
                                    )
                                } else {
                                    val cells: List<Any> = favCollections.toList() + listOf("add")
                                    cells.chunked(2).forEach { rowCells ->
                                        Row(
                                            Modifier.fillMaxWidth().padding(bottom = 12.dp),
                                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                                        ) {
                                            rowCells.forEach { cell ->
                                                if (cell is String) {
                                                    KdAddTile(
                                                        label = "发现更多故事",
                                                        sub = "看看别的分类",
                                                        modifier = Modifier.weight(1f),
                                                        onClick = { goPage(1) },
                                                    )
                                                } else {
                                                    val col = cell as CollectionItem
                                                    val meta = kidCatOfCollection(col.cat)
                                                    KdTile(
                                                        cat = meta,
                                                        label = col.title,
                                                        modifier = Modifier.weight(1f),
                                                        badge = "★ 已收藏",
                                                        onClick = { onOpenCollection(col.id) },
                                                    )
                                                }
                                            }
                                            if (rowCells.size == 1) Spacer(Modifier.weight(1f))
                                        }
                                    }
                                }
                            }
                        }
                    }
                    KdDots(page = page, total = 3, onSelect = goPage)
                }
                Spacer(Modifier.height(16.dp))
            }
        }
    }

    if (popOpen) {
        HomeTimePopover(
            vm = vm,
            remainMin = remainMin,
            onClose = { popOpen = false },
        )
    }
}

@Composable
private fun KdSkelTile(modifier: Modifier = Modifier) {
    Box(
        modifier
            .height(140.dp)
            .clip(RoundedCornerShape(26.dp))
            .background(Color(0xFFF4EEE3))
            .border(1.dp, Color(0xFFEDE6D9), RoundedCornerShape(26.dp))
    )
}

/** 今日动画时间气泡 */
@Composable
private fun HomeTimePopover(
    vm: BabyViewModel,
    remainMin: Int,
    onClose: () -> Unit,
) {
    val usedMin = vm.dailyUsedSec / 60
    val limitMin = (vm.dailyLimitSec / 60).coerceAtLeast(1)
    val pct = (vm.dailyUsedSec.toFloat() / vm.dailyLimitSec.coerceAtLeast(1)).coerceIn(0f, 1f)
    Dialog(onDismissRequest = onClose) {
        KdClayBox(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(28.dp),
            edge = KdEdgeWarm,
            edgeSize = 5.dp,
            gradient = listOf(KdPaperTop, KdPaperBottom),
            alignment = Alignment.TopStart,
        ) {
            Column(Modifier.fillMaxWidth().padding(18.dp)) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text("今日动画时间", fontSize = 17.sp, fontWeight = FontWeight.ExtraBold, color = KdInkStrong, modifier = Modifier.weight(1f))
                    KdRoundButton(onClick = onClose, size = 36.dp) {
                        KdGlyphIcon(KdGlyph.Check, color = KdInkSoft, size = 14.dp)
                    }
                }
                Spacer(Modifier.height(8.dp))
                Row(verticalAlignment = Alignment.Bottom) {
                    Text(
                        if (remainMin > 0) "还剩 $remainMin 分钟" else "今天看完啦",
                        fontSize = 22.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = KdInkStrong,
                        modifier = Modifier.weight(1f),
                    )
                    Text("每天最多 $limitMin 分钟", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = KdInkMuted)
                }
                Spacer(Modifier.height(10.dp))
                Box(
                    Modifier
                        .fillMaxWidth()
                        .height(10.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(Color(0xFFEFE3D3))
                ) {
                    Box(
                        Modifier
                            .fillMaxWidth(pct.coerceAtLeast(0.03f))
                            .height(10.dp)
                            .clip(RoundedCornerShape(999.dp))
                            .background(Brush.horizontalGradient(listOf(KdCoralLight, KdCoral)))
                    )
                }
                Spacer(Modifier.height(6.dp))
                Text("已看 $usedMin 分钟", fontSize = 11.5.sp, fontWeight = FontWeight.Bold, color = KdInkSoft)
                Spacer(Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    KdPill("单次最多 ${Math.max(1, vm.onceLimitSec / 60)} 分钟")
                    KdPill("${vm.age.years} 岁 · ${vm.zone}分区", bg = Color(0xFFFFF0DC), color = Color(0xFF9A6A2E))
                }
                Spacer(Modifier.height(8.dp))
                Text(
                    "时间到了会提醒休息，保护小眼睛。",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = KdInkMuted,
                )
            }
        }
    }
}

private const val WatchProgressMinSec = 3 // 与 WatchProgress.RESUME_MIN_SEC 一致
