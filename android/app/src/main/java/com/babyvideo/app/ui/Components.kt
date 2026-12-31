package com.babyvideo.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** 主按钮：高度 56、圆角 20、主橙底墨棕字（白字对比度不足），禁用态灰底灰字 */
@Composable
fun PillButton(
    text: String,
    modifier: Modifier = Modifier,
    background: Color = BrandBlue,
    contentColor: Color = InkColor,
    enabled: Boolean = true,
    height: Dp = 56.dp,
    onClick: () -> Unit,
) {
    val shape = RoundedCornerShape(20.dp)
    Box(
        modifier = modifier
            .height(height)
            .shadow(if (enabled) 4.dp else 0.dp, shape, clip = false)
            .clip(shape)
            .background(if (enabled) background else DisabledBg)
            .clickable(enabled = enabled) { onClick() },
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text,
            color = if (enabled) contentColor else MutedColor,
            fontWeight = FontWeight.SemiBold,
            fontSize = 18.sp,
        )
    }
}

@Composable
fun KidProgress(
    progress: Float,
    modifier: Modifier = Modifier,
    track: Color = Color(0xFFEEE8DC),
    start: Color = BrandBlue,
    end: Color = Color(0xFFE37F55),
    height: Dp = 12.dp,
) {
    val p = progress.coerceIn(0f, 1f)
    Box(
        modifier = modifier
            .height(height)
            .clip(RoundedCornerShape(999.dp))
            .background(track)
    ) {
        if (p > 0f) {
            Box(
                Modifier
                    .fillMaxHeight()
                    .fillMaxWidth(p)
                    .clip(RoundedCornerShape(999.dp))
                    .background(Brush.horizontalGradient(listOf(start, end)))
            )
        }
    }
}

@Composable
fun BackButton(onBack: () -> Unit, dark: Boolean = false) {
    val shape = RoundedCornerShape(16.dp)
    Box(
        modifier = Modifier
            .size(48.dp)
            .then(
                if (dark) Modifier
                    .clip(shape)
                    .background(Color.White.copy(alpha = 0.16f))
                else Modifier
                    .shadow(3.dp, shape, clip = false)
                    .clip(shape)
                    .background(Color.White)
                    .border(1.dp, LineColor, shape)
            )
            .clickable { onBack() },
        contentAlignment = Alignment.Center,
    ) {
        Text("←", color = if (dark) Color.White else InkColor, fontSize = 20.sp, fontWeight = FontWeight.Bold)
    }
}

/** 标签：最小高度 28、圆角 12、14 号字 */
@Composable
fun Tag(text: String, color: Color) {
    Box(
        modifier = Modifier
            .heightIn(min = 28.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(color.copy(alpha = 0.14f))
            .padding(horizontal = 10.dp, vertical = 4.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text,
            color = color,
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

/** 三端统一输入框：高 56dp、圆角 20dp、字号 16sp / 600、占位 500 */
@Composable
fun KidField(
    value: String,
    onChange: (String) -> Unit,
    placeholder: String,
    modifier: Modifier = Modifier,
    keyboardType: KeyboardType = KeyboardType.Text,
) {
    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(56.dp)
            .clip(RoundedCornerShape(20.dp))
            .background(FieldBg)
            .padding(horizontal = 18.dp),
        contentAlignment = Alignment.CenterStart,
    ) {
        if (value.isEmpty()) {
            Text(placeholder, color = MutedColor, fontSize = 16.sp, fontWeight = FontWeight.Medium)
        }
        BasicTextField(
            value = value,
            onValueChange = onChange,
            singleLine = true,
            textStyle = TextStyle(color = InkColor, fontSize = 16.sp, fontWeight = FontWeight.SemiBold),
            cursorBrush = SolidColor(BrandBlue),
            keyboardOptions = KeyboardOptions(keyboardType = keyboardType),
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

@Composable
fun InfoRow(left: String, right: String, modifier: Modifier = Modifier) {
    Row(modifier = modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(left, color = SubColor, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
        Text(right, color = BrandBlueDeep, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
    }
}
