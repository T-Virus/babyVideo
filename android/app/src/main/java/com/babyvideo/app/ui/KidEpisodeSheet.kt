package com.babyvideo.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.data.CollectionItem
import com.babyvideo.app.data.Core
import com.babyvideo.app.data.EpisodeItem
import com.babyvideo.app.data.episodeRanges
import kotlin.math.ceil

/**
 * 宝宝端选集抽屉（合集页 / 播放页共用）：
 * 顶部拖动条 + 标题 + 每 10 集分段 Tab（高 56）+ 图像小卡网格（2 列，宽屏 3 列）+ 关闭（高 56）。
 * 分集可播性沿用 Core.visibleEpisode（分区 / 月龄 / 慢节奏 / 外链管控），不改任何业务规则。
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
) {
    val ranges = remember(episodes) { episodeRanges<EpisodeItem>(episodes) { it.no } }
    val labels = remember(ranges) { listOf("全部") + ranges.map { it.label } }
    var active by remember(collection.id, initialRange) {
        mutableStateOf(initialRange.coerceIn(0, ranges.size))
    }
    val items = if (active == 0 || ranges.isEmpty()) episodes else ranges[active - 1].items
    val cols = if (screenClass() == ScreenClass.Compact) 2 else 3
    val rows = ceil(items.size / cols.toFloat()).toInt().coerceAtLeast(1)
    val maxH = LocalConfiguration.current.screenHeightDp.dp * 0.86f
    val wantH = (192 + rows * 82 + 76).dp
    val panelH = minOf(maxH, wantH)
    val age = vm.age
    val zone = vm.zone
    val paceOnly = vm.paceOnly
    val blockExternal = vm.blockExternalLinks

    VSheet(panelHeight = panelH, onClose = onClose) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp)) {
            Spacer(Modifier.height(10.dp))
            Box(
                Modifier
                    .align(Alignment.CenterHorizontally)
                    .size(38.dp, 4.dp)
                    .clip(RoundedCornerShape(2.dp))
                    .background(LineColor)
            )
            Spacer(Modifier.height(14.dp))
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(
                    "挑一个小故事",
                    fontSize = 20.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = InkColor,
                    modifier = Modifier.weight(1f),
                )
                Text("共 ${episodes.size} 集", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = SubColor)
            }
            Spacer(Modifier.height(12.dp))
            Row(
                Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                labels.forEachIndexed { idx, label ->
                    val selected = idx == active
                    val shape = RoundedCornerShape(18.dp)
                    Box(
                        Modifier
                            .height(56.dp)
                            .clip(shape)
                            .background(if (selected) BrandBlue else CardColor)
                            .then(if (selected) Modifier else Modifier.border(1.dp, LineColor, shape))
                            .clickable {
                                active = idx
                                onRangeChange(idx)
                            }
                            .padding(horizontal = 18.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            label,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (selected) OnPrimary else SubColor,
                        )
                    }
                }
            }
            Spacer(Modifier.height(12.dp))
            if (episodes.isEmpty()) {
                Text(
                    "这个合集还没有分集",
                    color = SubColor,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.padding(vertical = 24.dp),
                )
                Spacer(Modifier.weight(1f))
            } else {
                LazyVerticalGrid(
                    columns = GridCells.Fixed(cols),
                    modifier = Modifier.fillMaxWidth().weight(1f),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    items(items, key = { it.id }) { ep ->
                        val playable = Core.visibleEpisode(ep, collection, age, zone, paceOnly, blockExternal)
                        SheetEpisodeCard(
                            vm = vm,
                            collection = collection,
                            ep = ep,
                            playable = playable,
                            current = ep.id == currentEpisodeId,
                            onPick = { if (playable) onPick(ep) },
                        )
                    }
                }
            }
            Spacer(Modifier.height(10.dp))
            Box(
                Modifier
                    .fillMaxWidth()
                    .height(56.dp)
                    .clip(RoundedCornerShape(18.dp))
                    .background(BrandBlueSoft)
                    .clickable { onClose() },
                contentAlignment = Alignment.Center,
            ) {
                Text("关　闭", fontSize = 17.sp, fontWeight = FontWeight.ExtraBold, color = BrandBlueDeep)
            }
            Spacer(Modifier.height(12.dp))
        }
    }
}

@Composable
private fun SheetEpisodeCard(
    vm: BabyViewModel,
    collection: CollectionItem,
    ep: EpisodeItem,
    playable: Boolean,
    current: Boolean,
    onPick: () -> Unit,
) {
    val shape = RoundedCornerShape(18.dp)
    val orientation = ep.orientation ?: collection.orientation
    Row(
        Modifier
            .fillMaxWidth()
            .height(70.dp)
            .clip(shape)
            .background(if (current) BrandBlueSoft else CardColor)
            .then(if (current) Modifier.border(2.dp, BrandBlue, shape) else Modifier)
            .alpha(if (playable) 1f else 0.55f)
            .clickable(enabled = playable) { onPick() }
            .padding(horizontal = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        CoverImage(
            vm = vm,
            cover = ep.cover ?: collection.cover,
            emoji = ep.emoji ?: collection.emoji,
            from = ep.from ?: collection.from,
            to = ep.to ?: collection.to,
            orientation = orientation,
            modifier = Modifier.width(60.dp),
            emojiSp = 22,
            radius = 12.dp,
            contentScale = if (orientation == "portrait") ContentScale.Fit else ContentScale.Crop,
            fixedHeight = 48.dp,
            fallbackCover = collection.cover,
        )
        Spacer(Modifier.width(8.dp))
        Column(Modifier.weight(1f)) {
            Text(
                ep.title,
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
                color = InkColor,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Spacer(Modifier.height(2.dp))
            Text("第 ${ep.no} 集", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = MutedColor)
        }
    }
}
