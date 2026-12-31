package com.babyvideo.app.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.R
import com.babyvideo.app.data.CollectionItem
import com.babyvideo.app.data.Core
import com.babyvideo.app.data.EpisodeItem
import com.babyvideo.app.data.WatchProgressEntry
import kotlin.math.ceil
import kotlin.math.roundToInt

private data class KpRect(val left: Int, val top: Int, val w: Int, val h: Int)

private val KP_TILES = listOf(
    KpRect(34, 300, 378, 312),
    KpRect(430, 300, 348, 312),
    KpRect(790, 300, 348, 312),
    KpRect(1150, 300, 346, 312),
    KpRect(34, 630, 378, 318),
    KpRect(430, 630, 348, 318),
    KpRect(790, 630, 348, 318),
    KpRect(1150, 630, 346, 318),
)
private val KP_DOT_X = listOf(730, 771, 812)
private const val KP_DOT_Y = 975
private const val KP_PANEL_TOP = 282
private val KP_HOME_HOT = listOf(
    "favorites" to "我的收藏",
    "habit" to "好习惯",
    "emotion" to "心情故事",
    "math" to "数字游戏",
    "language" to "听听故事",
    "science" to "奇妙发现",
    "art" to "唱唱画画",
    "soothe" to "睡前放松",
)

/**
 * 宝宝首页（严格对齐 Web app/page.tsx + kid-proto.css）：
 * - 宽屏/横屏：1536×1024 原型舞台，首页第 1 页为参考图 + 精确热区，第 2/3 页为「接着看 / 我的收藏」面板
 * - 窄屏竖屏：品牌栏 + 时长横幅 + 2×4 分类卡，底部固定分页圆点
 * 加载 / 失败 / 空内容 / 今日时间用完 / 时间气泡与 Web 文案、尺寸、配色完全一致。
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
    val visibleCollections = vm.collections.filter { Core.visibleCollection(it, age, zone, vm.paceOnly) }
    val rev = vm.watchProgress.revision()
    val recentPairs = remember(rev, visibleCollections) {
        vm.watchProgress.recent(vm.episodes, visibleCollections)
    }
    val continueList: List<Triple<EpisodeItem, CollectionItem, WatchProgressEntry>> =
        recentPairs.mapNotNull { (ep, entry) ->
            val c = visibleCollections.firstOrNull { it.id == ep.collectionId } ?: return@mapNotNull null
            if (vm.watchProgress.isCompleted(entry)) return@mapNotNull null
            if (entry.posSec < WatchProgressEntryMinSec) return@mapNotNull null
            if (Core.evaluate(ep, c, age, zone, vm.paceOnly, vm.dailyUsedSec, vm.dailyLimitSec, 0, vm.onceLimitSec, vm.dailyLocked) == "NotVisible") {
                return@mapNotNull null
            }
            Triple(ep, c, entry)
        }.take(8)
    val favCollections = vm.favorites.mapNotNull { id ->
        visibleCollections.firstOrNull { it.id == id }
    }.take(8)

    val remainMin = ceil(vm.remainDailySec / 60.0).toInt().coerceAtLeast(0)
    val showLoading = vm.loading && vm.collections.isEmpty()
    val showError = !showLoading && vm.error != null && vm.collections.isEmpty()
    val showEmptyBase = !showLoading && !showError && vm.collections.isEmpty()
    val showNoMatch = !showLoading && !showError && vm.collections.isNotEmpty() && visibleCollections.isEmpty()
    val lockedNow = vm.dailyLocked || remainMin <= 0
    val state: String = when {
        showLoading -> "loading"
        showError -> "error"
        showEmptyBase || showNoMatch -> "empty"
        lockedNow -> "daily"
        else -> "normal"
    }
    val isNormal = state == "normal"
    val daily = state == "daily"

    var page by remember { mutableStateOf(1) }
    var popOpen by remember { mutableStateOf(false) }
    var dragX by remember { mutableStateOf(0f) }
    val goPage: (Int) -> Unit = { p -> page = p.coerceIn(1, 3); popOpen = false }
    LaunchedEffect(lockedNow) { if (lockedNow) page = 1 }

    val altMode = (isNormal && page != 1) || state == "loading" || state == "error" || state == "empty"

    val totalSec = vm.dailyLimitSec.coerceAtLeast(1)
    val remainSec = vm.remainDailySec.coerceAtLeast(0)
    val usedSec = (totalSec - remainSec).coerceAtLeast(0)
    val usedPct = ((usedSec.toDouble() / totalSec) * 100).roundToInt().coerceIn(0, 100)
    val mins = ceil(remainSec / 60.0).toInt()
    val ageText = "${age.years} 岁${if (age.months > 0) " ${age.months} 个月" else ""}"
    val canPop = state == "normal" || daily
    val hiSub = when (state) {
        "loading" -> "正在准备今天的故事…"
        "error" -> "故事们暂时躲起来了，点下面再试试"
        "empty" -> "还没有可看的动画，请家长添加故事"
        "daily" -> "今天的动画时间用完啦，明天再来吧"
        else -> "今天也有快乐的动画时间！"
    }
    val bannerText = when (state) {
        "loading" -> "正在准备今天的故事…"
        "error" -> "内容加载失败"
        "empty" -> "还没有可看的动画"
        "daily" -> "今天的动画时间用完啦"
        else -> "今天还有 $mins 分钟动画时间"
    }
    val favCount = vm.favorites.count { id -> visibleCollections.any { it.id == id } }
    fun catCount(cat: String): Int =
        if (cat == "favorites") favCount
        else visibleCollections.count { it.cat.contains(cat) }

    // 第 2 页接着看 / 第 3 页收藏的条目
    val altTiles = remember(page, continueList, favCollections) {
        if (page == 2) {
            continueList.map { (ep, col, entry) ->
                val dur = if (entry.durationSec > 0) entry.durationSec else ep.duration
                val raw = if (dur > 0) ((entry.posSec.toDouble() / dur) * 100).roundToInt() else 0
                val pct = raw.coerceIn(1, 99)
                val bar = raw.coerceIn(2, 98)
                AltTile(col, "第 ${ep.no} 集 · $pct%", bar, ep.cover ?: col.cover)
            }
        } else {
            favCollections.map { col -> AltTile(col, "★ 已收藏", null, col.cover) }
        }
    }

    val onSwipeEnd: () -> Unit = {
        if (dragX < -48f) goPage(page + 1) else if (dragX > 48f) goPage(page - 1)
        dragX = 0f
    }

    KpRoot { compact ->
        val swipeMod = Modifier
            .fillMaxSize()
            .pointerInput(page) {
                detectHorizontalDragGestures(
                    onDragStart = { dragX = 0f },
                    onDragEnd = { onSwipeEnd() },
                    onHorizontalDrag = { _, amount -> dragX += amount },
                )
            }
        if (compact) {
            Box(swipeMod.background(Brush.verticalGradient(listOf(KpSkyTop, KpSkyMid, KpSkyLow)))) {
                Column(
                    Modifier.fillMaxSize().statusBarsPadding().padding(horizontal = 12.dp)
                ) {
                    Spacer(Modifier.height(12.dp))
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        KpBrand(compact = true, onClick = { goPage(1) })
                        Spacer(Modifier.weight(1f))
                        KpHlParentButton(onClick = onOpenParent)
                    }
                    if (!altMode) {
                        Column(
                            Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState())
                                .navigationBarsPadding().padding(bottom = 68.dp)
                        ) {
                            HlBanner(bannerText, canPop, lockedNow) { if (canPop) popOpen = !popOpen }
                            CompactCategoryGrid(
                                onOpenCategory = onOpenCategory,
                                onOpenFavorites = onOpenFavorites,
                                catCount = ::catCount,
                            )
                        }
                    } else {
                        HlBanner(bannerText, canPop, lockedNow) { if (canPop) popOpen = !popOpen }
                        Box(
                            Modifier
                                .fillMaxWidth().weight(1f).padding(top = 6.dp)
                                .clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
                                .background(Brush.verticalGradient(listOf(Color(0xFFFFFCF6), Color(0xFFFFF9F1))))
                                .verticalScroll(rememberScrollState())
                                .navigationBarsPadding().padding(bottom = 64.dp)
                        ) {
                            CompactAltPanel(
                                vm = vm,
                                state = state,
                                page = page,
                                tiles = altTiles,
                                onRefresh = { vm.refresh() },
                                onOpenParent = onOpenParent,
                                goPage = goPage,
                                onOpenCollection = onOpenCollection,
                                onOpenPlayer = onOpenPlayer,
                            )
                        }
                    }
                }
                if (isNormal) {
                    Row(
                        Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 14.dp),
                        horizontalArrangement = Arrangement.spacedBy(16.dp),
                    ) {
                        for (p in 1..3) {
                            Box(
                                Modifier.size(24.dp).clickable(
                                    interactionSource = remember { MutableInteractionSource() },
                                    indication = null,
                                ) { goPage(p) },
                                contentAlignment = Alignment.Center,
                            ) {
                                Box(
                                    Modifier.size(if (page == p) 16.dp else 10.dp).clip(CircleShape)
                                        .background(if (page == p) Color(0xFFFDBF3C) else Color(0xFFE8D5C0))
                                )
                            }
                        }
                    }
                }
                if (daily) CompactLockOverlay()
                if (popOpen && canPop) TimePopoverCompact(
                    remainMin = mins,
                    daily = daily,
                    totalSec = totalSec,
                    usedSec = usedSec,
                    usedPct = usedPct,
                    onceLimitSec = vm.onceLimitSec,
                    ageText = ageText,
                    zone = zone,
                    onClose = { popOpen = false },
                )
            }
        } else {
            Box(swipeMod) {
                // 首页参考图背景（所有状态均保留在最底层）
                Image(
                    painter = painterResource(R.drawable.kp_home_reference),
                    contentDescription = null,
                    contentScale = ContentScale.FillBounds,
                    modifier = Modifier.fillMaxSize(),
                )
                if (!altMode) {
                    // 参考图 3 颗分页圆点
                    Box(
                        Modifier.offset(686.dp, 950.dp).size(172.dp, 50.dp).background(Color(0xFFFEF5E9))
                    ) {
                        listOf(44, 85, 126).forEachIndexed { i, x ->
                            val on = page == i + 1
                            Box(
                                Modifier
                                    .offset((x - if (on) 13 else 10).dp, (25 - if (on) 13 else 10).dp)
                                    .size(if (on) 26.dp else 20.dp).clip(CircleShape)
                                    .background(if (on) Color(0xFFFDBF3C) else Color(0xFFF1DDCB))
                            )
                        }
                    }
                    if (isNormal) {
                        // 分类卡精确热区
                        KP_HOME_HOT.forEachIndexed { i, (cat, _) ->
                            val r = KP_TILES[i]
                            Box(
                                Modifier
                                    .offset(r.left.dp, r.top.dp)
                                    .size(r.w.dp, r.h.dp)
                                    .clip(RoundedCornerShape(40.dp))
                                    .clickable(
                                        interactionSource = remember { MutableInteractionSource() },
                                        indication = null,
                                    ) {
                                        if (cat == "favorites") onOpenFavorites() else onOpenCategory(cat)
                                    }
                            )
                        }
                    }
                }
                // 动态横幅（loading / daily）
                if (state == "loading" || daily) {
                    Row(
                        Modifier
                            .offset(116.dp, 148.dp).size(704.dp, 112.dp)
                            .clip(RoundedCornerShape(56.dp))
                            .background(Brush.verticalGradient(listOf(Color(0xFFFFF6C8), Color(0xFFFBE6A0))))
                            .padding(horizontal = 34.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(
                            Modifier.size(64.dp).clip(RoundedCornerShape(20.dp)).background(Color(0xFFFFF3D6)),
                            contentAlignment = Alignment.Center,
                        ) {
                            if (state == "loading") Text("☁️", fontSize = 34.sp)
                            else Image(
                                painter = painterResource(R.drawable.kid_star),
                                contentDescription = null,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxSize(),
                            )
                        }
                        Spacer(Modifier.width(16.dp))
                        Text(
                            if (state == "loading") "正在准备今天的故事…" else "今天的动画时间用完啦，明天再来吧",
                            color = if (state == "loading") Color(0xFF87704E) else Color(0xFF5E7A3A),
                            fontSize = 31.sp,
                            fontWeight = FontWeight(900),
                            letterSpacing = 0.3.sp,
                            lineHeight = 38.75.sp,
                        )
                    }
                }
                if (altMode) {
                    Box(
                        Modifier
                            .offset(0.dp, KP_PANEL_TOP.dp).size(1536.dp, 742.dp)
                            .clip(RoundedCornerShape(topStart = 46.dp, topEnd = 46.dp))
                            .background(Brush.verticalGradient(listOf(Color(0xFFFFFCF6), Color(0xFFFFF9F1))))
                    ) {
                        WideAltPanel(
                            vm = vm,
                            state = state,
                            page = page,
                            tiles = altTiles,
                            onRefresh = { vm.refresh() },
                            onOpenParent = onOpenParent,
                            goPage = goPage,
                            onOpenCollection = onOpenCollection,
                            onOpenPlayer = onOpenPlayer,
                        )
                    }
                }
                // 首页点击热区：品牌 / 家长 / 时长横幅
                Box(
                    Modifier.offset(26.dp, 18.dp).size(322.dp, 94.dp)
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null,
                        ) { goPage(1) }
                )
                Box(
                    Modifier.offset(1334.dp, 20.dp).size(176.dp, 94.dp)
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null,
                            onClick = onOpenParent,
                        )
                )
                if (isNormal) {
                    Box(
                        Modifier.offset(106.dp, 140.dp).size(722.dp, 132.dp)
                            .clickable(
                                interactionSource = remember { MutableInteractionSource() },
                                indication = null,
                            ) { popOpen = !popOpen }
                    )
                }
                // 分页圆点热区
                if (isNormal) {
                    KP_DOT_X.forEachIndexed { i, x ->
                        Box(
                            Modifier
                                .offset((x - 21).dp, (KP_DOT_Y - 26).dp).size(42.dp, 52.dp)
                                .clickable(
                                    interactionSource = remember { MutableInteractionSource() },
                                    indication = null,
                                ) { goPage(i + 1) }
                        )
                    }
                }
                if (daily) WideLockOverlay()
                if (popOpen && canPop) {
                    Box(Modifier.fillMaxSize().clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                    ) { popOpen = false })
                    TimePopoverWide(
                        remainMin = mins,
                        daily = daily,
                        totalSec = totalSec,
                        usedSec = usedSec,
                        usedPct = usedPct,
                        onceLimitSec = vm.onceLimitSec,
                        ageText = ageText,
                        zone = zone,
                        onClose = { popOpen = false },
                    )
                }
            }
        }
    }
}

private const val WatchProgressEntryMinSec = 3

private data class AltTile(
    val col: CollectionItem,
    val badge: String,
    val progress: Int?,
    val cover: String,
)

// ---------- 紧凑首页元素 ----------

@Composable
private fun HlBanner(text: String, clickable: Boolean, locked: Boolean, onClick: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth().height(44.dp).padding(top = 0.dp)
            .shadow(5.dp, RoundedCornerShape(999.dp), clip = false, ambientColor = Color(0x2EC49A46), spotColor = Color(0x2EC49A46))
            .clip(RoundedCornerShape(999.dp))
            .background(Brush.verticalGradient(listOf(Color(0xFFFFF6C8), Color(0xFFFBE6A0))))
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                enabled = clickable,
                onClick = onClick,
            )
            .padding(start = 8.dp, end = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            Modifier.size(32.dp).clip(RoundedCornerShape(11.dp)),
            contentAlignment = Alignment.Center,
        ) {
            Image(
                painter = painterResource(if (locked) R.drawable.kid_moon else R.drawable.kid_star),
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize().clip(RoundedCornerShape(11.dp)),
            )
        }
        Spacer(Modifier.width(9.dp))
        Text(
            text,
            color = Color(0xFF5E7A3A),
            fontSize = 14.sp,
            fontWeight = FontWeight(900),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f),
        )
        if (clickable) {
            Text("›", color = Color(0xFF7B6A3F), fontSize = 20.sp, lineHeight = 20.sp)
        }
    }
}

@Composable
private fun CompactCategoryGrid(
    onOpenCategory: (String) -> Unit,
    onOpenFavorites: () -> Unit,
    catCount: (String) -> Int,
) {
    Column(
        Modifier.fillMaxWidth().padding(top = 12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        KP_HOME_HOT.chunked(2).forEach { row ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                row.forEach { (cat, label) ->
                    val meta = kidCat(cat)
                    val count = catCount(cat)
                    HlTile(
                        label = label,
                        art = meta.art,
                        meta = meta,
                        modifier = Modifier.weight(1f),
                        onClick = {
                            if (cat == "favorites") onOpenFavorites() else onOpenCategory(cat)
                        },
                    )
                }
            }
        }
    }
}

@Composable
private fun HlTile(
    label: String,
    art: Int,
    meta: KidCat,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    BoxWithConstraints(
        modifier
            .aspectRatio(1.24f)
            .shadow(6.dp, RoundedCornerShape(26.dp), clip = false, ambientColor = Color(0x33825A2D), spotColor = Color(0x22825A2D))
            .clip(RoundedCornerShape(26.dp))
            .background(Brush.verticalGradient(listOf(meta.c1, meta.c2)))
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick,
            )
    ) {
        Image(
            painter = painterResource(art),
            contentDescription = null,
            contentScale = ContentScale.Crop,
            alignment = androidx.compose.ui.BiasAlignment(0.5f, 0.42f),
            modifier = Modifier.fillMaxSize(),
        )
        Box(
            Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = 10.dp)
                .widthIn(min = maxWidth * 0.66f, max = maxWidth * 0.82f)
                .height(36.dp)
                .shadow(4.dp, RoundedCornerShape(999.dp), clip = false, ambientColor = Color(0x248C5F2D), spotColor = Color(0x1E8C5F2D))
                .clip(RoundedCornerShape(999.dp))
                .background(Brush.verticalGradient(listOf(Color(0xFFFFFDF7), Color(0xFFFFF3DE))))
                .padding(horizontal = 14.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                label,
                color = meta.ink,
                fontSize = 16.sp,
                fontWeight = FontWeight(900),
                letterSpacing = 0.3.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun CompactAltPanel(
    vm: BabyViewModel,
    state: String,
    page: Int,
    tiles: List<AltTile>,
    onRefresh: () -> Unit,
    onOpenParent: () -> Unit,
    goPage: (Int) -> Unit,
    onOpenCollection: (String) -> Unit,
    onOpenPlayer: (String) -> Unit,
) {
    if (state == "loading") {
        CompactSkeletonGrid()
        return
    }
    if (state == "error") {
        Box(Modifier.fillMaxWidth().padding(top = 24.dp), contentAlignment = Alignment.Center) {
            KpStateCard(
                compact = true,
                art = R.drawable.kid_star,
                svg = { KpArtError() },
                title = "内容加载失败",
                desc = "网络好像不太顺畅，请检查网络后再试一次。",
                actions = listOf("重新加载" to onRefresh, "家长设置" to onOpenParent),
            )
        }
        return
    }
    if (state == "empty") {
        Box(Modifier.fillMaxWidth().padding(top = 24.dp), contentAlignment = Alignment.Center) {
            KpStateCard(
                compact = true,
                art = R.drawable.kid_star,
                svg = { KpArtEmpty() },
                title = "还没有可看的动画",
                desc = "请家长进入管理后台，新建合集、添加分集并上传视频，添加后这里就会自动出现。",
                actions = listOf("刷新看看" to onRefresh, "家长设置" to onOpenParent),
            )
        }
        return
    }
    if (tiles.isEmpty() && state == "normal") {
        val favPage = page == 3
        Box(Modifier.fillMaxWidth().padding(top = 24.dp), contentAlignment = Alignment.Center) {
            KpStateCard(
                compact = true,
                art = if (favPage) R.drawable.kid_star else R.drawable.kid_book,
                title = if (favPage) "还没有喜欢的故事" else "还没有接着看的故事",
                desc = if (favPage) "点开喜欢的动画，按一下星星就能收藏啦。" else "挑一个喜欢的故事，看一会儿就会出现在这里。",
                actions = listOf("去挑一个故事" to { goPage(1) }),
            )
        }
        return
    }
    val cells: List<AltTile?> = (tiles.take(8) + if (tiles.size < 8) listOf(null) else emptyList())
    Column(
        Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        cells.chunked(2).forEach { row ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                row.forEach { item ->
                    if (item == null) {
                        CompactAddTile(
                            label = if (page == 3) "发现更多故事" else "去挑一个故事",
                            onClick = { goPage(1) },
                            modifier = Modifier.weight(1f),
                        )
                    } else {
                        CompactHomeTile(
                            item = item,
                            page = page,
                            modifier = Modifier.weight(1f),
                            onClick = {
                                if (page == 2) {
                                    val eps = vm.episodesOf(item.col.id)
                                    // 续看卡点击直接进入最近一次观看的分集
                                    val resume = vm.watchProgress.lastPlayed(item.col.id, eps)
                                    val target = resume?.episodeId
                                        ?: eps.firstOrNull { it.playable && it.file.isNotBlank() }?.id
                                    if (target != null) onOpenPlayer(target)
                                } else onOpenCollection(item.col.id)
                            },
                            resolve = { vm.absoluteUrl(it) },
                        )
                    }
                }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun CompactHomeTile(
    item: AltTile,
    page: Int,
    modifier: Modifier,
    onClick: () -> Unit,
    resolve: (String) -> String,
) {
    val meta = kidCatOfCollection(item.col.cat)
    Box(
        modifier
            .aspectRatio(1.24f)
            .clip(RoundedCornerShape(26.dp))
            .background(Brush.verticalGradient(listOf(meta.c1, meta.c2)))
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick,
            )
    ) {
        KpCover(
            cover = item.cover,
            fallback = meta.art,
            modifier = Modifier.fillMaxSize(),
            resolve = resolve,
            contentScale = ContentScale.Crop,
        )
        Box(
            Modifier
                .align(Alignment.BottomCenter).padding(bottom = 10.dp)
                .widthIn(min = 96.dp, max = 140.dp).height(36.dp)
                .clip(RoundedCornerShape(999.dp))
                .background(Brush.verticalGradient(listOf(Color(0xFFFFFDF7), Color(0xFFFFF3DE))))
                .padding(horizontal = 14.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                item.col.title,
                color = meta.ink,
                fontSize = 16.sp,
                fontWeight = FontWeight(900),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        if (item.progress != null) {
            Box(
                Modifier.align(Alignment.BottomCenter).padding(bottom = 4.dp).fillMaxWidth(0.8f).height(4.dp)
                    .clip(RoundedCornerShape(99.dp)).background(Color(0x8CFFFFFF))
            ) {
                Box(Modifier.fillMaxWidth(item.progress / 100f).height(4.dp).background(meta.ink))
            }
        }
    }
}

@Composable
private fun CompactAddTile(label: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Column(
        modifier
            .aspectRatio(1.24f)
            .clip(RoundedCornerShape(26.dp))
            .background(Brush.verticalGradient(listOf(Color(0xFFFFF8EA), Color(0xFFFFEFD8))))
            .border(4.dp, Color(0x59D6B88C), RoundedCornerShape(26.dp))
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick,
            ),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Box(
            Modifier.size(46.dp).clip(CircleShape).background(Color(0xFFFFFDF7)),
            contentAlignment = Alignment.Center,
        ) {
            Text("＋", color = Color(0xFFC28F54), fontSize = 28.sp, fontWeight = FontWeight(700))
        }
        Spacer(Modifier.height(6.dp))
        Text(label, color = KpInkSoft, fontSize = 15.sp, fontWeight = FontWeight(900))
    }
}

@Composable
private fun CompactSkeletonGrid() {
    Column(
        Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        repeat(4) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                repeat(2) {
                    Box(
                        Modifier.weight(1f).aspectRatio(1.24f).clip(RoundedCornerShape(26.dp))
                            .background(Brush.verticalGradient(listOf(Color(0xFFF3EBDD), Color(0xFFEBE0CF))))
                    ) {
                        Box(
                            Modifier.align(Alignment.BottomCenter).padding(bottom = 10.dp)
                                .fillMaxWidth(0.64f).height(36.dp).clip(RoundedCornerShape(999.dp))
                                .background(Color(0xD1FFFAF0))
                        )
                    }
                }
            }
        }
    }
}

// ---------- 宽屏首页第 2/3 页与状态面板 ----------

@Composable
private fun WideAltPanel(
    vm: BabyViewModel,
    state: String,
    page: Int,
    tiles: List<AltTile>,
    onRefresh: () -> Unit,
    onOpenParent: () -> Unit,
    goPage: (Int) -> Unit,
    onOpenCollection: (String) -> Unit,
    onOpenPlayer: (String) -> Unit,
) {
    if (state == "loading") {
        KP_TILES.forEachIndexed { i, r ->
            Box(
                Modifier
                    .offset(r.left.dp, (r.top - KP_PANEL_TOP).dp).size(r.w.dp, r.h.dp)
                    .clip(RoundedCornerShape(40.dp))
                    .background(Brush.verticalGradient(listOf(Color(0xFFF3EBDD), Color(0xFFEBE0CF))))
            ) {
                Box(
                    Modifier.align(Alignment.BottomCenter).padding(bottom = 20.dp)
                        .fillMaxWidth(0.64f).height(64.dp).clip(RoundedCornerShape(999.dp))
                        .background(Color(0xD1FFFAF0))
                )
            }
        }
        Row(
            Modifier.fillMaxWidth().offset(0.dp, 685.dp),
            horizontalArrangement = Arrangement.Center,
        ) {
            repeat(3) {
                Box(Modifier.padding(horizontal = 10.5.dp).size(16.dp).clip(CircleShape).background(Color(0xFFE9DDCB)))
            }
        }
        return
    }
    if (state == "error" || state == "empty") {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            if (state == "error") {
                KpStateCard(
                    compact = false,
                    art = R.drawable.kid_star,
                    svg = { KpArtError() },
                    title = "内容加载失败",
                    desc = "网络好像不太顺畅，请检查网络后再试一次。",
                    actions = listOf("重新加载" to onRefresh, "家长设置" to onOpenParent),
                )
            } else {
                KpStateCard(
                    compact = false,
                    art = R.drawable.kid_star,
                    svg = { KpArtEmpty() },
                    title = "还没有可看的动画",
                    desc = "请家长进入管理后台，新建合集、添加分集并上传视频，添加后这里就会自动出现。",
                    actions = listOf("刷新看看" to onRefresh, "家长设置" to onOpenParent),
                )
            }
        }
        return
    }
    if (tiles.isEmpty()) {
        val favPage = page == 3
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            KpStateCard(
                compact = false,
                art = if (favPage) R.drawable.kid_star else R.drawable.kid_book,
                title = if (favPage) "还没有喜欢的故事" else "还没有接着看的故事",
                desc = if (favPage) "点开喜欢的动画，按一下星星就能收藏啦。" else "挑一个喜欢的故事，看一会儿就会出现在这里。",
                actions = listOf("去挑一个故事" to { goPage(1) }),
            )
        }
        return
    }
    val cells: List<AltTile?> = tiles.take(8) + if (tiles.size < 8) listOf(null) else emptyList()
    cells.forEachIndexed { i, item ->
        if (i >= KP_TILES.size) return@forEachIndexed
        val r = KP_TILES[i]
        val pos = Modifier.offset(r.left.dp, (r.top - KP_PANEL_TOP).dp).size(r.w.dp, r.h.dp)
        if (item == null) {
            Column(
                pos
                    .clip(RoundedCornerShape(40.dp))
                    .background(Brush.verticalGradient(listOf(Color(0xFFFFF8EA), Color(0xFFFFEFD8))))
                    .border(4.dp, Color(0x59D6B88C), RoundedCornerShape(40.dp))
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                    ) { goPage(1) },
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                Box(
                    Modifier.size(88.dp).clip(CircleShape).background(Color(0xFFFFFDF7)),
                    contentAlignment = Alignment.Center,
                ) {
                    Text("＋", color = Color(0xFFC28F54), fontSize = 50.sp, fontWeight = FontWeight(700))
                }
                Spacer(Modifier.height(14.dp))
                Text(
                    if (page == 3) "发现更多故事" else "去挑一个故事",
                    color = KpInkSoft, fontSize = 26.sp, fontWeight = FontWeight(900),
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    if (page == 3) "看看别的分类" else "回到分类",
                    color = KpInkMuted, fontSize = 17.sp, fontWeight = FontWeight(700),
                )
            }
        } else {
            val meta = kidCatOfCollection(item.col.cat)
            Box(
                pos
                    .clip(RoundedCornerShape(40.dp))
                    .background(Brush.verticalGradient(listOf(meta.c1, meta.c2)))
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                    ) {
                        if (page == 2) {
                            val eps = vm.episodesOf(item.col.id)
                            val resume = vm.watchProgress.lastPlayed(item.col.id, eps)
                            val target = resume?.episodeId
                                ?: eps.firstOrNull { it.playable && it.file.isNotBlank() }?.id
                            if (target != null) onOpenPlayer(target)
                        } else onOpenCollection(item.col.id)
                    }
            ) {
                KpCover(
                    cover = item.cover,
                    fallback = meta.art,
                    modifier = Modifier.fillMaxSize(),
                    resolve = { vm.absoluteUrl(it) },
                    contentScale = ContentScale.Crop,
                )
                // 左上角角标（.htile-badge）
                Box(
                    Modifier.offset(18.dp, 18.dp).height(36.dp).clip(RoundedCornerShape(999.dp))
                        .background(Color(0xEBFFFCF4)).padding(horizontal = 14.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(item.badge, color = KpInkStrong, fontSize = 16.sp, fontWeight = FontWeight(900))
                }
                // 底部标题胶囊（.htile-pill）
                Box(
                    Modifier.align(Alignment.BottomCenter).padding(bottom = 20.dp)
                        .widthIn(min = r.w.dp * 0.70f, max = r.w.dp * 0.88f).height(64.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(Brush.verticalGradient(listOf(Color(0xFFFFFEF8), Color(0xFFFFF3DD))))
                        .padding(horizontal = 24.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        item.col.title,
                        color = meta.ink,
                        fontSize = 30.sp,
                        fontWeight = FontWeight(900),
                        letterSpacing = 0.6.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                if (item.progress != null) {
                    Box(
                        Modifier.align(Alignment.BottomCenter).padding(bottom = 9.dp)
                            .fillMaxWidth(0.84f).height(7.dp).clip(RoundedCornerShape(99.dp))
                            .background(Color(0x8CFFFFFF))
                    ) {
                        Box(
                            Modifier.fillMaxWidth(item.progress / 100f).height(7.dp)
                                .clip(RoundedCornerShape(99.dp)).background(meta.ink)
                        )
                    }
                }
            }
        }
    }
    // 分页圆点（面板内 top 693）
    KP_DOT_X.forEachIndexed { i, x ->
        val on = page == i + 1
        Box(
            Modifier
                .offset((x - if (on) 13 else 10).dp, (693 - if (on) 13 else 10).dp)
                .size(if (on) 26.dp else 20.dp).clip(CircleShape)
                .background(if (on) Color(0xFFFDBF3C) else Color(0xFFF1DDCB))
        )
    }
}

// ---------- 今日时间用完 ----------

@Composable
private fun CompactLockOverlay() {
    var showToast by remember { mutableStateOf(false) }
    Box(
        Modifier.fillMaxSize().background(Color(0xA8FFF8EE))
    ) {
        Column(
            Modifier.align(Alignment.Center).widthIn(max = 360.dp).fillMaxWidth().padding(horizontal = 16.dp)
                .shadow(20.dp, RoundedCornerShape(28.dp), clip = false, ambientColor = Color(0x47462F19), spotColor = Color(0x47462F19))
                .clip(RoundedCornerShape(28.dp))
                .background(Brush.verticalGradient(listOf(Color(0xFFFFFDF8), Color(0xFFFFF5E6))))
                .padding(start = 18.dp, end = 18.dp, top = 22.dp, bottom = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Box(
                Modifier.size(86.dp).clip(RoundedCornerShape(26.dp)).background(Color(0xFFDDE7FF)),
                contentAlignment = Alignment.Center,
            ) {
                Image(
                    painter = painterResource(R.drawable.kid_moon),
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize().clip(RoundedCornerShape(26.dp)),
                )
            }
            Spacer(Modifier.height(10.dp))
            Text("今天看完啦", color = KpInkStrong, fontSize = 24.sp, fontWeight = FontWeight(900))
            Spacer(Modifier.height(6.dp))
            Text(
                "今天的动画时间用完啦，明天再来一起玩吧。",
                color = KpInkSoft, fontSize = 14.sp, fontWeight = FontWeight(700), lineHeight = 21.7.sp, textAlign = TextAlign.Center,
            )
            Spacer(Modifier.height(12.dp))
            KpCta(
                text = "知道啦",
                compact = true,
                height = 48.dp,
                fontSize = 16,
                showPlay = false,
                modifier = Modifier.widthIn(min = 160.dp),
            ) { kpToast("明天再来一起看动画吧") }
        }
    }
}

@Composable
private fun WideLockOverlay() {
    Box(
        Modifier.fillMaxSize()
    ) {
        Box(
            Modifier
                .offset(0.dp, KP_PANEL_TOP.dp).size(1536.dp, 742.dp)
                .clip(RoundedCornerShape(topStart = 46.dp, topEnd = 46.dp))
                .background(Color(0xA8FFF8EE))
        )
        Column(
            Modifier
                .offset(473.dp, 422.dp).width(590.dp)
                .shadow(24.dp, RoundedCornerShape(44.dp), clip = false, ambientColor = Color(0x47462F19), spotColor = Color(0x47462F19))
                .clip(RoundedCornerShape(44.dp))
                .background(Brush.verticalGradient(listOf(Color(0xFFFFFDF8), Color(0xFFFFF5E6))))
                .padding(start = 36.dp, end = 36.dp, top = 30.dp, bottom = 30.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Box(
                Modifier.size(132.dp).clip(RoundedCornerShape(40.dp)).background(Color(0xFFDDE7FF)),
                contentAlignment = Alignment.Center,
            ) {
                Image(
                    painter = painterResource(R.drawable.kid_moon),
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize().clip(RoundedCornerShape(40.dp)),
                )
            }
            Spacer(Modifier.height(14.dp))
            Text("今天看完啦", color = KpInkStrong, fontSize = 38.sp, fontWeight = FontWeight(900))
            Spacer(Modifier.height(8.dp))
            Text(
                "今天的动画时间用完啦，明天再来一起玩吧。",
                color = KpInkSoft, fontSize = 21.sp, fontWeight = FontWeight(700), lineHeight = 32.55.sp, textAlign = TextAlign.Center,
            )
            Spacer(Modifier.height(18.dp))
            KpCta(
                text = "知道啦",
                height = 70.dp,
                fontSize = 24,
                showPlay = false,
                modifier = Modifier.widthIn(min = 260.dp),
            ) { kpToast("明天再来一起看动画吧") }
        }
    }
}

// ---------- 时间气泡 ----------

@Composable
private fun TimePopoverCompact(
    remainMin: Int,
    daily: Boolean,
    totalSec: Int,
    usedSec: Int,
    usedPct: Int,
    onceLimitSec: Int,
    ageText: String,
    zone: String,
    onClose: () -> Unit,
) {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Box(Modifier.fillMaxSize().background(Color(0x33000000)).clickable(
            interactionSource = remember { MutableInteractionSource() },
            indication = null,
            onClick = onClose,
        ))
        Column(
            Modifier
                .padding(horizontal = 14.dp)
                .widthIn(max = 360.dp).fillMaxWidth()
                .shadow(22.dp, RoundedCornerShape(26.dp), clip = false, ambientColor = Color(0x47462F19), spotColor = Color(0x47462F19))
                .clip(RoundedCornerShape(26.dp))
                .background(Brush.verticalGradient(listOf(Color(0xFFFFFDF8), Color(0xFFFFF4E2))))
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                    onClick = {},
                )
                .padding(18.dp)
        ) {
            TimePopoverContent(
                compact = true, remainMin = remainMin, daily = daily, totalSec = totalSec,
                usedSec = usedSec, usedPct = usedPct, onceLimitSec = onceLimitSec,
                ageText = ageText, zone = zone, onClose = onClose,
            )
        }
    }
}

@Composable
private fun TimePopoverWide(
    remainMin: Int,
    daily: Boolean,
    totalSec: Int,
    usedSec: Int,
    usedPct: Int,
    onceLimitSec: Int,
    ageText: String,
    zone: String,
    onClose: () -> Unit,
) {
    Column(
        Modifier
            .offset(118.dp, 286.dp).width(560.dp)
            .shadow(26.dp, RoundedCornerShape(36.dp), clip = false, ambientColor = Color(0x4D3C2814), spotColor = Color(0x4D3C2814))
            .clip(RoundedCornerShape(36.dp))
            .background(Brush.verticalGradient(listOf(Color(0xFFFFFDF8), Color(0xFFFFF4E2))))
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = {},
            )
            .padding(start = 28.dp, end = 28.dp, top = 24.dp, bottom = 24.dp)
    ) {
        TimePopoverContent(
            compact = false, remainMin = remainMin, daily = daily, totalSec = totalSec,
            usedSec = usedSec, usedPct = usedPct, onceLimitSec = onceLimitSec,
            ageText = ageText, zone = zone, onClose = onClose,
        )
    }
}

@Composable
private fun TimePopoverContent(
    compact: Boolean,
    remainMin: Int,
    daily: Boolean,
    totalSec: Int,
    usedSec: Int,
    usedPct: Int,
    onceLimitSec: Int,
    ageText: String,
    zone: String,
    onClose: () -> Unit,
) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(
            "今天的动画时间",
            color = KpInkStrong,
            fontSize = if (compact) 17.sp else 26.sp,
            fontWeight = FontWeight(900),
            modifier = Modifier.weight(1f),
        )
        Box(
            Modifier.size(if (compact) 30.dp else 40.dp).clip(CircleShape).background(Color(0xFFF3E7D6))
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                    onClick = onClose,
                ),
            contentAlignment = Alignment.Center,
        ) {
            Text("×", color = KpInkSoft, fontSize = if (compact) 20.sp else 24.sp, lineHeight = 24.sp)
        }
    }
    Spacer(Modifier.height(if (compact) 10.dp else 12.dp))
    Row(verticalAlignment = Alignment.Bottom) {
        Text(
            if (daily) "今天用完啦" else "还剩 $remainMin 分钟",
            color = KpInkStrong,
            fontSize = if (compact) 28.sp else 42.sp,
            fontWeight = FontWeight(900),
            lineHeight = if (compact) 30.8.sp else 46.2.sp,
        )
        Spacer(Modifier.width(6.dp))
        Text(
            if (daily) "明天再来一起玩" else "/ 每天最多 ${(totalSec / 60f).roundToInt()} 分钟",
            color = KpInkMuted,
            fontSize = if (compact) 13.sp else 22.sp,
            fontWeight = FontWeight(800),
        )
    }
    Spacer(Modifier.height(if (compact) 10.dp else 16.dp))
    Box(
        Modifier.fillMaxWidth().height(if (compact) 10.dp else 16.dp).clip(RoundedCornerShape(99.dp))
            .background(Color(0xFFF1E2CC))
    ) {
        Box(
            Modifier.fillMaxWidth(if (usedPct <= 0) 0.001f else usedPct / 100f).height(if (compact) 10.dp else 16.dp)
                .clip(RoundedCornerShape(99.dp))
                .background(Brush.horizontalGradient(listOf(Color(0xFFFFD47E), Color(0xFFFF9366))))
        )
    }
    Spacer(Modifier.height(if (compact) 8.dp else 10.dp))
    Row(Modifier.fillMaxWidth()) {
        Text(
            "已经看了 ${(usedSec / 60f).roundToInt()} 分钟",
            color = KpInkSoft,
            fontSize = if (compact) 12.sp else 17.sp,
            fontWeight = FontWeight(800),
        )
        Spacer(Modifier.weight(1f))
        Text(
            if (daily) "已休息" else "还能再看一会儿",
            color = KpInkSoft,
            fontSize = if (compact) 12.sp else 17.sp,
            fontWeight = FontWeight(800),
        )
    }
    Spacer(Modifier.height(if (compact) 10.dp else 16.dp))
    Row(horizontalArrangement = Arrangement.spacedBy(if (compact) 6.dp else 8.dp)) {
        Box(
            Modifier.height(if (compact) 30.dp else 42.dp).clip(RoundedCornerShape(999.dp))
                .background(Color(0xFFEEF5E8)).padding(horizontal = if (compact) 10.dp else 16.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                "单次最多 ${(onceLimitSec / 60f).roundToInt()} 分钟",
                color = Color(0xFF4B644D), fontSize = if (compact) 11.sp else 16.sp, fontWeight = FontWeight(800),
            )
        }
        Box(
            Modifier.height(if (compact) 30.dp else 42.dp).clip(RoundedCornerShape(999.dp))
                .background(Color(0xFFEEF5E8)).padding(horizontal = if (compact) 10.dp else 16.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                "$ageText · ${zone}分区",
                color = Color(0xFF4B644D), fontSize = if (compact) 11.sp else 16.sp, fontWeight = FontWeight(800),
            )
        }
    }
    Spacer(Modifier.height(if (compact) 10.dp else 14.dp))
    Text(
        if (daily) "今天的动画时间用完啦，好好休息，明天再来听新故事。"
        else "看完一集记得起来走一走、喝点水，保护小眼睛。",
        color = KpInkMuted,
        fontSize = if (compact) 12.sp else 16.sp,
        fontWeight = FontWeight(700),
        lineHeight = if (compact) 18.sp else 24.8.sp,
    )
}
