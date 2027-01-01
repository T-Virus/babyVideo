package com.babyvideo.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupProperties
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.R
import com.babyvideo.app.data.CollectionItem
import com.babyvideo.app.data.Core
import com.babyvideo.app.data.EpisodeItem
import com.babyvideo.app.data.WatchProgress
import com.babyvideo.app.data.episodeRanges
import kotlin.math.roundToInt

/**
 * 合集详情（100% 对齐 Web app/collection/[id]/page.tsx）：
 * 左栏：大封面 + 角标 + 可折叠简介 + 信息胶囊 + 唯一 CTA（继续看/开始看）；
 * 右栏：范围下拉（全部 / 分集区间）+ 2 列分集卡滚动列表。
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

    LaunchedEffect(vm.dailyLocked) {
        if (vm.dailyLocked) onEnd("daily")
    }
    if (vm.dailyLocked) {
        Box(Modifier.fillMaxSize().background(KpPaper))
        return
    }

    if (c == null || !Core.visibleCollection(c, age, zone, paceOnly)) {
        val missing = c == null
        KpRoot { compact ->
            Box(Modifier.fillMaxSize()) {
                KpSubSky(compact)
                Column(Modifier.fillMaxSize()) {
                    KpSubTop(
                        compact = compact,
                        eyebrow = "合集详情",
                        title = if (missing) "找不到这个合集" else "这个合集暂时不能看",
                        onBack = onBack,
                        onOpenParent = onOpenParent,
                    )
                    KpPaperPanel(compact = compact, modifier = Modifier.weight(1f)) {
                        KpEmptyStateCard(
                            compact = compact,
                            title = if (missing) "这个合集不见了" else "现在还不能看哦",
                            desc = if (missing) "可能已被删除或链接有误，回到首页挑一个别的故事吧。"
                            else "请家长在设置里看看生日与慢节奏选项，或者回首页挑一个故事。",
                            cta = "返回首页",
                            onCta = onBack,
                        )
                    }
                }
            }
        }
        return
    }

    val eps = vm.episodesOf(c.id)
    val totalSec = eps.sumOf { it.duration }
    val gate = vm.dailyLocked
    val watch = vm.watchProgress
    val rev = watch.revision()
    val visibleCandidates = eps.filter {
        Core.evaluate(it, c, age, zone, paceOnly, vm.dailyUsedSec, vm.dailyLimitSec, vm.sessionUsedSec, vm.onceLimitSec, gate) != "NotVisible"
    }
    val resume = watch.resumeTarget(c.id, if (visibleCandidates.isNotEmpty()) visibleCandidates else eps)
    val resumeEp = resume?.let { r -> eps.firstOrNull { it.id == r.episodeId && it.file.isNotBlank() && it.playable } }
    val lastPlayed = watch.lastPlayed(c.id, eps)
    val ranges = episodeRanges<EpisodeItem>(eps) { it.no }
    var activeRange by remember(c.id) { mutableStateOf(vm.activeRangeOf(c.id) ?: 0) }
    var menuOpen by remember(c.id) { mutableStateOf(false) }
    var descOpen by remember(c.id) { mutableStateOf(false) }
    val canResume = resume != null && resume.posSec >= WatchProgress.RESUME_MIN_SEC &&
        resumeEp != null && resume.episodeId == resumeEp.id
    val meta = kidCatOfCollection(c.cat)
    val favorited = c.id in vm.favorites
    val targetEp: EpisodeItem? = resumeEp ?: eps.firstOrNull { it.file.isNotBlank() && it.playable } ?: eps.firstOrNull()
    val selRange = activeRange.coerceIn(0, ranges.size)
    val listEps = if (selRange == 0) eps.sortedBy { it.no } else ranges[selRange - 1].items
    val rangeOptions = mutableListOf<Pair<Int, String>>(0 to "全部（共 ${eps.size} 集）")
    ranges.forEachIndexed { i, r -> rangeOptions.add((i + 1) to "第 ${r.label} 集") }
    val currentRangeLabel = (rangeOptions.getOrNull(selRange) ?: rangeOptions[0]).second
    val ctaLabel = if (canResume) "继续看" else "开始看"
    val resumeNote = when {
        lastPlayed != null -> "上次看到第 ${lastPlayed.no} 集" + if (lastPlayed.posSec > 0) " · ${kpFmtDur(lastPlayed.posSec)}" else ""
        eps.isNotEmpty() -> "共 ${eps.size} 集，点一下就开始"
        else -> ""
    }
    val desc = c.desc.ifBlank { "适合宝宝的动画合集" }
    fun canPlayEp(ep: EpisodeItem): Boolean =
        ep.file.isNotBlank() && ep.playable &&
            Core.evaluate(ep, c, age, zone, paceOnly, vm.dailyUsedSec, vm.dailyLimitSec, vm.sessionUsedSec, vm.onceLimitSec, gate) != "NotVisible"
    fun play(ep: EpisodeItem?) {
        if (ep == null) return
        if (!canPlayEp(ep)) {
            kpToast("这一集暂时还不能看")
            return
        }
        vm.selectRange(c.id, selRange)
        if (vm.dailyLocked || vm.remainDailySec <= 0) onEnd("daily") else onPlay(ep.id)
    }

    KpRoot { compact ->
        Box(Modifier.fillMaxSize()) {
            KpSubSky(compact)
            Column(Modifier.fillMaxSize()) {
                KpSubTop(
                    compact = compact,
                    eyebrow = "${meta.name} · 故事时间",
                    title = c.title,
                    onBack = onBack,
                    onOpenParent = onOpenParent,
                    right = {
                        KpRoundButton(
                            compact = compact,
                            onClick = {
                                val was = favorited
                                vm.toggleFavorite(c.id)
                                kpToast(if (was) "已取消收藏" else "已收藏到「我的收藏」")
                            },
                            bg = if (favorited) Brush.verticalGradient(listOf(Color(0xFFFFF5C8), Color(0xFFFFE07A)))
                            else Brush.verticalGradient(listOf(Color(0xFFFFFEF9), Color(0xFFFFF2DD))),
                        ) {
                            KpIcon(
                                if (favorited) KpIconKind.StarOn else KpIconKind.StarOff,
                                if (favorited) Color(0xFFA86112) else KpInk,
                                if (compact) 23.dp else 34.dp,
                            )
                        }
                    },
                )
                KpPaperPanel(compact = compact, modifier = Modifier.weight(1f)) {
                    if (compact) {
                        Column(
                            Modifier.fillMaxSize().padding(start = 16.dp, end = 16.dp, top = 14.dp, bottom = 12.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            ColLeft(
                                vm = vm, c = c, meta = meta, eps = eps, totalSec = totalSec, compact = true,
                                desc = desc, descOpen = descOpen, onToggleDesc = { descOpen = !descOpen },
                                ctaText = if (targetEp != null) resumeNote.ifEmpty { ctaLabel } else "暂时不能看",
                                ctaEnabled = targetEp != null,
                                onCta = { play(targetEp) },
                            )
                            Box(Modifier.fillMaxWidth().weight(1f)) {
                                Column(Modifier.fillMaxSize()) {
                                    RangeHead(
                                        compact = true, label = currentRangeLabel, open = menuOpen,
                                        options = rangeOptions, sel = selRange,
                                        onToggle = { menuOpen = !menuOpen },
                                        onPick = { v ->
                                            activeRange = v
                                            vm.selectRange(c.id, v)
                                            menuOpen = false
                                        },
                                        onDismiss = { menuOpen = false },
                                    )
                                    Column(
                                        Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState())
                                            .padding(bottom = 24.dp)
                                    ) {
                                        QuickGrid(
                                            vm = vm, c = c, meta = meta, eps = listEps, compact = true,
                                            lastPlayedEpId = lastPlayed?.episodeId, rev = rev,
                                            onPick = { ep -> play(ep) },
                                        )
                                    }
                                }
                            }
                        }
                    } else {
                        Row(
                            Modifier.fillMaxSize().padding(start = 44.dp, end = 44.dp, top = 30.dp, bottom = 34.dp),
                            horizontalArrangement = Arrangement.spacedBy(38.dp),
                        ) {
                            ColLeft(
                                vm = vm, c = c, meta = meta, eps = eps, totalSec = totalSec, compact = false,
                                desc = desc, descOpen = descOpen, onToggleDesc = { descOpen = !descOpen },
                                ctaText = if (targetEp != null) resumeNote.ifEmpty { ctaLabel } else "暂时不能看",
                                ctaEnabled = targetEp != null,
                                onCta = { play(targetEp) },
                                modifier = Modifier.width(560.dp),
                            )
                            Column(Modifier.weight(1f).fillMaxHeight()) {
                                RangeHead(
                                    compact = false, label = currentRangeLabel, open = menuOpen,
                                    options = rangeOptions, sel = selRange,
                                    onToggle = { menuOpen = !menuOpen },
                                    onPick = { v ->
                                        activeRange = v
                                        vm.selectRange(c.id, v)
                                        menuOpen = false
                                    },
                                    onDismiss = { menuOpen = false },
                                )
                                Column(
                                    Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState())
                                        .padding(bottom = 22.dp)
                                ) {
                                    QuickGrid(
                                        vm = vm, c = c, meta = meta, eps = listEps, compact = false,
                                        lastPlayedEpId = lastPlayed?.episodeId, rev = rev,
                                        onPick = { ep -> play(ep) },
                                    )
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
private fun KpEmptyStateCard(compact: Boolean, title: String, desc: String, cta: String, onCta: () -> Unit) {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Column(
            Modifier.padding(horizontal = if (compact) 24.dp else 40.dp, vertical = if (compact) 24.dp else 40.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            val art = if (compact) 116.dp else 168.dp
            Box(
                Modifier.size(art).clip(RoundedCornerShape(if (compact) 36.dp else 54.dp)).background(Color(0xFFFFF3D6)),
                contentAlignment = Alignment.Center,
            ) {
                androidx.compose.foundation.Image(
                    painter = androidx.compose.ui.res.painterResource(R.drawable.kid_star), contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.size(if (compact) 86.dp else 132.dp).clip(RoundedCornerShape(if (compact) 24.dp else 36.dp)),
                )
            }
            Spacer(Modifier.height(if (compact) 14.dp else 22.dp))
            Text(title, color = KpInkStrong, fontSize = if (compact) 22.sp else 36.sp, fontWeight = FontWeight(900), textAlign = TextAlign.Center)
            Spacer(Modifier.height(if (compact) 8.dp else 10.dp))
            Text(
                desc, color = KpInkSoft, fontSize = if (compact) 13.5.sp else 21.sp, fontWeight = FontWeight(700),
                lineHeight = if (compact) 21.6.sp else 31.5.sp, textAlign = TextAlign.Center,
                modifier = Modifier.widthIn(max = if (compact) 280.dp else 580.dp),
            )
            Spacer(Modifier.height(if (compact) 18.dp else 24.dp))
            KpCta(text = cta, compact = compact, onClick = onCta)
        }
    }
}

@Composable
private fun ColLeft(
    vm: BabyViewModel,
    c: CollectionItem,
    meta: KidCat,
    eps: List<EpisodeItem>,
    totalSec: Int,
    compact: Boolean,
    desc: String,
    descOpen: Boolean,
    onToggleDesc: () -> Unit,
    ctaText: String,
    ctaEnabled: Boolean,
    onCta: () -> Unit,
    modifier: Modifier = Modifier,
) {
    var descOverflow by remember(c.id, compact) { mutableStateOf(false) }
    Column(modifier) {
        // 大封面
        val heroH = if (compact) 186.dp else 340.dp
        val heroR = if (compact) 26.dp else 40.dp
        Box(
            Modifier.fillMaxWidth().height(heroH)
                .shadow(if (compact) 5.dp else 10.dp, RoundedCornerShape(heroR), clip = false, ambientColor = Color(0x1F785028), spotColor = Color(0x1F785028))
                .clip(RoundedCornerShape(heroR)).background(meta.soft)
        ) {
            KpCover(
                cover = c.cover, fallback = meta.art, modifier = Modifier.fillMaxSize(),
                resolve = { vm.absoluteUrl(it) }, contentScale = ContentScale.Crop,
            )
            Box(
                Modifier.align(Alignment.TopStart)
                    .offset(x = if (compact) 12.dp else 22.dp, y = if (compact) 12.dp else 22.dp)
                    .height(if (compact) 28.dp else 40.dp)
                    .clip(RoundedCornerShape(999.dp)).background(Color(0xEDFFFCF4))
                    .padding(horizontal = if (compact) 10.dp else 16.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    "共 ${eps.size} 集 · ${paceLabel(c.pace)}",
                    color = KpInkStrong,
                    fontSize = if (compact) 11.5.sp else 18.sp,
                    fontWeight = FontWeight(900), maxLines = 1,
                )
            }
        }
        // 简介（两行截断 + 展开/收起）
        Spacer(Modifier.height(if (compact) 10.dp else 18.dp))
        if (descOpen) {
            Column {
                Text(
                    desc, color = KpInkSoft,
                    fontSize = if (compact) 13.5.sp else 21.sp, fontWeight = FontWeight(700),
                    lineHeight = if (compact) 20.9.sp else 32.55.sp,
                    modifier = Modifier.padding(horizontal = if (compact) 2.dp else 4.dp),
                )
                if (descOverflow) {
                    Text(
                        "收起", color = Color(0xFFDD6A45),
                        fontSize = if (compact) 12.sp else 19.sp, fontWeight = FontWeight(900),
                        textDecoration = TextDecoration.Underline,
                        modifier = Modifier.padding(start = if (compact) 6.dp else 10.dp, top = 2.dp)
                            .clickable(
                                interactionSource = remember { MutableInteractionSource() },
                                indication = null, onClick = onToggleDesc,
                            ),
                    )
                }
            }
        } else {
            Row(Modifier.padding(horizontal = if (compact) 2.dp else 4.dp), verticalAlignment = Alignment.Bottom) {
                Text(
                    desc, color = KpInkSoft,
                    fontSize = if (compact) 13.5.sp else 21.sp, fontWeight = FontWeight(700),
                    lineHeight = if (compact) 20.9.sp else 32.55.sp,
                    maxLines = 2, overflow = TextOverflow.Ellipsis,
                    onTextLayout = { res -> descOverflow = res.hasVisualOverflow },
                    modifier = Modifier.weight(1f, fill = false),
                )
                if (descOverflow) {
                    Text(
                        "展开", color = Color(0xFFDD6A45),
                        fontSize = if (compact) 12.sp else 19.sp, fontWeight = FontWeight(900),
                        textDecoration = TextDecoration.Underline,
                        modifier = Modifier.padding(start = if (compact) 4.dp else 6.dp)
                            .clickable(
                                interactionSource = remember { MutableInteractionSource() },
                                indication = null, onClick = onToggleDesc,
                            ),
                    )
                }
            }
        }
        // 信息胶囊
        Spacer(Modifier.height(if (compact) 9.dp else 12.dp))
        Row(
            Modifier.padding(horizontal = if (compact) 0.dp else 2.dp),
            horizontalArrangement = Arrangement.spacedBy(if (compact) 6.dp else 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            val pills = listOf(meta.name, "共 ${eps.size} 集", fmtLong(totalSec))
            pills.forEach { t ->
                Box(
                    Modifier.height(if (compact) 28.dp else 42.dp)
                        .clip(RoundedCornerShape(999.dp)).background(Color(0xFFF2F6EC))
                        .padding(horizontal = if (compact) 10.dp else 18.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        t, color = Color(0xFF556B52),
                        fontSize = if (compact) 11.5.sp else 18.sp, fontWeight = FontWeight(800), maxLines = 1,
                    )
                }
            }
        }
        // 主 CTA
        Spacer(Modifier.height(if (compact) 12.dp else 18.dp))
        KpCta(
            text = ctaText,
            compact = compact,
            fontSize = if (compact) 18 else 27,
            enabled = ctaEnabled,
            showPlay = true,
            textMaxLines = 1,
            modifier = Modifier.fillMaxWidth(),
            onClick = onCta,
        )
    }
}

@Composable
private fun RangeHead(
    compact: Boolean,
    label: String,
    open: Boolean,
    options: List<Pair<Int, String>>,
    sel: Int,
    onToggle: () -> Unit,
    onPick: (Int) -> Unit,
    onDismiss: () -> Unit,
) {
    val trigH = if (compact) 34.dp else 46.dp
    val density = LocalDensity.current
    Box(Modifier.fillMaxWidth()) {
        Row(
            Modifier.fillMaxWidth().padding(
                start = if (compact) 2.dp else 6.dp, end = if (compact) 2.dp else 6.dp,
                top = if (compact) 2.dp else 4.dp, bottom = if (compact) 10.dp else 12.dp,
            ),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                "也可以挑一个故事", color = KpInkStrong,
                fontSize = if (compact) 18.sp else 28.sp, fontWeight = FontWeight(900),
                letterSpacing = (-0.2).sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f),
            )
            Spacer(Modifier.width(8.dp))
            // 范围下拉
            Box {
                Row(
                    Modifier.height(trigH)
                        .shadow(if (compact) 3.dp else 4.dp, RoundedCornerShape(999.dp), clip = false, ambientColor = Color(0x1A785028), spotColor = Color(0x1A785028))
                        .clip(RoundedCornerShape(999.dp))
                        .background(if (open) Color(0xFFFFFDF7) else Color(0xFFFFF8EC))
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null, onClick = onToggle,
                        )
                        .padding(start = if (compact) 13.dp else 20.dp, end = if (compact) 10.dp else 16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        label, color = KpInkStrong,
                        fontSize = if (compact) 12.5.sp else 18.sp, fontWeight = FontWeight(900),
                        maxLines = 1, overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.widthIn(max = if (compact) 130.dp else 210.dp),
                    )
                    Spacer(Modifier.width(if (compact) 6.dp else 10.dp))
                    KpIcon(KpIconKind.ArrowDown, Color(0xFF7B6A3F), if (compact) 10.dp else 14.dp)
                }
                if (open) {
                    // 下拉菜单用 Popup 浮在页面之上：不占布局高度（否则会把下方分集列表挤出屏幕），
                    // 并支持点击外部 / 返回键关闭。
                    val offY = with(density) { (trigH + if (compact) 6.dp else 10.dp).roundToPx() }
                    Popup(
                        alignment = Alignment.TopEnd,
                        offset = IntOffset(0, offY),
                        onDismissRequest = onDismiss,
                        properties = PopupProperties(
                            focusable = true,
                            dismissOnClickOutside = true,
                            dismissOnBackPress = true,
                        ),
                    ) {
                        Column(
                            Modifier
                                .widthIn(min = if (compact) 170.dp else 240.dp, max = if (compact) 200.dp else 340.dp)
                                .shadow(12.dp, RoundedCornerShape(if (compact) 15.dp else 24.dp), clip = false, ambientColor = Color(0x33785028), spotColor = Color(0x33785028))
                                .clip(RoundedCornerShape(if (compact) 15.dp else 24.dp))
                                .background(Brush.verticalGradient(listOf(Color(0xFFFFFDF8), Color(0xFFFFF7EA))))
                                .padding(if (compact) 5.dp else 8.dp),
                            verticalArrangement = Arrangement.spacedBy(if (compact) 2.dp else 4.dp),
                        ) {
                            options.forEach { (value, text) ->
                                val on = sel == value
                                Row(
                                    Modifier.fillMaxWidth().heightIn(min = if (compact) 32.dp else 46.dp)
                                        .clip(RoundedCornerShape(if (compact) 10.dp else 16.dp))
                                        .background(
                                            if (on) Brush.verticalGradient(listOf(Color(0xFFFFE9D2), Color(0xFFFFD7B4)))
                                            else Brush.verticalGradient(listOf(Color(0x00000000), Color(0x00000000)))
                                        )
                                        .clickable(
                                            interactionSource = remember { MutableInteractionSource() },
                                            indication = null,
                                        ) { onPick(value) }
                                        .padding(start = if (compact) 10.dp else 16.dp, end = if (compact) 8.dp else 12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(
                                        text, color = if (on) Color(0xFF6E3415) else KpInkSoft,
                                        fontSize = if (compact) 12.sp else 17.sp,
                                        fontWeight = if (on) FontWeight(900) else FontWeight(800),
                                        maxLines = 1, overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f),
                                    )
                                    Box(
                                        Modifier.size(if (compact) 15.dp else 22.dp).clip(CircleShape)
                                            .background(if (on) Color(0xFFFF9A6E) else Color(0x00000000)),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        if (on) KpIcon(KpIconKind.Check, Color(0xFFFFF9F0), if (compact) 9.dp else 12.dp)
                                    }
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
private fun QuickGrid(
    vm: BabyViewModel,
    c: CollectionItem,
    meta: KidCat,
    eps: List<EpisodeItem>,
    compact: Boolean,
    lastPlayedEpId: String?,
    rev: Long,
    onPick: (EpisodeItem) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(if (compact) 10.dp else 18.dp)) {
        eps.chunked(2).forEach { row ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(if (compact) 10.dp else 18.dp)) {
                row.forEach { ep ->
                    val p = vm.watchProgress.get(ep.id)
                    val flag = when {
                        lastPlayedEpId == ep.id -> "上次看到"
                        vm.watchProgress.isCompleted(p) -> "已看完"
                        else -> null
                    }
                    QuickCard(
                        vm = vm, c = c, meta = meta, ep = ep, flag = flag, compact = compact,
                        modifier = Modifier.weight(1f), onClick = { onPick(ep) },
                    )
                }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun QuickCard(
    vm: BabyViewModel,
    c: CollectionItem,
    meta: KidCat,
    ep: EpisodeItem,
    flag: String?,
    compact: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    val radius = if (compact) 20.dp else 28.dp
    Column(
        modifier
            .shadow(6.dp, RoundedCornerShape(radius), clip = false, ambientColor = Color(0x1F785028), spotColor = Color(0x1F785028))
            .clip(RoundedCornerShape(radius))
            .background(Color(0xFFFFFDF7))
            .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null, onClick = onClick)
            .padding(start = 8.dp, end = 8.dp, top = 8.dp, bottom = 10.dp)
    ) {
        Box(
            Modifier.fillMaxWidth().height(if (compact) 94.dp else 142.dp)
                .clip(RoundedCornerShape(if (compact) 14.dp else 20.dp)).background(meta.soft)
        ) {
            KpCover(
                cover = ep.cover ?: c.cover, fallback = meta.art,
                modifier = Modifier.fillMaxSize(), resolve = { vm.absoluteUrl(it) },
                contentScale = ContentScale.Crop,
            )
            Box(
                Modifier.align(Alignment.TopStart).padding(start = if (compact) 6.dp else 10.dp, top = if (compact) 6.dp else 10.dp)
                    .height(if (compact) 22.dp else 30.dp).clip(RoundedCornerShape(999.dp))
                    .background(Color(0xF0FFFCF4)).padding(horizontal = if (compact) 7.dp else 11.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text("第 ${ep.no} 集", color = KpInkStrong, fontSize = if (compact) 10.sp else 15.sp, fontWeight = FontWeight(900), maxLines = 1)
            }
            if (flag != null) {
                Box(
                    Modifier.align(Alignment.TopEnd).padding(end = if (compact) 6.dp else 10.dp, top = if (compact) 6.dp else 10.dp)
                        .height(if (compact) 22.dp else 30.dp).clip(RoundedCornerShape(999.dp))
                        .background(Color(0xCC4C3018)).padding(horizontal = if (compact) 7.dp else 11.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(flag, color = Color(0xFFFFF6E8), fontSize = if (compact) 10.sp else 14.sp, fontWeight = FontWeight(800), maxLines = 1)
                }
            }
        }
        Spacer(Modifier.height(if (compact) 6.dp else 10.dp))
        Text(
            ep.title, color = KpInkStrong,
            fontSize = if (compact) 13.5.sp else 20.sp, fontWeight = FontWeight(900),
            lineHeight = if (compact) 17.5.sp else 26.sp,
            maxLines = 1, overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(horizontal = if (compact) 4.dp else 6.dp),
        )
        Spacer(Modifier.height(if (compact) 3.dp else 4.dp))
        Text(
            kpFmtDur(ep.duration), color = KpInkMuted,
            fontSize = if (compact) 11.sp else 15.sp, fontWeight = FontWeight(700),
            modifier = Modifier.padding(horizontal = if (compact) 4.dp else 6.dp),
        )
    }
}
