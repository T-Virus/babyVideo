package com.babyvideo.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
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
import com.babyvideo.app.R
import com.babyvideo.app.data.CollectionItem
import com.babyvideo.app.data.Core
import com.babyvideo.app.data.EpisodeItem
import com.babyvideo.app.data.WatchProgress
import com.babyvideo.app.data.episodeRangeIndex
import com.babyvideo.app.data.episodeRanges
import com.babyvideo.app.data.fmtDuration

/**
 * 合集详情（V3 原型主题）：
 * 天空头部（返回 + 标题 + 星标收藏 + 家长入口）+ 圆角纸面：
 * 竖版大封面（带「共 N 集 · 节奏」角标）· 简介 · 信息胶囊 · 唯一主 CTA（开始看/继续看）·
 * 上次看到提示 · 2×2 快捷分集卡 · 「看更多故事」打开选集抽屉。
 */
@Composable
fun CollectionScreen(
    vm: BabyViewModel,
    collectionId: String,
    onBack: () -> Unit,
    onPlay: (String) -> Unit,
    onEnd: (String) -> Unit,
    onOpenParent: (() -> Unit)? = null,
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
        Box(Modifier.fillMaxSize().background(KdSkyMid))
        return
    }

    if (c == null || !Core.visibleCollection(c, age, zone, paceOnly)) {
        KdSubScaffold(
            eyebrow = "故事时间",
            title = "这个合集暂时不能看",
            onBack = onBack,
            onOpenParent = onOpenParent,
        ) {
            KdStateCard(
                art = R.drawable.kid_moon,
                title = "这个合集现在看不了哦",
                desc = "换个适合宝宝的动画吧。",
                actions = listOf(
                    "返回首页" to onBack,
                    "家长设置" to { onOpenParent?.invoke() },
                ),
            )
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
    val meta = kidCatOfCollection(c.cat)
    val artH = (LocalConfiguration.current.screenHeightDp * 0.27f).coerceIn(190f, 236f).dp
    val quickEps = eps.take(4)
    val favorited = c.id in vm.favorites

    KdSubScaffold(
        eyebrow = "${meta.name} · 故事时间",
        title = c.title,
        onBack = onBack,
        onOpenParent = onOpenParent,
        trailingExtra = {
            KdRoundButton(
                onClick = { vm.toggleFavorite(c.id) },
                starOn = favorited,
            ) {
                KdGlyphIcon(
                    glyph = KdGlyph.Star,
                    color = if (favorited) Color(0xFFB8862B) else KdInkSoft,
                    size = 20.dp,
                    filled = favorited,
                )
            }
        },
    ) {
        // 大封面
        val portrait = c.orientation == "portrait"
        Box(
            Modifier
                .fillMaxWidth()
                .height(artH)
                .clip(RoundedCornerShape(28.dp))
                .background(meta.soft)
        ) {
            CoverImage(
                vm = vm,
                cover = c.cover,
                emoji = c.emoji,
                from = c.from,
                to = c.to,
                orientation = c.orientation,
                modifier = Modifier.fillMaxWidth(),
                emojiSp = 64,
                radius = 28.dp,
                contentScale = if (portrait) ContentScale.Fit else ContentScale.Crop,
                fixedHeight = artH,
            )
            Box(
                Modifier
                    .align(Alignment.BottomEnd)
                    .padding(10.dp)
                    .height(26.dp)
                    .clip(RoundedCornerShape(999.dp))
                    .background(Color(0xE6FFFDF7))
                    .padding(horizontal = 10.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    "共 ${eps.size} 集 · ${paceLabel(c.pace)}",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = KdInkSoft,
                    maxLines = 1,
                )
            }
        }

        Spacer(Modifier.height(12.dp))
        Text(
            c.desc.ifBlank { "陪宝宝一起看这个合集吧。" },
            fontSize = 13.5.sp,
            fontWeight = FontWeight.Medium,
            color = KdInkSoft,
            textAlign = TextAlign.Center,
            lineHeight = 20.sp,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.fillMaxWidth().padding(horizontal = 6.dp),
        )
        Spacer(Modifier.height(10.dp))
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            KdPill(meta.name, bg = meta.soft, color = meta.ink)
            Spacer(Modifier.width(8.dp))
            KdPill("共 ${eps.size} 集")
            if (totalSec > 0) {
                Spacer(Modifier.width(8.dp))
                KdPill(fmtDuration(totalSec))
            }
        }

        Spacer(Modifier.height(16.dp))
        // 唯一主 CTA：开始看 / 继续看
        KdCtaButton(
            text = when {
                resumeEp == null -> "暂时不能看"
                canResume -> "继续看"
                else -> "开始看"
            },
            enabled = resumeEp != null,
            height = 56.dp,
            onClick = {
                val target = resumeEp
                if (target != null) onPlay(target.id)
            },
        )
        Spacer(Modifier.height(10.dp))
        Text(
            if (lastPlayed != null) {
                "上次看到第 ${lastPlayed.no} 集" +
                    if (lastPlayed.posSec > 0) " · ${fmtDuration(lastPlayed.posSec)}" else ""
            } else {
                "共 ${eps.size} 集，点一下就开始"
            },
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            color = KdInkMuted,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth(),
        )

        Spacer(Modifier.height(18.dp))
        if (eps.isEmpty()) {
            KdStateCard(
                art = R.drawable.kid_book,
                title = "还没有分集",
                desc = "请前往管理后台添加分集并绑定视频。",
            )
        } else {
            KdSecHead(title = "也可以挑一个故事", trailing = "点图片就能看")
            Spacer(Modifier.height(10.dp))
            quickEps.chunked(2).forEach { rowEps ->
                Row(
                    Modifier.fillMaxWidth().padding(bottom = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    rowEps.forEach { ep ->
                        val entry = watch.get(ep.id)
                        val flag = when {
                            lastPlayed?.episodeId == ep.id -> "上次看到"
                            watch.isCompleted(entry) -> "已看完"
                            else -> null
                        }
                        QuickEpisodeCard(
                            vm = vm,
                            c = c,
                            ep = ep,
                            playable = Core.visibleEpisode(ep, c, age, zone, paceOnly, vm.blockExternalLinks),
                            flag = flag,
                            modifier = Modifier.weight(1f),
                            onClick = {
                                if (vm.dailyLocked || vm.remainDailySec <= 0) onEnd("daily") else onPlay(ep.id)
                            },
                        )
                    }
                    if (rowEps.size == 1) Spacer(Modifier.weight(1f))
                }
            }
            Spacer(Modifier.height(4.dp))
            KdClayBox(
                modifier = Modifier.fillMaxWidth().height(52.dp),
                shape = RoundedCornerShape(18.dp),
                edge = KdEdgeSoft,
                edgeSize = 4.dp,
                gradient = listOf(Color(0xFFFFFEF9), Color(0xFFFFF2DD)),
                onClick = { showSheet = true },
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        "看更多故事（共 ${eps.size} 集）",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = KdInkStrong,
                    )
                    Spacer(Modifier.width(8.dp))
                    Box(
                        Modifier.size(26.dp).clip(RoundedCornerShape(999.dp)).background(Color(0xFFFFF3DD)),
                        contentAlignment = Alignment.Center,
                    ) {
                        KdGlyphIcon(KdGlyph.ArrowDown, color = KdInkStrong, size = 12.dp)
                    }
                }
            }
            Spacer(Modifier.height(12.dp))
            Text(
                "每个故事都按宝宝的年龄和节奏挑选过",
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                color = KdInkMuted,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth(),
            )
        }
        Spacer(Modifier.height(8.dp))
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
    c: CollectionItem,
    ep: EpisodeItem,
    playable: Boolean,
    flag: String?,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    val orientation = ep.orientation ?: c.orientation
    KdClayBox(
        modifier = modifier.alpha(if (playable) 1f else 0.6f).height(156.dp),
        shape = RoundedCornerShape(20.dp),
        edge = KdEdgeSoft,
        edgeSize = 4.dp,
        gradient = listOf(Color(0xFFFFFDF8), Color(0xFFFFF1DC)),
        onClick = if (playable) onClick else null,
        enabled = playable,
    ) {
        Column(
            Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Box(Modifier.fillMaxWidth().height(76.dp)) {
                CoverImage(
                    vm = vm,
                    cover = ep.cover ?: c.cover,
                    emoji = ep.emoji ?: c.emoji,
                    from = ep.from ?: c.from,
                    to = ep.to ?: c.to,
                    orientation = orientation,
                    modifier = Modifier.fillMaxWidth(),
                    emojiSp = 30,
                    radius = 14.dp,
                    contentScale = if (orientation == "portrait") ContentScale.Fit else ContentScale.Crop,
                    fixedHeight = 76.dp,
                    fallbackCover = c.cover,
                )
                Box(
                    Modifier
                        .align(Alignment.TopStart)
                        .padding(4.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(Color(0xF0FFFCF4))
                        .padding(horizontal = 6.dp, vertical = 2.dp)
                ) {
                    Text("第 ${ep.no} 集", fontSize = 9.5.sp, fontWeight = FontWeight.ExtraBold, color = KdInkStrong, maxLines = 1)
                }
                if (flag != null) {
                    Box(
                        Modifier
                            .align(Alignment.BottomEnd)
                            .padding(4.dp)
                            .clip(RoundedCornerShape(999.dp))
                            .background(KdCoral)
                            .padding(horizontal = 6.dp, vertical = 2.dp)
                    ) {
                        Text(flag, fontSize = 9.sp, fontWeight = FontWeight.ExtraBold, color = Color(0xFFFFFDF7), maxLines = 1)
                    }
                }
            }
            Spacer(Modifier.height(6.dp))
            Text(
                ep.title,
                fontSize = 12.5.sp,
                fontWeight = FontWeight.ExtraBold,
                color = KdInkStrong,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                textAlign = TextAlign.Center,
            )
            Spacer(Modifier.height(2.dp))
            Text(fmtDuration(ep.duration), fontSize = 10.5.sp, fontWeight = FontWeight.SemiBold, color = KdInkMuted)
        }
    }
}
