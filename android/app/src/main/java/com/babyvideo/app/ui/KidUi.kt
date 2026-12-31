package com.babyvideo.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// ============================================================
// 家长中心（KidSettings）沿用的 V2 极简版通用组件
// 宝宝端页面已全部迁移到 KpUi.kt 的原型设计系统
// 大圆角、柔和阴影、图像优先、低刺激；关键触控 ≥ 56dp
// ============================================================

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
