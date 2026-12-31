package com.babyvideo.app.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * 播放器统一矢量图标：24×24 网格、2px 描边、实心播放三角/暂停条。
 * 与 Web 端 components/PlayerIcons.tsx 及 HarmonyOS 端保持同一视觉规范，
 * 不使用 Unicode 字符（不同字形宽度/基线不一致，会导致图标大小看起来不统一）。
 */
enum class PlayerIcon {
    Back,
    Prev,
    Play,
    Pause,
    Retry,
    Next,
    Episodes,
    More,
}

@Composable
fun PlayerIconGlyph(
    icon: PlayerIcon,
    color: Color = Color.White,
    modifier: Modifier = Modifier,
    iconSize: Dp = 24.dp,
) {
    Canvas(modifier = modifier.size(iconSize)) {
        val s = size.width / 24f
        val stroke = Stroke(
            width = 2f * s,
            cap = StrokeCap.Round,
            join = StrokeJoin.Round,
        )
        fun path(block: Path.() -> Unit): Path = Path().apply(block)

        when (icon) {
            PlayerIcon.Back -> {
                drawPath(
                    path {
                        moveTo(19f * s, 12f * s)
                        lineTo(5f * s, 12f * s)
                        moveTo(12f * s, 19f * s)
                        lineTo(5f * s, 12f * s)
                        lineTo(12f * s, 5f * s)
                    },
                    color = color,
                    style = stroke,
                )
            }

            PlayerIcon.Prev -> {
                drawPath(
                    path {
                        moveTo(19f * s, 4f * s)
                        lineTo(9f * s, 12f * s)
                        lineTo(19f * s, 20f * s)
                        close()
                    },
                    color = color,
                )
                drawLine(
                    color = color,
                    start = Offset(5f * s, 5f * s),
                    end = Offset(5f * s, 19f * s),
                    strokeWidth = 2f * s,
                    cap = StrokeCap.Round,
                )
            }

            PlayerIcon.Play -> {
                drawPath(
                    path {
                        moveTo(7f * s, 4.5f * s)
                        lineTo(19f * s, 12f * s)
                        lineTo(7f * s, 19.5f * s)
                        close()
                    },
                    color = color,
                )
            }

            PlayerIcon.Pause -> {
                drawRoundRect(
                    topLeft = Offset(6f * s, 4f * s),
                    size = Size(4f * s, 16f * s),
                    cornerRadius = CornerRadius(1f * s),
                    color = color,
                )
                drawRoundRect(
                    topLeft = Offset(14f * s, 4f * s),
                    size = Size(4f * s, 16f * s),
                    cornerRadius = CornerRadius(1f * s),
                    color = color,
                )
            }

            PlayerIcon.Retry -> {
                drawPath(
                    path {
                        moveTo(3f * s, 12f * s)
                        arcTo(
                            Rect(3f * s, 3f * s, 21f * s, 21f * s),
                            startAngleDegrees = 180f,
                            sweepAngleDegrees = -312f,
                            forceMoveTo = false,
                        )
                        lineTo(3f * s, 8f * s)
                    },
                    color = color,
                    style = stroke,
                )
                drawPath(
                    path {
                        moveTo(3f * s, 3f * s)
                        lineTo(3f * s, 8f * s)
                        lineTo(8f * s, 8f * s)
                    },
                    color = color,
                    style = stroke,
                )
            }

            PlayerIcon.Next -> {
                drawPath(
                    path {
                        moveTo(5f * s, 4f * s)
                        lineTo(15f * s, 12f * s)
                        lineTo(5f * s, 20f * s)
                        close()
                    },
                    color = color,
                )
                drawLine(
                    color = color,
                    start = Offset(19f * s, 5f * s),
                    end = Offset(19f * s, 19f * s),
                    strokeWidth = 2f * s,
                    cap = StrokeCap.Round,
                )
            }

            PlayerIcon.Episodes -> {
                drawRoundRect(
                    topLeft = Offset(3f * s, 4f * s),
                    size = Size(18f * s, 16f * s),
                    cornerRadius = CornerRadius(3f * s),
                    color = color,
                    style = stroke,
                )
                drawLine(
                    color = color,
                    start = Offset(9f * s, 4f * s),
                    end = Offset(9f * s, 20f * s),
                    strokeWidth = 2f * s,
                )
                drawLine(
                    color = color,
                    start = Offset(13f * s, 10f * s),
                    end = Offset(17f * s, 10f * s),
                    strokeWidth = 2f * s,
                    cap = StrokeCap.Round,
                )
                drawLine(
                    color = color,
                    start = Offset(13f * s, 14f * s),
                    end = Offset(17f * s, 14f * s),
                    strokeWidth = 2f * s,
                    cap = StrokeCap.Round,
                )
            }

            PlayerIcon.More -> {
                listOf(5f, 12f, 19f).forEach { y ->
                    drawCircle(
                        color = color,
                        radius = 1.8f * s,
                        center = Offset(12f * s, y * s),
                    )
                }
            }
        }
    }
}
