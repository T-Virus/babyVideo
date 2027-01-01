package com.babyvideo.app.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredHeight
import androidx.compose.foundation.layout.size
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
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.R
import com.babyvideo.app.data.CollectionItem
import com.babyvideo.app.data.Core
import com.babyvideo.app.data.EpisodeItem
import com.babyvideo.app.data.WatchProgress
import kotlin.math.roundToInt

/**
 * 分类 / 我的收藏（严格对齐 Web components/kid-proto/category-screen.tsx）：
 * 天空头（返回 + 眉标/标题 + 家长）+ 纸面面板（分类头图 + 合集卡网格；收藏页用紧凑卡片）。
 */
@Composable
fun CategoriesScreen(
    onBack: () -> Unit,
    onOpenCategory: (String) -> Unit,
    onOpenFavorites: () -> Unit = {},
    onOpenParent: (() -> Unit)? = null,
) {
    KpRoot { compact ->
        Box(Modifier.fillMaxSize()) {
            KpSubSky(compact)
            Column(Modifier.fillMaxSize()) {
                KpSubTop(
                    compact = compact,
                    eyebrow = "全部动画",
                    title = "想看哪一种？",
                    onBack = onBack,
                    onOpenParent = onOpenParent,
                )
                KpPaperPanel(compact = compact, modifier = Modifier.weight(1f)) {
                    val padH = if (compact) 16.dp else 40.dp
                    val gap = if (compact) 10.dp else 20.dp
                    val cols = if (compact) 2 else 4
                    Column(
                        Modifier.fillMaxSize().verticalScroll(rememberScrollState())
                            .padding(start = padH, end = padH, top = if (compact) 14.dp else 28.dp, bottom = 26.dp),
                        verticalArrangement = Arrangement.spacedBy(gap),
                    ) {
                        KID_CAT_ORDER.chunked(cols).forEach { rowIds ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(gap)) {
                                rowIds.forEach { id ->
                                    val cat = kidCat(id)
                                    Column(
                                        Modifier.weight(1f).aspectRatio(if (compact) 1.24f else 1.1f)
                                            .clip(RoundedCornerShape(if (compact) 26.dp else 38.dp))
                                            .background(Brush.verticalGradient(listOf(cat.c1, cat.c2)))
                                            .clickable(
                                                interactionSource = remember { MutableInteractionSource() },
                                                indication = null,
                                            ) {
                                                if (id == "favorites") onOpenFavorites() else onOpenCategory(id)
                                            },
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                    ) {
                                        Image(
                                            painter = painterResource(cat.art), contentDescription = null,
                                            contentScale = ContentScale.Crop,
                                            modifier = Modifier.weight(1f).fillMaxWidth().padding(if (compact) 8.dp else 16.dp)
                                                .clip(RoundedCornerShape(if (compact) 18.dp else 28.dp)),
                                        )
                                        Text(
                                            cat.name,
                                            color = cat.ink,
                                            fontSize = if (compact) 16.sp else 30.sp,
                                            fontWeight = FontWeight(900),
                                            modifier = Modifier.padding(bottom = if (compact) 12.dp else 22.dp),
                                        )
                                    }
                                }
                                repeat(cols - rowIds.size) { Spacer(Modifier.weight(1f)) }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun CategoryScreen(
    vm: BabyViewModel,
    categoryId: String,
    onBack: () -> Unit,
    onOpenCollection: (String) -> Unit,
    onEnd: (String) -> Unit,
    onOpenParent: (() -> Unit)? = null,
) {
    val meta = KID_CATS[categoryId]
    if (meta == null) {
        KpRoot { compact ->
            Box(Modifier.fillMaxSize()) {
                KpSubSky(compact)
                Column(Modifier.fillMaxSize()) {
                    KpSubTop(compact = compact, eyebrow = "动画分类", title = "找不到这个分类", onBack = onBack, onOpenParent = onOpenParent)
                    KpPaperPanel(compact = compact, modifier = Modifier.weight(1f)) {
                        KpCatEmptyBody(
                            compact = compact, title = "找不到这个分类",
                            desc = "回到首页，点一个喜欢的图案吧。", onCta = onBack,
                        )
                    }
                }
            }
        }
        return
    }
    val age = vm.age
    val zone = vm.zone
    val paceOnly = vm.paceOnly
    val list = vm.collections.filter { it.cat.contains(categoryId) && Core.visibleCollection(it, age, zone, paceOnly) }
    val loading = vm.loading && vm.collections.isEmpty()
    KpCatScreen(
        vm = vm, meta = meta, list = list, isFav = false, loading = loading,
        onBack = onBack, onBackHome = onBack, onOpenCollection = onOpenCollection, onOpenParent = onOpenParent,
    )
}

@Composable
fun FavoritesScreen(
    vm: BabyViewModel,
    onBack: () -> Unit,
    onOpenCollection: (String) -> Unit,
    onEnd: (String) -> Unit,
    onOpenParent: (() -> Unit)? = null,
) {
    val age = vm.age
    val zone = vm.zone
    val paceOnly = vm.paceOnly
    val visible = vm.collections.filter { Core.visibleCollection(it, age, zone, paceOnly) }
    val list: List<CollectionItem> = vm.favorites.mapNotNull { id -> visible.firstOrNull { it.id == id } }
    val loading = vm.loading && vm.collections.isEmpty()
    KpCatScreen(
        vm = vm, meta = kidCat("favorites"), list = list, isFav = true, loading = loading,
        onBack = onBack, onBackHome = onBack, onOpenCollection = onOpenCollection, onOpenParent = onOpenParent,
    )
}

@Composable
private fun KpCatScreen(
    vm: BabyViewModel,
    meta: KidCat,
    list: List<CollectionItem>,
    isFav: Boolean,
    loading: Boolean,
    onBack: () -> Unit,
    onBackHome: () -> Unit,
    onOpenCollection: (String) -> Unit,
    onOpenParent: (() -> Unit)?,
) {
    val rev = vm.watchProgress.revision()
    KpRoot { compact ->
        Box(Modifier.fillMaxSize()) {
            KpSubSky(compact)
            Column(Modifier.fillMaxSize()) {
                KpSubTop(
                    compact = compact,
                    eyebrow = "${if (isFav) "收藏" else "分类"} · ${list.size} 个故事",
                    title = meta.name,
                    onBack = onBack,
                    onOpenParent = onOpenParent,
                )
                KpPaperPanel(compact = compact, modifier = Modifier.weight(1f)) {
                    when {
                        loading -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            Text(
                                "正在准备故事…",
                                color = KpInkStrong,
                                fontSize = if (compact) 22.sp else 36.sp,
                                fontWeight = FontWeight(900),
                            )
                        }
                        list.isEmpty() -> KpCatEmptyBody(
                            compact = compact,
                            title = if (isFav) "还没有喜欢的故事" else "这里还没有合适的故事",
                            desc = if (isFav) "点开喜欢的动画，按一下星星就能收藏啦。"
                            else "可以换一个分类看看，或请家长在设置里调整生日与节奏选项。",
                            onCta = onBackHome,
                        )
                        compact -> Column(Modifier.fillMaxSize().padding(start = 16.dp, end = 16.dp, top = 14.dp)) {
                            KpCatHero(meta, isFav, list.size, compact = true)
                            Column(
                                Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState())
                                    .padding(bottom = 26.dp)
                            ) {
                                Spacer(Modifier.height(14.dp))
                                list.chunked(2).forEach { row ->
                                    Row(
                                        Modifier.fillMaxWidth().padding(bottom = 12.dp),
                                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                                    ) {
                                        row.forEach { c ->
                                            KpLibCard(
                                                vm = vm, c = c, isFav = isFav, phone = true,
                                                modifier = Modifier.weight(1f), rev = rev,
                                                onClick = { onOpenCollection(c.id) },
                                            )
                                        }
                                        if (row.size == 1) Spacer(Modifier.weight(1f))
                                    }
                                }
                            }
                        }
                        else -> Column(Modifier.fillMaxSize().padding(start = 40.dp, end = 40.dp, top = 28.dp, bottom = 26.dp)) {
                            KpCatHero(meta, isFav, list.size, compact = false)
                            Column(
                                Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState())
                                    .padding(bottom = 4.dp)
                            ) {
                                Spacer(Modifier.height(20.dp))
                                list.chunked(4).forEach { row ->
                                    Row(
                                        Modifier.fillMaxWidth().padding(bottom = 20.dp),
                                        horizontalArrangement = Arrangement.spacedBy(20.dp),
                                    ) {
                                        row.forEach { c ->
                                            KpLibCard(
                                                vm = vm, c = c, isFav = isFav, phone = false,
                                                modifier = Modifier.weight(1f), rev = rev,
                                                onClick = { onOpenCollection(c.id) },
                                            )
                                        }
                                        repeat(4 - row.size) { Spacer(Modifier.weight(1f)) }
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
private fun KpCatEmptyBody(compact: Boolean, title: String, desc: String, onCta: () -> Unit) {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Column(
            Modifier.padding(start = if (compact) 24.dp else 40.dp, end = if (compact) 24.dp else 40.dp, bottom = if (compact) 32.dp else 40.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            val art = if (compact) 116.dp else 168.dp
            Box(
                Modifier.size(art).clip(RoundedCornerShape(if (compact) 36.dp else 54.dp)).background(Color(0xFFFFF3D6)),
                contentAlignment = Alignment.Center,
            ) {
                Image(
                    painter = painterResource(R.drawable.kid_star), contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.size(if (compact) 86.dp else 132.dp)
                        .clip(RoundedCornerShape(if (compact) 24.dp else 36.dp)),
                )
            }
            Spacer(Modifier.height(if (compact) 14.dp else 22.dp))
            Text(title, color = KpInkStrong, fontSize = if (compact) 22.sp else 36.sp, fontWeight = FontWeight(900), textAlign = TextAlign.Center)
            Spacer(Modifier.height(if (compact) 8.dp else 10.dp))
            Text(
                desc, color = KpInkSoft,
                fontSize = if (compact) 13.5.sp else 21.sp,
                fontWeight = FontWeight(700),
                lineHeight = if (compact) 21.6.sp else 31.5.sp,
                textAlign = TextAlign.Center,
                modifier = Modifier.widthIn(max = if (compact) 280.dp else 560.dp),
            )
            Spacer(Modifier.height(if (compact) 18.dp else 24.dp))
            KpCta(text = "去挑一个故事", compact = compact, onClick = onCta)
        }
    }
}

@Composable
private fun KpCatHero(meta: KidCat, isFav: Boolean, count: Int, compact: Boolean) {
    val h = if (compact) 74.dp else 96.dp
    val shape = RoundedCornerShape(if (compact) 22.dp else 30.dp)
    Row(
        Modifier.fillMaxWidth().height(h).clip(shape).background(meta.soft)
            .padding(horizontal = if (compact) 12.dp else 24.dp, vertical = if (compact) 10.dp else 0.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val artSize = if (compact) 54.dp else 78.dp
        Box(
            Modifier.size(artSize).shadow(if (compact) 5.dp else 8.dp, RoundedCornerShape(if (compact) 18.dp else 24.dp), clip = false, ambientColor = Color(0x24905A1E), spotColor = Color(0x24905A1E))
                .clip(RoundedCornerShape(if (compact) 18.dp else 24.dp)).background(Color.White)
        ) {
            Image(
                painter = painterResource(meta.art), contentDescription = null,
                contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize(),
            )
        }
        Spacer(Modifier.width(if (compact) 11.dp else 20.dp))
        Column(Modifier.weight(1f)) {
            Text(
                meta.tagline, color = KpInkStrong,
                fontSize = if (compact) 16.sp else 27.sp,
                fontWeight = FontWeight(900),
                letterSpacing = (-0.2).sp,
                maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
            Spacer(Modifier.height(if (compact) 3.dp else 4.dp))
            Text(
                meta.sub, color = KpInkSoft,
                fontSize = if (compact) 12.sp else 17.sp,
                fontWeight = FontWeight(700),
                maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
        }
        Spacer(Modifier.width(8.dp))
        Box(
            Modifier.height(if (compact) 32.dp else 48.dp).clip(RoundedCornerShape(999.dp)).background(Color(0xCCFFFDF7))
                .padding(horizontal = if (compact) 10.dp else 20.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                if (isFav) "喜欢的故事都在这里" else "共 $count 个故事",
                color = KpInkSoft,
                fontSize = if (compact) 11.sp else 18.sp,
                fontWeight = FontWeight(800),
                maxLines = 1,
            )
        }
    }
}

private data class LibResume(val epNo: Int, val pct: Int)

private fun watchResume(watch: WatchProgress, cid: String, eps: List<EpisodeItem>): LibResume? {
    val target = watch.resumeTarget(cid, eps) ?: return null
    val ep = eps.firstOrNull { it.id == target.episodeId } ?: return null
    val p = watch.get(ep.id)
    val dur = if (p != null && p.durationSec > 0) p.durationSec else ep.duration
    val pct = if (dur > 0) ((target.posSec.toDouble() / dur) * 100).roundToInt().coerceIn(1, 99) else 0
    return LibResume(ep.no, pct)
}

private data class LibMetrics(
    val radius: Dp, val fixedH: Dp,
    val artMargin: Dp, val artH: Dp, val artRadius: Dp,
    val badgeTop: Dp, val badgeLeft: Dp, val badgeH: Dp, val badgePad: Dp, val badgeFs: Int,
    val pillOverlap: Dp, val pillH: Dp, val pillMin: Float, val pillMax: Float, val pillPad: Dp, val pillFs: Int,
    val showDesc: Boolean,
    val metaTop: Dp, val metaEnd: Dp, val metaBottom: Dp, val metaStart: Dp, val metaFs: Int,
    val arrow: Dp, val arrowIcon: Dp,
    val progressH: Dp, val showProgress: Boolean,
    val progressTopPad: Dp, val progressHPad: Dp, val progressBottomPad: Dp,
)

private fun libMetrics(phone: Boolean, isFav: Boolean): LibMetrics = when {
    phone && isFav -> LibMetrics(
        radius = 24.dp, fixedH = 0.dp,
        artMargin = 9.dp, artH = 104.dp, artRadius = 18.dp,
        badgeTop = 16.dp, badgeLeft = 16.dp, badgeH = 24.dp, badgePad = 8.dp, badgeFs = 10,
        pillOverlap = 19.dp, pillH = 34.dp, pillMin = 0.84f, pillMax = 0.88f, pillPad = 9.dp, pillFs = 14,
        showDesc = false,
        metaTop = 8.dp, metaEnd = 10.dp, metaBottom = 11.dp, metaStart = 10.dp, metaFs = 11,
        arrow = 28.dp, arrowIcon = 14.dp,
        progressH = 5.dp, showProgress = true, progressTopPad = 0.dp, progressHPad = 12.dp, progressBottomPad = 8.dp,
    )
    phone -> LibMetrics(
        radius = 26.dp, fixedH = 0.dp,
        artMargin = 10.dp, artH = 116.dp, artRadius = 20.dp,
        badgeTop = 18.dp, badgeLeft = 18.dp, badgeH = 26.dp, badgePad = 9.dp, badgeFs = 11,
        pillOverlap = 22.dp, pillH = 38.dp, pillMin = 0.82f, pillMax = 0.90f, pillPad = 10.dp, pillFs = 17,
        showDesc = false,
        metaTop = 9.dp, metaEnd = 11.dp, metaBottom = 12.dp, metaStart = 11.dp, metaFs = 11,
        arrow = 30.dp, arrowIcon = 14.dp,
        progressH = 5.dp, showProgress = false, progressTopPad = 0.dp, progressHPad = 12.dp, progressBottomPad = 8.dp,
    )
    isFav -> LibMetrics(
        radius = 34.dp, fixedH = 296.dp,
        artMargin = 12.dp, artH = 140.dp, artRadius = 26.dp,
        badgeTop = 22.dp, badgeLeft = 22.dp, badgeH = 30.dp, badgePad = 11.dp, badgeFs = 14,
        pillOverlap = 24.dp, pillH = 48.dp, pillMin = 0.80f, pillMax = 0.88f, pillPad = 16.dp, pillFs = 24,
        showDesc = false,
        metaTop = 10.dp, metaEnd = 14.dp, metaBottom = 16.dp, metaStart = 18.dp, metaFs = 15,
        arrow = 40.dp, arrowIcon = 22.dp,
        progressH = 8.dp, showProgress = true, progressTopPad = 0.dp, progressHPad = 18.dp, progressBottomPad = 12.dp,
    )
    else -> LibMetrics(
        radius = 38.dp, fixedH = 500.dp,
        artMargin = 14.dp, artH = 250.dp, artRadius = 30.dp,
        badgeTop = 26.dp, badgeLeft = 26.dp, badgeH = 36.dp, badgePad = 14.dp, badgeFs = 16,
        pillOverlap = 32.dp, pillH = 64.dp, pillMin = 0.78f, pillMax = 0.88f, pillPad = 22.dp, pillFs = 30,
        showDesc = true,
        metaTop = 12.dp, metaEnd = 18.dp, metaBottom = 20.dp, metaStart = 24.dp, metaFs = 18,
        arrow = 52.dp, arrowIcon = 22.dp,
        progressH = 8.dp, showProgress = false, progressTopPad = 0.dp, progressHPad = 18.dp, progressBottomPad = 0.dp,
    )
}

@Composable
private fun KpLibCard(
    vm: BabyViewModel,
    c: CollectionItem,
    isFav: Boolean,
    phone: Boolean,
    modifier: Modifier = Modifier,
    rev: Long = 0L,
    onClick: () -> Unit,
) {
    val cm = kidCatOfCollection(c.cat)
    val eps: List<EpisodeItem> = vm.episodesOf(c.id)
    val age = vm.age
    val zone = vm.zone
    val paceOnly = vm.paceOnly
    val rs = remember(rev, c.id, eps) {
        if (eps.isEmpty()) return@remember null
        val target = vm.watchProgress.resumeTarget(c.id, eps)
        if (target == null) return@remember null
        val ep = eps.firstOrNull { it.id == target.episodeId } ?: return@remember null
        val p = vm.watchProgress.get(ep.id)
        val dur = if (p != null && p.durationSec > 0) p.durationSec else ep.duration
        val pct = if (dur > 0) ((target.posSec.toDouble() / dur) * 100).roundToInt().coerceIn(1, 99) else 0
        LibResume(ep.no, pct)
    }
    val badge = if (isFav) {
        if (rs != null) "看到 ${rs.pct}%" else "共 ${eps.size} 集"
    } else {
        if (rs != null) "上次看到第 ${rs.epNo} 集" else "共 ${eps.size} 集"
    }
    val t = libMetrics(phone, isFav)
    val shape = RoundedCornerShape(t.radius)
    BoxWithConstraints(
        modifier
            .then(if (phone) Modifier else Modifier.height(t.fixedH))
            .shadow(6.dp, shape, clip = false, ambientColor = Color(0x24645023), spotColor = Color(0x24645023))
            .clip(shape)
            .background(Brush.verticalGradient(listOf(cm.c1, cm.c2)))
            .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null, onClick = onClick)
    ) {
        val cardW = maxWidth
        Column(Modifier.fillMaxWidth().then(if (phone) Modifier else Modifier.fillMaxHeight())) {
            // 封面
            Box(
                Modifier.fillMaxWidth().padding(start = t.artMargin, end = t.artMargin, top = t.artMargin)
                    .height(t.artH).clip(RoundedCornerShape(t.artRadius)).background(Color(0x47FFFFFF))
            ) {
                KpCover(
                    cover = c.cover, fallback = cm.art,
                    modifier = Modifier.fillMaxSize(), resolve = { vm.absoluteUrl(it) },
                    contentScale = ContentScale.Crop,
                )
            }
            // 标题胶囊：负 margin 上移 overlap
            // 注意：容器只有 pillH - overlap 高，子项必须用 requiredHeight 才能保持完整高度，
            // 否则会被父约束压扁成一条（真机上胶囊文字被裁切）。
            Box(Modifier.fillMaxWidth().height(t.pillH - t.pillOverlap), contentAlignment = Alignment.TopCenter) {
                Box(
                    Modifier
                        .offset(y = -t.pillOverlap)
                        .requiredHeight(t.pillH)
                        .widthIn(min = cardW * t.pillMin, max = cardW * t.pillMax)
                        .shadow(5.dp, RoundedCornerShape(999.dp), clip = false, ambientColor = Color(0x1F785028), spotColor = Color(0x1F785028))
                        .clip(RoundedCornerShape(999.dp))
                        .background(Brush.verticalGradient(listOf(Color(0xFFFFFDF7), Color(0xFFFFF3DE))))
                        .padding(horizontal = t.pillPad),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        c.title, color = KpInkStrong,
                        fontSize = t.pillFs.sp, fontWeight = FontWeight(900), letterSpacing = 0.5.sp,
                        maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                }
            }
            if (t.showDesc) {
                Text(
                    c.desc, color = KpInkSoft,
                    fontSize = 19.sp, fontWeight = FontWeight.SemiBold, lineHeight = 29.45.sp,
                    textAlign = TextAlign.Center,
                    maxLines = 2, overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.fillMaxWidth().padding(start = 24.dp, end = 24.dp, top = 14.dp).heightIn(min = 59.dp),
                )
            }
            if (t.showProgress && rs != null) {
                Box(
                    Modifier.fillMaxWidth().padding(start = t.progressHPad, end = t.progressHPad, top = t.progressTopPad, bottom = t.progressBottomPad)
                        .height(t.progressH).clip(RoundedCornerShape(99.dp)).background(Color(0x8CFFFFFF))
                ) {
                    Box(
                        Modifier.fillMaxWidth((rs.pct / 100f).coerceAtLeast(0.01f)).fillMaxHeight()
                            .clip(RoundedCornerShape(99.dp)).background(cm.ink)
                    )
                }
            }
            if (!phone) Spacer(Modifier.weight(1f))
            Row(
                Modifier.fillMaxWidth().padding(
                    start = t.metaStart, end = t.metaEnd, top = if (t.showDesc) 0.dp else t.metaTop, bottom = t.metaBottom,
                ),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    "共 ${eps.size} 集 · ${paceLabel(c.pace)}",
                    color = KpInkSoft, fontSize = t.metaFs.sp, fontWeight = FontWeight(800),
                    maxLines = 1, overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                Box(
                    Modifier.size(t.arrow).shadow(4.dp, CircleShape, clip = false, ambientColor = Color(0x1F785028), spotColor = Color(0x1F785028))
                        .clip(CircleShape).background(Color(0xE6FFFCF4)),
                    contentAlignment = Alignment.Center,
                ) {
                    KpIcon(KpIconKind.ArrowRight, KpInkStrong, t.arrowIcon)
                }
            }
        }
        // 角标（Web：相对卡片左上角定位 top/left，而非相对封面）
        Box(
            Modifier.align(Alignment.TopStart).offset(t.badgeLeft, t.badgeTop)
                .height(t.badgeH).clip(RoundedCornerShape(999.dp)).background(Color(0xEDFFFCF4))
                .padding(horizontal = t.badgePad),
            contentAlignment = Alignment.Center,
        ) {
            Text(badge, color = cm.ink, fontSize = t.badgeFs.sp, fontWeight = FontWeight(900), maxLines = 1)
        }
    }
}
