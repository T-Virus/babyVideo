package com.babyvideo.app.ui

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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.data.CollectionItem
import com.babyvideo.app.data.Core

/**
 * 分类 / 收藏（V3 原型主题）：天空头部 + 圆角纸面面板 + 分类信息头图 + 2 列合集卡片网格 + 底部时间脚注。
 */
@Composable
fun CategoriesScreen(
    onBack: () -> Unit,
    onOpenCategory: (String) -> Unit,
    onOpenFavorites: () -> Unit = {},
    onOpenParent: (() -> Unit)? = null,
) {
    KdSubScaffold(
        eyebrow = "全部动画",
        title = "想看哪一种？",
        onBack = onBack,
        onOpenParent = onOpenParent,
    ) {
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
                        onClick = { if (id == "favorites") onOpenFavorites() else onOpenCategory(id) },
                    )
                }
            }
        }
    }
}

/** 分类内合集列表 */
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
    val age = vm.age
    val zone = vm.zone
    val paceOnly = vm.paceOnly
    val visible = vm.collections.filter {
        it.cat.contains(categoryId) && Core.visibleCollection(it, age, zone, paceOnly)
    }
    val remainMin = Math.max(0, Math.ceil(vm.remainDailySec / 60.0).toInt())
    if (meta == null) {
        KdSubScaffold(
            eyebrow = "分类",
            title = "找不到这个分类",
            onBack = onBack,
            onOpenParent = onOpenParent,
        ) {
            KdStateCard(
                art = com.babyvideo.app.R.drawable.kid_book,
                title = "这里没有故事",
                desc = "回去换一个分类看看吧。",
                actions = listOf("去选分类" to onBack),
            )
        }
        return
    }

    KdSubScaffold(
        eyebrow = "分类 · ${visible.size} 个故事",
        title = meta.name,
        onBack = onBack,
        onOpenParent = onOpenParent,
        foot = {
            KdPanelFoot(
                cat = meta,
                title = if (vm.dailyLocked || remainMin <= 0) "今天的动画时间用完啦" else "今天还有 $remainMin 分钟",
                sub = "按 ${vm.age.years} 岁 · ${vm.zone}分区挑选，慢慢看不用急",
                chip = "单次最多 ${Math.max(1, vm.onceLimitSec / 60)} 分钟",
            )
        },
    ) {
        if (vm.loading && vm.collections.isEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                repeat(3) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Box(Modifier.weight(1f).height(236.dp))
                        Box(Modifier.weight(1f).height(236.dp))
                    }
                }
            }
        } else if (visible.isEmpty()) {
            KdStateCard(
                art = com.babyvideo.app.R.drawable.kid_moon,
                title = "这里还没有合适的故事",
                desc = "换一个分类看看，或者请家长在后台添加新的动画。",
                actions = listOf(
                    "换个分类" to onBack,
                    "家长设置" to { onOpenParent?.invoke() },
                ),
            )
        } else {
            KdCatHero(
                cat = meta,
                tagline = meta.tagline,
                sub = meta.sub,
                chip = "共 ${visible.size} 个故事",
            )
            Spacer(Modifier.height(12.dp))
            visible.chunked(2).forEach { rowItems ->
                Row(
                    Modifier.fillMaxWidth().padding(bottom = 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    rowItems.forEach { c ->
                        KdLibraryCard(
                            vm = vm,
                            c = c,
                            modifier = Modifier.weight(1f),
                            onClick = { onOpenCollection(c.id) },
                        )
                    }
                    if (rowItems.size == 1) Spacer(Modifier.weight(1f))
                }
            }
        }
    }
}

/** 我的收藏：仅展示当前可见的收藏合集 */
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
    val visible: List<CollectionItem> = vm.favorites.mapNotNull { id ->
        vm.collections.firstOrNull { it.id == id && Core.visibleCollection(it, age, zone, paceOnly) }
    }
    val meta = kidCat("favorites")
    KdSubScaffold(
        eyebrow = "收藏 · ${visible.size} 个故事",
        title = meta.name,
        onBack = onBack,
        onOpenParent = onOpenParent,
    ) {
        if (visible.isEmpty()) {
            KdStateCard(
                art = com.babyvideo.app.R.drawable.kid_star,
                title = "还没有喜欢的故事",
                desc = "点开喜欢的动画，按一下星星就能收藏啦。",
                actions = listOf("去挑一个故事" to onBack),
            )
        } else {
            KdCatHero(
                cat = meta,
                tagline = meta.tagline,
                sub = meta.sub,
                chip = "喜欢的故事都在这里",
            )
            Spacer(Modifier.height(12.dp))
            visible.chunked(2).forEach { rowItems ->
                Row(
                    Modifier.fillMaxWidth().padding(bottom = 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    rowItems.forEach { c ->
                        KdLibraryCard(
                            vm = vm,
                            c = c,
                            modifier = Modifier.weight(1f),
                            onClick = { onOpenCollection(c.id) },
                        )
                    }
                    if (rowItems.size == 1) Spacer(Modifier.weight(1f))
                }
            }
        }
    }
}
