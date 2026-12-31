package com.babyvideo.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.data.CollectionItem
import com.babyvideo.app.data.Core
import com.babyvideo.app.data.EpisodeItem
import com.babyvideo.app.data.WatchProgressEntry
import kotlin.math.ceil

/**
 * 宝宝首页（V2 极简版）：
 * 问候 + 家长锁 · 一行时长提示 · 接着看大卡 · 4 张精选大封面卡 · 我喜欢的故事入口 · 看看更多动画。
 * 不出现搜索框、筛选标签、统计面板；数据仍走 Core.visibleCollection / evaluate / watchProgress。
 */
@Composable
fun HomeScreen(
    vm: BabyViewModel,
    onOpenSettings: () -> Unit,
    onOpenCategories: () -> Unit,
    onOpenFavorites: () -> Unit,
    onOpenCollection: (String) -> Unit,
    onOpenPlayer: (String) -> Unit,
    onEnd: (String) -> Unit,
) {
    val age = vm.age
    val zone = vm.zone
    val paceOnly = vm.paceOnly
    val dailyLocked = vm.dailyLocked
    val remainMin = ceil(vm.remainDailySec / 60.0).toInt()

    val visibleCollections = vm.collections.filter { Core.visibleCollection(it, age, zone, paceOnly) }
    val recent = remember(vm.watchProgress.revision(), visibleCollections, vm.episodes) {
        vm.watchProgress.recent(vm.episodes, visibleCollections)
    }
    // 接着看：最近观看里第一条「合集可见 + 未被闸门判为不可见」的记录
    val resume: Pair<EpisodeItem, WatchProgressEntry>? = recent.firstOrNull { (ep, _) ->
        val c = visibleCollections.firstOrNull { it.id == ep.collectionId } ?: return@firstOrNull false
        Core.evaluate(
            ep, c, age, zone, paceOnly,
            vm.dailyUsedSec, vm.dailyLimitSec, 0, vm.onceLimitSec, dailyLocked,
        ) != "NotVisible"
    }
    val resumeCol: CollectionItem? = resume?.first?.let { ep ->
        visibleCollections.firstOrNull { it.id == ep.collectionId }
    }
    // 精选：有可播分集的合集优先，最多 4 张
    val featured: List<Pair<CollectionItem, Int>> = visibleCollections
        .map { c -> c to vm.episodesOf(c.id).count { it.playable && it.file.isNotEmpty() } }
        .sortedByDescending { it.second }
        .take(4)

    Box(Modifier.fillMaxSize().background(BgColor), contentAlignment = Alignment.TopCenter) {
        Column(
            Modifier
                .widthIn(max = 760.dp)
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp)
        ) {
            Spacer(Modifier.height(18.dp))
            // 问候 + 家长锁
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier.size(48.dp).clip(CircleShape).background(YellowSoft),
                    contentAlignment = Alignment.Center,
                ) { Text("🐣", fontSize = 26.sp) }
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    Text("今天也有新发现", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = SubColor)
                    Text("嗨，宝贝！", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
                }
                Column(
                    Modifier
                        .size(56.dp)
                        .clip(RoundedCornerShape(20.dp))
                        .background(HintBg)
                        .clickable { onOpenSettings() },
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center,
                ) {
                    Text("🔒", fontSize = 17.sp)
                    Text("家长", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = SubColor)
                }
            }

            Spacer(Modifier.height(12.dp))
            // 一行时长提示
            Row(
                Modifier
                    .fillMaxWidth()
                    .heightIn(min = 44.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(HintBg)
                    .padding(horizontal = 14.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(if (dailyLocked) "🌙" else "☀️", fontSize = 18.sp)
                Spacer(Modifier.width(8.dp))
                Text(
                    if (dailyLocked) "今天的动画时间用完啦，明天再来吧"
                    else "今天还有 $remainMin 分钟动画时间",
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold,
                    color = SubColor,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            if (vm.loading && vm.collections.isEmpty()) {
                Spacer(Modifier.height(18.dp))
                SkeletonBlock(Modifier.fillMaxWidth().height(135.dp), 24.dp)
                Spacer(Modifier.height(20.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    SkeletonBlock(Modifier.weight(1f).height(172.dp), 24.dp)
                    SkeletonBlock(Modifier.weight(1f).height(172.dp), 24.dp)
                }
            } else if (vm.collections.isEmpty()) {
                VEmptyState(
                    icon = "📭",
                    title = "还没有可看的动画",
                    desc = "请前往管理后台新建合集、添加分集并上传视频，添加完成后这里会自动显示。",
                    action = "↻ 刷新内容",
                    onAction = { vm.refresh() },
                )
            } else if (featured.isEmpty()) {
                VEmptyState(
                    icon = "☁️",
                    title = "今天没有适合的动画",
                    desc = "宝宝的年龄分区里暂时没有可播放的故事，晚点再来看看吧。",
                    action = "↻ 刷新内容",
                    onAction = { vm.refresh() },
                )
            } else {
                // 接着看大卡
                if (resume != null && resumeCol != null) {
                    Spacer(Modifier.height(16.dp))
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Text("接着看吧", fontSize = 19.sp, fontWeight = FontWeight.ExtraBold, color = InkColor, modifier = Modifier.weight(1f))
                        Text("上次看到这里", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = MutedColor)
                    }
                    Spacer(Modifier.height(8.dp))
                    ResumeCard(
                        vm = vm,
                        col = resumeCol,
                        ep = resume.first,
                        entry = resume.second,
                        onClick = { if (dailyLocked) onEnd("daily") else onOpenPlayer(resume.first.id) },
                    )
                }

                // 挑一个喜欢的
                Spacer(Modifier.height(18.dp))
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text("挑一个喜欢的", fontSize = 19.sp, fontWeight = FontWeight.ExtraBold, color = InkColor, modifier = Modifier.weight(1f))
                    Row(
                        Modifier
                            .height(56.dp)
                            .clip(RoundedCornerShape(999.dp))
                            .background(Color(0xFFFFF3D6))
                            .clickable { onOpenFavorites() }
                            .padding(horizontal = 14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("★", fontSize = 15.sp, color = Color(0xFFB8862B))
                        Spacer(Modifier.width(6.dp))
                        Text("我喜欢的故事", fontSize = 14.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
                    }
                }
                Spacer(Modifier.height(10.dp))
                Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    featured.chunked(2).forEach { rowItems ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            rowItems.forEach { (c, count) ->
                                VCollectionBigCard(
                                    vm = vm,
                                    c = c,
                                    count = count,
                                    dailyLocked = dailyLocked,
                                    modifier = Modifier.weight(1f),
                                    coverHeight = 168.dp,
                                    onClick = { if (dailyLocked) onEnd("daily") else onOpenCollection(c.id) },
                                )
                            }
                            if (rowItems.size == 1) Spacer(Modifier.weight(1f))
                        }
                    }
                }

                // 看看更多动画
                Spacer(Modifier.height(18.dp))
                VOutlineButton(
                    text = "看看更多动画",
                    leading = "＋",
                    onClick = onOpenCategories,
                )
            }
            Spacer(Modifier.height(26.dp))
        }
    }
}

@Composable
private fun ResumeCard(
    vm: BabyViewModel,
    col: CollectionItem,
    ep: EpisodeItem,
    entry: WatchProgressEntry,
    onClick: () -> Unit,
) {
    val completed = vm.watchProgress.isCompleted(entry)
    val posSec = entry.posSec
    val durSec = entry.durationSec
    val pct = if (durSec > 0) ((posSec * 100f) / durSec).toInt().coerceIn(0, 100) else 0
    val detail = when {
        completed -> "已经看完啦"
        posSec < WatchProgressMinSec -> "上次看到第 ${ep.no} 集"
        else -> "第 ${ep.no} 集 · 看到 $pct% 啦"
    }
    val portrait = col.orientation == "portrait"
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 135.dp)
            .vCard(24.dp, Color(0xFFEEF4EA), 4.dp)
            .clickable { onClick() }
            .padding(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.width(104.dp).height(111.dp)) {
            CoverImage(
                vm = vm,
                cover = col.cover,
                emoji = col.emoji,
                from = col.from,
                to = col.to,
                orientation = col.orientation,
                modifier = Modifier.fillMaxWidth(),
                emojiSp = 38,
                radius = 18.dp,
                contentScale = if (portrait) ContentScale.Fit else ContentScale.Crop,
                fixedHeight = 111.dp,
            )
            Box(
                Modifier
                    .align(Alignment.Center)
                    .size(40.dp)
                    .clip(CircleShape)
                    .background(Color(0xE6FFFFFF)),
                contentAlignment = Alignment.Center,
            ) {
                PlayerIconGlyph(PlayerIcon.Play, color = InkColor, iconSize = 18.dp)
            }
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text("继续上次的故事", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = SubColor)
            Spacer(Modifier.height(2.dp))
            Text(
                col.title,
                fontSize = 20.sp,
                fontWeight = FontWeight.ExtraBold,
                color = InkColor,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Spacer(Modifier.height(2.dp))
            Text(detail, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = SubColor, maxLines = 1)
            if (!completed && pct > 0) {
                Spacer(Modifier.height(8.dp))
                KidProgress(
                    progress = pct / 100f,
                    modifier = Modifier.fillMaxWidth(),
                    track = Color(0x33FFFFFF),
                    start = BrandBlue,
                    end = BrandBlue,
                    height = 5.dp,
                )
            }
            Spacer(Modifier.height(8.dp))
            Row(
                Modifier
                    .height(36.dp)
                    .clip(RoundedCornerShape(999.dp))
                    .background(Color(0xCCFFFFFF))
                    .padding(horizontal = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                PlayerIconGlyph(PlayerIcon.Play, color = Color(0xFFB4714F), iconSize = 13.dp)
                Spacer(Modifier.width(5.dp))
                Text(
                    if (completed) "再看一遍" else "继续看",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = InkColor,
                )
            }
        }
    }
}

private const val WatchProgressMinSec = 3 // 与 WatchProgress.RESUME_MIN_SEC 一致

/** 首页首屏骨架块（低刺激、静态） */
@Composable
private fun SkeletonBlock(modifier: Modifier = Modifier, radius: androidx.compose.ui.unit.Dp = 24.dp) {
    Box(
        modifier
            .clip(RoundedCornerShape(radius))
            .background(Color(0xFFF4EEE3))
            .border(1.dp, Color(0xFFEDE6D9), RoundedCornerShape(radius))
    )
}
