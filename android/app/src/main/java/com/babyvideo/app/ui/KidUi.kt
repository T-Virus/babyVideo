package com.babyvideo.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.data.CollectionItem

// ============================================================
// 宝宝端 V2 极简版通用组件（与 Web .v-* / .p-* 类一一对应）
// 大圆角、柔和阴影、图像优先、低刺激；关键触控 ≥ 56dp
// ============================================================

val SheetScrim: Color = Color(0x9926362E)

/** 卡片容器：24 圆角 + 极淡投影 + 卡片底 */
fun Modifier.vCard(
    radius: Dp = 24.dp,
    bg: Color = CardColor,
    elevation: Dp = 5.dp,
): Modifier = this
    .shadow(
        elevation = elevation,
        shape = RoundedCornerShape(radius),
        clip = false,
        ambientColor = Color(0x14434E41),
        spotColor = Color(0x14434E41),
    )
    .clip(RoundedCornerShape(radius))
    .background(bg)

/** 顶部返回按钮：56×56 白色圆角 20 */
@Composable
fun VBackButton(onBack: () -> Unit, modifier: Modifier = Modifier) {
    Box(
        modifier
            .size(56.dp)
            .vCard(20.dp, CardColor, 3.dp)
            .border(1.dp, LineColor, RoundedCornerShape(20.dp))
            .clickable { onBack() },
        contentAlignment = Alignment.Center,
    ) {
        PlayerIconGlyph(PlayerIcon.Back, color = InkColor, iconSize = 22.dp)
    }
}

/** 主按钮：橙底墨绿字（对比 4.88:1），高度默认 62，圆角 22 */
@Composable
fun VCtaButton(
    text: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    height: Dp = 62.dp,
    background: Color = BrandBlue,
    contentColor: Color = OnPrimary,
    onClick: () -> Unit,
) {
    val shape = RoundedCornerShape(22.dp)
    Box(
        modifier
            .height(height)
            .then(
                if (enabled) {
                    Modifier.shadow(
                        elevation = 6.dp,
                        shape = shape,
                        clip = false,
                        ambientColor = Color(0x55D9845F),
                        spotColor = Color(0x55D9845F),
                    )
                } else Modifier
            )
            .clip(shape)
            .background(if (enabled) background else DisabledBg)
            .clickable(enabled = enabled) { onClick() },
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text,
            color = if (enabled) contentColor else MutedColor,
            fontWeight = FontWeight.ExtraBold,
            fontSize = 20.sp,
            maxLines = 1,
        )
    }
}

/** 信息胶囊：如「习惯」「共 59 集」「724分29秒」 */
@Composable
fun VPill(
    text: String,
    bg: Color = HintBg,
    color: Color = SubColor,
    modifier: Modifier = Modifier,
) {
    Box(
        modifier
            .clip(RoundedCornerShape(999.dp))
            .background(bg)
            .padding(horizontal = 12.dp, vertical = 7.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text,
            color = color,
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

/** 浅色小按钮：48 高、圆角 16、浅珊瑚底深橙字 */
@Composable
fun VSmallButton(
    text: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    onClick: () -> Unit,
) {
    Box(
        modifier
            .height(48.dp)
            .clip(RoundedCornerShape(16.dp))
            .background(if (enabled) BrandBlueSoft else DisabledBg)
            .clickable(enabled = enabled) { onClick() }
            .padding(horizontal = 16.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text,
            color = if (enabled) BrandBlueDeep else MutedColor,
            fontSize = 15.sp,
            fontWeight = FontWeight.Bold,
            maxLines = 1,
        )
    }
}

/** 虚线风格次要按钮：整行、60 高、圆角 20 */
@Composable
fun VOutlineButton(
    text: String,
    modifier: Modifier = Modifier,
    leading: String? = null,
    onClick: () -> Unit,
) {
    val shape = RoundedCornerShape(20.dp)
    Box(
        modifier
            .fillMaxWidth()
            .height(60.dp)
            .clip(shape)
            .background(CardColor)
            .border(1.5.dp, LineColor, shape)
            .clickable { onClick() },
        contentAlignment = Alignment.Center,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
            if (leading != null) {
                Box(
                    Modifier
                        .size(28.dp)
                        .clip(CircleShape)
                        .background(MintSoft),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(leading, color = SubColor, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                }
                Spacer(Modifier.width(8.dp))
            }
            Text(text, color = SubColor, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}

/** 开关：72×56 触控区、64×36 轨道 + 30 圆点 */
@Composable
fun VSwitch(
    checked: Boolean,
    enabled: Boolean = true,
    onChange: () -> Unit,
) {
    Box(
        Modifier
            .size(72.dp, 56.dp)
            .alpha(if (enabled) 1f else 0.5f)
            .clickable(enabled = enabled) { onChange() },
        contentAlignment = Alignment.Center,
    ) {
        Box(
            Modifier
                .size(64.dp, 36.dp)
                .clip(RoundedCornerShape(18.dp))
                .background(if (checked) BrandBlue else DisabledBg)
                .padding(3.dp),
            contentAlignment = if (checked) Alignment.CenterEnd else Alignment.CenterStart,
        ) {
            Box(Modifier.size(30.dp).clip(CircleShape).background(Color.White))
        }
    }
}

/** 选项胶囊：56 高、圆角 18、选中橙底墨绿字 */
@Composable
fun VChip(
    text: String,
    selected: Boolean,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    onClick: () -> Unit,
) {
    val shape = RoundedCornerShape(18.dp)
    Box(
        modifier
            .height(56.dp)
            .clip(shape)
            .background(if (selected) BrandBlue else CardColor)
            .then(if (selected) Modifier else Modifier.border(1.dp, LineColor, shape))
            .clickable(enabled = enabled && !selected) { onClick() }
            .padding(horizontal = 12.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text,
            color = if (selected) OnPrimary else SubColor,
            fontSize = 15.sp,
            fontWeight = FontWeight.Bold,
            maxLines = 1,
        )
    }
}

/** 区块卡片：左图标（圆角浅底）+ 标题/说明 + 可选右侧内容 + 自定义内容 */
@Composable
fun VSectionCard(
    icon: String,
    iconBg: Color,
    title: String,
    modifier: Modifier = Modifier,
    desc: String? = null,
    trailing: (@Composable () -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit = {},
) {
    Column(
        modifier
            .fillMaxWidth()
            .vCard(24.dp)
            .padding(16.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier
                    .size(48.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(iconBg),
                contentAlignment = Alignment.Center,
            ) { Text(icon, fontSize = 22.sp) }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    title,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = InkColor,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                if (desc != null) {
                    Spacer(Modifier.height(2.dp))
                    Text(
                        desc,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = SubColor,
                        lineHeight = 18.sp,
                    )
                }
            }
            if (trailing != null) {
                Spacer(Modifier.width(8.dp))
                trailing()
            }
        }
        content()
    }
}

/** 空态：居中图标 + 标题 + 说明 + 可选主按钮 */
@Composable
fun VEmptyState(
    icon: String,
    title: String,
    desc: String,
    modifier: Modifier = Modifier,
    action: String? = null,
    onAction: (() -> Unit)? = null,
) {
    Column(
        modifier
            .fillMaxWidth()
            .padding(horizontal = 20.dp, vertical = 32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(
            Modifier
                .size(92.dp)
                .clip(RoundedCornerShape(28.dp))
                .background(MintSoft),
            contentAlignment = Alignment.Center,
        ) { Text(icon, fontSize = 42.sp) }
        Spacer(Modifier.height(16.dp))
        Text(
            title,
            fontSize = 19.sp,
            fontWeight = FontWeight.ExtraBold,
            color = InkColor,
            textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(8.dp))
        Text(
            desc,
            fontSize = 14.sp,
            fontWeight = FontWeight.SemiBold,
            color = SubColor,
            textAlign = TextAlign.Center,
            lineHeight = 22.sp,
        )
        if (action != null && onAction != null) {
            Spacer(Modifier.height(20.dp))
            VCtaButton(action, modifier = Modifier.widthIn(min = 180.dp, max = 240.dp).fillMaxWidth(), height = 56.dp, onClick = onAction)
        }
    }
}

/** 底部抽屉容器：遮罩 + 圆角面板（内容自行布局） */
@Composable
fun VSheet(
    panelHeight: Dp,
    onClose: () -> Unit,
    content: @Composable ColumnScope.() -> Unit,
) {
    Box(
        Modifier
            .fillMaxSize()
            .background(SheetScrim)
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
            ) { onClose() },
        contentAlignment = Alignment.BottomCenter,
    ) {
        Column(
            Modifier
                .fillMaxWidth()
                .widthIn(max = 720.dp)
                .height(panelHeight)
                .clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
                .background(BgColor)
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                ) { },
            content = content,
        )
    }
}

/** 大封面合集卡片：2 列网格用，圆角 24、封面优先、标题 + 故事数 */
@Composable
fun VCollectionBigCard(
    vm: BabyViewModel,
    c: CollectionItem,
    count: Int,
    dailyLocked: Boolean,
    modifier: Modifier = Modifier,
    coverHeight: Dp = 172.dp,
    onClick: () -> Unit,
) {
    val portrait = c.orientation == "portrait"
    Column(
        modifier
            .fillMaxWidth()
            .clickable { onClick() }
    ) {
        Box(
            Modifier
                .fillMaxWidth()
                .height(coverHeight)
                .clip(RoundedCornerShape(24.dp))
        ) {
            CoverImage(
                vm = vm,
                cover = c.cover,
                emoji = c.emoji,
                from = c.from,
                to = c.to,
                orientation = c.orientation,
                modifier = Modifier.fillMaxWidth(),
                emojiSp = 58,
                radius = 24.dp,
                contentScale = if (portrait) ContentScale.Fit else ContentScale.Crop,
                fixedHeight = coverHeight,
            )
            if (dailyLocked) {
                Box(
                    Modifier
                        .align(Alignment.BottomCenter)
                        .padding(bottom = 10.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(Color(0x9926362E))
                        .padding(horizontal = 12.dp, vertical = 6.dp)
                ) {
                    Text("🌙 今天看完啦", color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
        Spacer(Modifier.height(8.dp))
        Text(
            c.title,
            fontSize = 15.sp,
            fontWeight = FontWeight.ExtraBold,
            color = InkColor,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Spacer(Modifier.height(2.dp))
        Text(
            if (count > 0) "$count 个故事" else "准备中",
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            color = SubColor,
            maxLines = 1,
        )
    }
}

/**
 * 合集大卡片网格：固定 2 列（中等宽度 3 列），按行分块；
 * 用于分类页 / 收藏页等可滚动容器内部（避免嵌套滚动容器）。
 */
@Composable
fun VCollectionGrid(
    vm: BabyViewModel,
    collections: List<CollectionItem>,
    dailyLocked: Boolean,
    onOpen: (String) -> Unit,
    onEnd: (String) -> Unit,
    columns: Int = if (screenClass() == ScreenClass.Compact) 2 else 3,
    coverHeight: Dp = if (screenClass() == ScreenClass.Compact) 172.dp else 200.dp,
) {
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        collections.chunked(columns).forEach { rowItems ->
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                rowItems.forEach { c ->
                    VCollectionBigCard(
                        vm = vm,
                        c = c,
                        count = vm.episodesOf(c.id).count { it.playable && it.file.isNotEmpty() },
                        dailyLocked = dailyLocked,
                        modifier = Modifier.weight(1f),
                        coverHeight = coverHeight,
                        onClick = { if (dailyLocked) onEnd("daily") else onOpen(c.id) },
                    )
                }
                repeat(columns - rowItems.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}
