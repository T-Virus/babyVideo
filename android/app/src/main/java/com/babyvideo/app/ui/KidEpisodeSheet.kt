package com.babyvideo.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.data.CollectionItem
import com.babyvideo.app.data.EpisodeItem
import com.babyvideo.app.data.WatchProgress
import com.babyvideo.app.data.episodeRangeIndex
import com.babyvideo.app.data.episodeRanges
import kotlin.math.roundToInt

/**
 * 宝宝端选集抽屉（严格对齐 Web components/kid-proto/ui.tsx EpisodeSheet）：
 * 拖动条 +「挑一个小故事 / 共 N 集」+ 全集/区间 Tab + 分集卡网格（宽屏 4 列 / 手机 1 列）+「关　闭」。
 */
@Composable
fun KidEpisodeSheet(
    vm: BabyViewModel,
    collection: CollectionItem,
    episodes: List<EpisodeItem>,
    currentEpisodeId: String?,
    initialRange: Int,
    onRangeChange: (Int) -> Unit,
    onClose: () -> Unit,
    onPick: (EpisodeItem) -> Unit,
    mode: String = "collection",
) {
    val ranges = remember(episodes) { episodeRanges<EpisodeItem>(episodes) { it.no } }
    val tabs = remember(ranges) { listOf("全部") + ranges.map { it.label } }
    var tab by remember(collection.id, initialRange) {
        val init = if (initialRange > 0) initialRange else if (currentEpisodeId == null) 0 else {
            val ep = episodes.firstOrNull { it.id == currentEpisodeId }
            if (ep == null) 0 else episodeRangeIndex(ranges, ep.no).let { idx -> if (idx >= 0) idx + 1 else 0 }
        }
        mutableStateOf(init.coerceIn(0, ranges.size))
    }
    val list = if (tab == 0 || ranges.isEmpty()) episodes.sortedBy { it.no } else ranges[tab - 1].items
    val meta = kidCatOfCollection(collection.cat)
    val rev = vm.watchProgress.revision()

    // 选集面板始终全屏铺满（手机/平板、竖屏/横屏），不再套进 1536×1024 缩放舞台，
    // 否则平板竖屏会出现外框容器、面板也不贴底
    KpRoot(phoneFullScreen = true) { compact ->
        Box(Modifier.fillMaxSize()) {
            KpSheetScrim(onClose)
            Column(
                Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .then(if (compact) Modifier.fillMaxHeight(0.78f) else Modifier.fillMaxHeight(820f / 1024f))
                    .clip(RoundedCornerShape(topStart = if (compact) 28.dp else 46.dp, topEnd = if (compact) 28.dp else 46.dp))
                    .background(Brush.verticalGradient(listOf(Color(0xFFFFF9EF), Color(0xFFFFF6E8))))
                    .padding(
                        start = if (compact) 14.dp else 38.dp,
                        end = if (compact) 14.dp else 38.dp,
                        top = if (compact) 12.dp else 16.dp,
                        bottom = if (compact) 14.dp else 24.dp,
                    )
            ) {
                // 拖动条
                Box(
                    Modifier.align(Alignment.CenterHorizontally)
                        .size(if (compact) 42.dp else 64.dp, if (compact) 5.dp else 7.dp)
                        .clip(RoundedCornerShape(99.dp)).background(Color(0xFFD8C7B0))
                )
                Spacer(Modifier.height(if (compact) 9.dp else 12.dp))
                // 标题行
                Row(
                    Modifier.fillMaxWidth().padding(
                        start = if (compact) 2.dp else 4.dp, end = if (compact) 2.dp else 4.dp,
                        bottom = if (compact) 10.dp else 12.dp,
                    ),
                    verticalAlignment = Alignment.Bottom,
                ) {
                    Text(
                        "挑一个小故事", color = KpInkStrong,
                        fontSize = if (compact) 20.sp else 34.sp, fontWeight = FontWeight(900),
                        modifier = Modifier.weight(1f),
                    )
                    Text(
                        "共 ${episodes.size} 集", color = KpInkMuted,
                        fontSize = if (compact) 12.5.sp else 19.sp, fontWeight = FontWeight(800),
                    )
                }
                // 分段 Tab
                Row(
                    Modifier.fillMaxWidth().horizontalScroll(rememberScrollState())
                        .padding(start = if (compact) 1.dp else 2.dp, end = if (compact) 1.dp else 2.dp, bottom = if (compact) 10.dp else 14.dp),
                    horizontalArrangement = Arrangement.spacedBy(if (compact) 7.dp else 10.dp),
                ) {
                    tabs.forEachIndexed { i, label ->
                        val on = i == tab
                        Box(
                            Modifier.height(if (compact) 38.dp else 56.dp)
                                .widthIn(min = if (compact) 62.dp else 92.dp)
                                .shadow(if (on) 5.dp else 4.dp, RoundedCornerShape(if (compact) 13.dp else 18.dp), clip = false,
                                    ambientColor = if (on) Color(0x38DA6C47) else Color(0x1A785028),
                                    spotColor = if (on) Color(0x38DA6C47) else Color(0x1A785028))
                                .clip(RoundedCornerShape(if (compact) 13.dp else 18.dp))
                                .background(
                                    if (on) Brush.verticalGradient(listOf(Color(0xFFFFB688), Color(0xFFFF9369)))
                                    else Brush.verticalGradient(listOf(Color(0xFFFFFDF8), Color(0xFFFFFDF8)))
                                )
                                .clickable(
                                    interactionSource = remember { MutableInteractionSource() },
                                    indication = null,
                                ) { tab = i }
                                .padding(horizontal = if (compact) 13.dp else 22.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                label,
                                color = if (on) Color(0xFF42210F) else KpInkSoft,
                                fontSize = if (compact) 13.5.sp else 20.sp,
                                fontWeight = FontWeight(900),
                                maxLines = 1,
                            )
                        }
                    }
                }
                // 列表
                Column(
                    Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState())
                        .padding(bottom = if (compact) 8.dp else 12.dp),
                    verticalArrangement = Arrangement.spacedBy(if (compact) 8.dp else 12.dp),
                ) {
                    list.chunked(if (compact) 1 else 4).forEach { row ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(if (compact) 8.dp else 12.dp)) {
                            row.forEach { ep ->
                                EpItem(
                                    vm = vm, collection = collection, meta = meta, ep = ep,
                                    currentId = currentEpisodeId, mode = mode, compact = compact, rev = rev,
                                    modifier = Modifier.weight(1f),
                                    onClick = { onPick(ep) },
                                )
                            }
                            if (!compact) repeat(4 - row.size) { Spacer(Modifier.weight(1f)) }
                        }
                    }
                }
                // 关闭
                Box(
                    Modifier.fillMaxWidth().padding(
                        start = if (compact) 2.dp else 4.dp, end = if (compact) 2.dp else 4.dp,
                        top = if (compact) 8.dp else 12.dp,
                    )
                        .height(if (compact) 46.dp else 64.dp)
                        .shadow(4.dp, RoundedCornerShape(if (compact) 16.dp else 22.dp), clip = false, ambientColor = Color(0x1FC8DCBE), spotColor = Color(0x1FC8DCBE))
                        .clip(RoundedCornerShape(if (compact) 16.dp else 22.dp))
                        .background(Brush.verticalGradient(listOf(Color(0xFFEAF3E4), Color(0xFFDDECD4))))
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null, onClick = onClose,
                        ),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        "关　闭", color = Color(0xFF3F5F47),
                        fontSize = if (compact) 16.sp else 23.sp, fontWeight = FontWeight(900),
                    )
                }
            }
        }
    }
}

/**
 * 手机横屏播放页右侧选集抽屉：点击「选故事」从右侧滑出，
 * 上方分集范围下拉（全部 / 1~10 / …），下方分集列表可滚动，「关　闭」与底部面板同样式。
 * 不套 KpRoot，让左侧透出正在播放的画面。
 */
@Composable
fun KidEpisodeDrawer(
    vm: BabyViewModel,
    collection: CollectionItem,
    episodes: List<EpisodeItem>,
    currentEpisodeId: String?,
    initialRange: Int,
    onClose: () -> Unit,
    onPick: (EpisodeItem) -> Unit,
    mode: String = "player",
) {
    val ranges = remember(episodes) { episodeRanges<EpisodeItem>(episodes) { it.no } }
    val tabs = remember(ranges) { listOf("全部") + ranges.map { it.label } }
    var tab by remember(collection.id, initialRange) {
        val init = if (initialRange > 0) initialRange else if (currentEpisodeId == null) 0 else {
            val ep = episodes.firstOrNull { it.id == currentEpisodeId }
            if (ep == null) 0 else episodeRangeIndex(ranges, ep.no).let { idx -> if (idx >= 0) idx + 1 else 0 }
        }
        mutableStateOf(init.coerceIn(0, ranges.size))
    }
    var menuOpen by remember { mutableStateOf(false) }
    val list = if (tab == 0 || ranges.isEmpty()) episodes.sortedBy { it.no } else ranges[tab - 1].items
    val meta = kidCatOfCollection(collection.cat)
    val rev = vm.watchProgress.revision()

    BoxWithConstraints(Modifier.fillMaxSize()) {
        KpSheetScrim(onClose)
        val drawerW = (maxWidth.value * 0.46f).coerceIn(320f, 440f).dp
        Column(
            Modifier
                .align(Alignment.CenterEnd)
                .width(drawerW)
                .fillMaxHeight()
                .clip(RoundedCornerShape(topStart = 28.dp, bottomStart = 28.dp))
                .background(Brush.verticalGradient(listOf(Color(0xFFFFF9EF), Color(0xFFFFF6E8))))
                .padding(start = 18.dp, end = 16.dp, top = 16.dp, bottom = 16.dp)
        ) {
            // 标题行
            Row(
                Modifier.fillMaxWidth().padding(bottom = 12.dp),
                verticalAlignment = Alignment.Bottom,
            ) {
                Text(
                    "挑一个小故事", color = KpInkStrong,
                    fontSize = 20.sp, fontWeight = FontWeight(900),
                    modifier = Modifier.weight(1f),
                )
                Text(
                    "共 ${episodes.size} 集", color = KpInkMuted,
                    fontSize = 12.5.sp, fontWeight = FontWeight(800),
                )
            }
            // 分集选择下拉
            Row(
                Modifier.fillMaxWidth().height(46.dp)
                    .clip(RoundedCornerShape(15.dp))
                    .background(Color(0xFFFFFDF8))
                    .border(1.dp, Color(0xFFF2E3D0), RoundedCornerShape(15.dp))
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                    ) { menuOpen = !menuOpen }
                    .padding(horizontal = 14.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("分集选择", color = KpInkMuted, fontSize = 11.5.sp, fontWeight = FontWeight(800))
                Spacer(Modifier.width(8.dp))
                Text(
                    tabs.getOrElse(tab) { "全部" }, color = KpInkStrong,
                    fontSize = 14.5.sp, fontWeight = FontWeight(900),
                    modifier = Modifier.weight(1f), maxLines = 1,
                )
                Text(if (menuOpen) "▴" else "▾", color = KpInkSoft, fontSize = 13.sp, fontWeight = FontWeight(900))
            }
            if (menuOpen) {
                Column(
                    Modifier.fillMaxWidth().padding(top = 6.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(Color(0xFFFFFDF8))
                        .border(1.dp, Color(0xFFF2E3D0), RoundedCornerShape(16.dp))
                        .padding(6.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    tabs.forEachIndexed { i, label ->
                        val on = i == tab
                        Row(
                            Modifier.fillMaxWidth().height(40.dp)
                                .clip(RoundedCornerShape(11.dp))
                                .background(
                                    if (on) Brush.verticalGradient(listOf(Color(0xFFFFB688), Color(0xFFFF9369)))
                                    else Brush.verticalGradient(listOf(Color(0xFFFFFDF8), Color(0xFFFFFDF8)))
                                )
                                .clickable(
                                    interactionSource = remember { MutableInteractionSource() },
                                    indication = null,
                                ) {
                                    tab = i
                                    menuOpen = false
                                }
                                .padding(horizontal = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                label,
                                color = if (on) Color(0xFF42210F) else KpInkSoft,
                                fontSize = 14.sp, fontWeight = FontWeight(900),
                                modifier = Modifier.weight(1f), maxLines = 1,
                            )
                            if (on) Text("✓", color = Color(0xFF42210F), fontSize = 14.sp, fontWeight = FontWeight(900))
                        }
                    }
                }
            }
            Spacer(Modifier.height(10.dp))
            // 分集列表
            Column(
                Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState())
                    .padding(bottom = 8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                list.forEach { ep ->
                    EpItem(
                        vm = vm, collection = collection, meta = meta, ep = ep,
                        currentId = currentEpisodeId, mode = mode, compact = true, rev = rev,
                        modifier = Modifier.fillMaxWidth(),
                        onClick = { onPick(ep) },
                    )
                }
            }
            // 关闭
            Box(
                Modifier.fillMaxWidth().padding(top = 8.dp)
                    .height(46.dp)
                    .shadow(4.dp, RoundedCornerShape(16.dp), clip = false, ambientColor = Color(0x1FC8DCBE), spotColor = Color(0x1FC8DCBE))
                    .clip(RoundedCornerShape(16.dp))
                    .background(Brush.verticalGradient(listOf(Color(0xFFEAF3E4), Color(0xFFDDECD4))))
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null, onClick = onClose,
                    ),
                contentAlignment = Alignment.Center,
            ) {
                Text("关　闭", color = Color(0xFF3F5F47), fontSize = 16.sp, fontWeight = FontWeight(900))
            }
        }
    }
}

@Composable
private fun EpItem(
    vm: BabyViewModel,
    collection: CollectionItem,
    meta: KidCat,
    ep: EpisodeItem,
    currentId: String?,
    mode: String,
    compact: Boolean,
    rev: Long,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    val current = currentId == ep.id
    val p = remember(rev, ep.id) { vm.watchProgress.get(ep.id) }
    val flag: String? = when {
        current -> if (mode == "player") "正在看" else "上次看到"
        vm.watchProgress.isCompleted(p) -> "已看完"
        p != null && p.posSec >= WatchProgress.RESUME_MIN_SEC -> {
            val dur = if (p.durationSec > 0) p.durationSec else ep.duration
            val pct = if (dur > 0) ((p.posSec.toDouble() / dur) * 100).roundToInt().coerceIn(1, 99) else 0
            "看到 $pct%"
        }
        else -> null
    }
    val shape = RoundedCornerShape(if (compact) 17.dp else 22.dp)
    Row(
        modifier
            .height(if (compact) 66.dp else 88.dp)
            .then(
                if (current) Modifier.border(if (compact) 2.dp else 3.dp, Color(0xFFFFB283), shape)
                else Modifier
            )
            .clip(shape)
            .background(if (current) Color(0xFFFFF1E4) else Color(0xFFFFFDF8))
            .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null, onClick = onClick)
            .padding(start = if (compact) 7.dp else 9.dp, end = if (compact) 9.dp else 12.dp, top = if (compact) 7.dp else 9.dp, bottom = if (compact) 7.dp else 9.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            Modifier.size(if (compact) 70.dp else 92.dp, if (compact) 52.dp else 68.dp)
                .clip(RoundedCornerShape(if (compact) 12.dp else 16.dp)).background(Color(0xFFEEF6E7))
        ) {
            KpCover(
                cover = ep.cover ?: collection.cover, fallback = meta.art,
                modifier = Modifier.fillMaxSize(), resolve = { vm.absoluteUrl(it) },
                contentScale = ContentScale.Crop,
            )
        }
        Spacer(Modifier.size(if (compact) 9.dp else 12.dp))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(if (compact) 2.dp else 5.dp)) {
            Text(
                ep.title, color = KpInkStrong,
                fontSize = if (compact) 13.5.sp else 18.sp, fontWeight = FontWeight(900),
                maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
            Text(
                "第 ${ep.no} 集 · ${kpFmtDur(ep.duration)}", color = KpInkMuted,
                fontSize = if (compact) 11.sp else 14.sp, fontWeight = FontWeight(700),
                maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
            if (flag != null) {
                Box(
                    Modifier.height(if (compact) 18.dp else 24.dp).clip(RoundedCornerShape(999.dp))
                        .background(if (current) Color(0xFFFF9166) else Color(0xFFE8F2E2))
                        .padding(horizontal = if (compact) 7.dp else 9.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        flag, color = if (current) Color(0xFF42210F) else Color(0xFF46664B),
                        fontSize = if (compact) 10.sp else 12.sp, fontWeight = FontWeight(900), maxLines = 1,
                    )
                }
            }
        }
    }
}
