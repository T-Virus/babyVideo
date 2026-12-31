package com.babyvideo.app.ui

import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.data.CATEGORIES
import com.babyvideo.app.data.CollectionItem
import com.babyvideo.app.data.Core
import com.babyvideo.app.data.fmtDuration

/** 分类大卡片底色（与 Web /app/categories CAT_COLOR 一致） */
private fun catColor(id: String): Color = when (id) {
    "habit" -> Color(0xFFE3F0E2)
    "emotion" -> Color(0xFFF8E3E7)
    "math" -> Color(0xFFFFF0CC)
    "language" -> Color(0xFFEEE8F8)
    "science" -> Color(0xFFE0EFF4)
    "art" -> Color(0xFFF8E8D8)
    "soothe" -> Color(0xFFE6EAFA)
    else -> MintSoft
}

/** 子页统一外壳：顶部返回 + 标题/副标题 + 可滚动内容 */
@Composable
private fun BrowseScaffold(
    title: String,
    subtitle: String,
    onBack: () -> Unit,
    content: @Composable () -> Unit,
) {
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
            Spacer(Modifier.height(16.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                VBackButton(onBack = onBack)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(title, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
                    Spacer(Modifier.height(2.dp))
                    Text(subtitle, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = SubColor)
                }
            }
            Spacer(Modifier.height(16.dp))
            content()
            Spacer(Modifier.height(28.dp))
        }
    }
}

/** 分类入口：7 个大图标卡片（可选入口，不属于首页主流程） */
@Composable
fun CategoriesScreen(
    onBack: () -> Unit,
    onOpenCategory: (String) -> Unit,
) {
    BrowseScaffold(title = "想看哪一种？", subtitle = "点一个图案就好", onBack = onBack) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            CATEGORIES.chunked(2).forEach { rowItems ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    rowItems.forEach { cat ->
                        Column(
                            Modifier
                                .weight(1f)
                                .heightIn(min = 140.dp)
                                .clip(RoundedCornerShape(24.dp))
                                .background(catColor(cat.id))
                                .clickable { onOpenCategory(cat.id) }
                                .padding(14.dp)
                        ) {
                            Text(cat.emoji, fontSize = 40.sp)
                            Spacer(Modifier.height(22.dp))
                            Text(cat.name, fontSize = 18.sp, fontWeight = FontWeight.ExtraBold, color = InkColor)
                        }
                    }
                    if (rowItems.size == 1) Spacer(Modifier.weight(1f))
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
) {
    val cat = CATEGORIES.firstOrNull { it.id == categoryId }
    val age = vm.age
    val zone = vm.zone
    val paceOnly = vm.paceOnly
    val visible = vm.collections.filter {
        it.cat.contains(categoryId) && Core.visibleCollection(it, age, zone, paceOnly)
    }
    BrowseScaffold(
        title = if (cat != null) "${cat.emoji} ${cat.name}" else "分类",
        subtitle = "选一个故事来看看",
        onBack = onBack,
    ) {
        if (visible.isEmpty()) {
            VEmptyState(
                icon = "☁️",
                title = "这里还没有适合的故事",
                desc = "换一种看看，或者请家长在后台添加新的动画。",
            )
        } else {
            VCollectionGrid(
                vm = vm,
                collections = visible,
                dailyLocked = vm.dailyLocked,
                onOpen = onOpenCollection,
                onEnd = onEnd,
            )
        }
    }
}

/** 我喜欢的故事：仅展示当前可见的收藏合集 */
@Composable
fun FavoritesScreen(
    vm: BabyViewModel,
    onBack: () -> Unit,
    onOpenCollection: (String) -> Unit,
    onEnd: (String) -> Unit,
) {
    val age = vm.age
    val zone = vm.zone
    val paceOnly = vm.paceOnly
    val visible: List<CollectionItem> = vm.favorites.mapNotNull { id ->
        vm.collections.firstOrNull { it.id == id && Core.visibleCollection(it, age, zone, paceOnly) }
    }
    BrowseScaffold(title = "我喜欢的故事", subtitle = "收藏起来的动画", onBack = onBack) {
        if (visible.isEmpty()) {
            VEmptyState(
                icon = "⭐",
                title = "还没有喜欢的故事",
                desc = "在故事页面点一下小星星，喜欢的故事就会出现在这里啦。",
            )
        } else {
            VCollectionGrid(
                vm = vm,
                collections = visible,
                dailyLocked = vm.dailyLocked,
                onOpen = onOpenCollection,
                onEnd = onEnd,
            )
        }
    }
}
