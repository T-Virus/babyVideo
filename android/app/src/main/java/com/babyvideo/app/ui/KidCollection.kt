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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.data.CATEGORIES
import com.babyvideo.app.data.Core
import com.babyvideo.app.data.EpisodeItem
import com.babyvideo.app.data.WatchProgress
import com.babyvideo.app.data.episodeRangeIndex
import com.babyvideo.app.data.episodeRanges
import com.babyvideo.app.data.fmtDuration

/**
 * 合集详情（V2 极简版）：
 * 返回 + 星形收藏 · 竖版大封面 · 标题/简介 · 信息胶囊 · 唯一主 CTA（开始看/继续看）·
 * 近期 3 集图像小卡 · 「看更多故事」打开选集抽屉。
 */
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

    // 与 Web 一致：今日额度用完时合集页直接进入「今天看完啦」提醒
    LaunchedEffect(vm.dailyLocked) {
        if (vm.dailyLocked) onEnd("daily")
    }
    if (vm.dailyLocked) {
        Box(Modifier.fillMaxSize().background(BgColor))
        return
    }

    if (c == null || !Core.visibleCollection(c, age, zone, paceOnly)) {
        Box(Modifier.fillMaxSize().background(BgColor), contentAlignment = Alignment.TopCenter) {
            Column(
                Modifier
                    .widthIn(max = 760.dp)
                    .fillMaxSize()
                    .statusBarsPadding()
                    .navigationBarsPadding()
                    .padding(horizontal = 16.dp)
            ) {
                Spacer(Modifier.height(16.dp))
                VBackButton(onBack = onBack)
                Box(Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.Center) {
                    VEmptyState(
                        icon = "🔒",
                        title = "这个合集现在看不了哦",
                        desc = "换个适合宝宝的动画吧",
                    )
                }
            }
        }
        return
    }

    val eps = vm.episodesOf(c.id)
    val totalSec = eps.sumOf { it.duration }
    val watch = vm.watchProgress
    // 续播只在当前可见 / 可看的分集里挑，避免推荐到年龄或节奏过滤掉的分集
    val visibleEps = eps.filter { Core.visibleEpisode(it, c, age, zone, paceOnly, vm.blockExternalLinks) }
    val resume = watch.resumeTarget(c.id, visibleEps)
    val resumeEp = eps.firstOrNull { it.id == resume?.episodeId }
    val lastPlayed = watch.lastPlayed(c.id, eps)
    val ranges = episodeRanges<EpisodeItem>(eps) { it.no }
    var activeRange by remember(c.id) {
        val saved = vm.activeRangeOf(c.id)
        val initial = saved ?: if (lastPlayed != null && resumeEp != null) {
            val idx = episodeRangeIndex(ranges, resumeEp.no)
            if (idx >= 0) idx + 1 else 0
        } else 0
        mutableStateOf(initial)
    }
    var showSheet by remember(c.id) { mutableStateOf(false) }
    val canResume = resume != null && resume.posSec >= WatchProgress.RESUME_MIN_SEC
    val catNames = c.cat.mapNotNull { id -> CATEGORIES.firstOrNull { it.id == id }?.name }
    val artH = (LocalConfiguration.current.screenHeightDp * 0.27f).coerceIn(190f, 236f).dp
    val quickEps = eps.take(3)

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
            Spacer(Modifier.height(12.dp))
            // 顶栏：返回 + 星形收藏
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                VBackButton(onBack = onBack)
                Spacer(Modifier.weight(1f))
                val favorited = c.id in vm.favorites
                Box(
                    Modifier
                        .size(56.dp)
                        .clip(RoundedCornerShape(20.dp))
                        .background(if (favorited) YellowSoft else CardColor)
                        .then(
                            if (favorited) Modifier
                            else Modifier.border(1.dp, LineColor, RoundedCornerShape(20.dp))
                        )
                        .clickable { vm.toggleFavorite(c.id) },
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        if (favorited) "★" else "☆",
                        fontSize = 26.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (favorited) Color(0xFFB8862B) else MutedColor,
                    )
                }
            }

            Spacer(Modifier.height(10.dp))
            // 大封面：竖版封面用 Fit 完整展示不裁切
            val portrait = c.orientation == "portrait"
            CoverImage(
                vm = vm,
                cover = c.cover,
                emoji = c.emoji,
                from = c.from,
                to = c.to,
                orientation = c.orientation,
                modifier = Modifier.fillMaxWidth(),
                emojiSp = 64,
                radius = 26.dp,
                contentScale = if (portrait) ContentScale.Fit else ContentScale.Crop,
                fixedHeight = artH,
            )

            Spacer(Modifier.height(14.dp))
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(
                    c.title,
                    fontSize = 24.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = InkColor,
                    textAlign = TextAlign.Center,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    c.desc.ifBlank { "陪宝宝一起看这个合集吧。" },
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Medium,
                    color = SubColor,
                    textAlign = TextAlign.Center,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Spacer(Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    catNames.forEach { name -> VPill(name) }
                    VPill("共 ${eps.size} 集")
                    if (totalSec > 0) VPill(fmtDuration(totalSec))
                }
            }

            Spacer(Modifier.height(16.dp))
            // 唯一主 CTA：开始看 / 继续看
            VCtaButton(
                text = when {
                    resumeEp == null -> "暂时不能看"
                    canResume -> "▶  继续看"
                    else -> "▶  开始看"
                },
                modifier = Modifier.fillMaxWidth(),
                enabled = resumeEp != null,
                onClick = {
                    val target = resumeEp
                    if (target != null) onPlay(target.id)
                },
            )
            if (lastPlayed != null) {
                Spacer(Modifier.height(10.dp))
                Text(
                    "上次看到第 ${lastPlayed.no} 集" +
                        if (lastPlayed.posSec > 0) " · ${fmtDuration(lastPlayed.posSec)}" else "",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    color = SubColor,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth(),
                )
            }

            Spacer(Modifier.height(20.dp))
            if (eps.isEmpty()) {
                VEmptyState(
                    icon = "📼",
                    title = "还没有分集",
                    desc = "请前往管理后台添加分集并绑定视频。",
                )
            } else {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text("也可以挑一个故事", fontSize = 17.sp, fontWeight = FontWeight.ExtraBold, color = InkColor, modifier = Modifier.weight(1f))
                    Text("点图片播放", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = MutedColor)
                }
                Spacer(Modifier.height(10.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                    quickEps.forEach { ep ->
                        QuickEpisodeCard(
                            vm = vm,
                            c = c,
                            ep = ep,
                            playable = Core.visibleEpisode(ep, c, age, zone, paceOnly, vm.blockExternalLinks),
                            modifier = Modifier.weight(1f),
                            onClick = {
                                if (vm.dailyLocked || vm.remainDailySec <= 0) onEnd("daily") else onPlay(ep.id)
                            },
                        )
                    }
                    repeat(3 - quickEps.size) { Spacer(Modifier.weight(1f)) }
                }
                Spacer(Modifier.height(12.dp))
                VOutlineButton(
                    text = "看更多故事（共 ${eps.size} 集） ↓",
                    onClick = { showSheet = true },
                )
            }
            Spacer(Modifier.height(26.dp))
        }
    }

    if (showSheet) {
        KidEpisodeSheet(
            vm = vm,
            collection = c,
            episodes = eps,
            currentEpisodeId = resumeEp?.id,
            initialRange = activeRange,
            onRangeChange = { idx ->
                activeRange = idx
                vm.selectRange(c.id, idx)
            },
            onClose = { showSheet = false },
            onPick = { ep ->
                showSheet = false
                if (vm.dailyLocked || vm.remainDailySec <= 0) onEnd("daily") else onPlay(ep.id)
            },
        )
    }
}

@Composable
private fun QuickEpisodeCard(
    vm: BabyViewModel,
    c: com.babyvideo.app.data.CollectionItem,
    ep: EpisodeItem,
    playable: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    val orientation = ep.orientation ?: c.orientation
    Column(
        modifier
            .alpha(if (playable) 1f else 0.6f)
            .clip(RoundedCornerShape(18.dp))
            .background(CardColor)
            .clickable(enabled = playable) { onClick() }
            .padding(top = 8.dp, bottom = 10.dp, start = 7.dp, end = 7.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        CoverImage(
            vm = vm,
            cover = ep.cover ?: c.cover,
            emoji = ep.emoji ?: c.emoji,
            from = ep.from ?: c.from,
            to = ep.to ?: c.to,
            orientation = orientation,
            modifier = Modifier.fillMaxWidth(),
            emojiSp = 32,
            radius = 13.dp,
            contentScale = if (orientation == "portrait") ContentScale.Fit else ContentScale.Crop,
            fixedHeight = 68.dp,
            fallbackCover = c.cover,
        )
        Spacer(Modifier.height(7.dp))
        Text(
            ep.title,
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            color = InkColor,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(2.dp))
        Text("第 ${ep.no} 集", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = MutedColor)
    }
}
