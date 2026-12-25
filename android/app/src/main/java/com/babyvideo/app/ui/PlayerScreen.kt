package com.babyvideo.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.data.CollectionItem
import com.babyvideo.app.data.Core
import com.babyvideo.app.data.EpisodeItem
import com.babyvideo.app.data.fmtClock
import com.babyvideo.app.data.fmtMinutesCn
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlin.math.round

// ============================================================
// 播放页：
// 1) 进入先调用 /api/gate/evaluate 做权威判定（Allow / DailyLock / OnceLimit / NotVisible）
// 2) 已上传视频（/api/media/ 或 http(s)）走 ExoPlayer 真实播放，演示数据走封面动效模拟播放
// 3) 计时只统计真实播放推进的时间（暂停/缓冲/跳转不计），实时上报 /api/usage
// 4) 每日到点 / 单次到点 / 播完 → 结束页（不自动连播）
// ============================================================

private sealed interface GateState {
    data object Checking : GateState
    data object Allowed : GateState
    data class Blocked(val reason: String) : GateState
    data class Failed(val message: String) : GateState
}

@Composable
fun PlayerScreen(
    vm: BabyViewModel,
    episodeId: String,
    onBack: () -> Unit,
    onEnd: (String) -> Unit,
) {
    val episode = vm.episodeOf(episodeId)
    val collection = episode?.let { vm.collectionOf(it.collectionId) }

    if (episode == null || collection == null) {
        Box(Modifier.fillMaxSize().background(DarkStage), contentAlignment = Alignment.Center) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text("😶", fontSize = 48.sp)
                Spacer(Modifier.height(12.dp))
                Text("内容不存在或已被删除", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(18.dp))
                PillButton("返回", modifier = Modifier.width(160.dp), onClick = onBack)
            }
        }
        return
    }

    val context = LocalContext.current
    val view = LocalView.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val real = Core.isStreamable(episode.file)
    val orientation = episode.orientation ?: collection.orientation
    val duration = episode.duration

    var gate by remember { mutableStateOf<GateState>(GateState.Checking) }
    var gateAttempt by remember { mutableStateOf(0) }

    var playing by remember { mutableStateOf(true) }
    var progressSec by remember { mutableStateOf(0f) }
    var mediaReady by remember { mutableStateOf(false) }
    var mediaEnded by remember { mutableStateOf(false) }
    var mediaError by remember { mutableStateOf<String?>(null) }
    var buffering by remember { mutableStateOf(false) }
    var retryTick by remember { mutableStateOf(0) }
    var navigated by remember { mutableStateOf(false) }

    val exo: ExoPlayer? = remember(episodeId) {
        if (real) ExoPlayer.Builder(context).build() else null
    }

    // 1) 起播前请求服务端权威判定
    LaunchedEffect(episodeId, gateAttempt) {
        vm.resetSession()
        gate = GateState.Checking
        try {
            val res = vm.evaluate(episodeId)
            gate = when (res.result) {
                "Allow" -> GateState.Allowed
                "DailyLock" -> GateState.Blocked("daily")
                "OnceLimit" -> GateState.Blocked("rest")
                else -> GateState.Blocked("invisible")
            }
        } catch (e: Exception) {
            gate = GateState.Failed(e.message ?: "无法连接服务端")
        }
    }

    // 播放期间保持屏幕常亮
    DisposableEffect(Unit) {
        view.keepScreenOn = true
        onDispose { view.keepScreenOn = false }
    }

    // 切到后台自动暂停，回到前台不自动续播
    DisposableEffect(lifecycleOwner) {
        val obs = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_PAUSE) playing = false
        }
        lifecycleOwner.lifecycle.addObserver(obs)
        onDispose { lifecycleOwner.lifecycle.removeObserver(obs) }
    }

    // 播放器状态回调
    DisposableEffect(exo) {
        if (exo == null) {
            onDispose { }
        } else {
            val listener = object : Player.Listener {
                override fun onPlaybackStateChanged(playbackState: Int) {
                    mediaReady = playbackState == Player.STATE_READY
                    buffering = playbackState == Player.STATE_BUFFERING
                    mediaEnded = playbackState == Player.STATE_ENDED
                }

                override fun onPlayerError(error: PlaybackException) {
                    mediaError = error.message ?: error.errorCodeName
                }
            }
            exo.addListener(listener)
            onDispose {
                exo.removeListener(listener)
                exo.release()
            }
        }
    }

    // 放行后装载片源（重试时重新 prepare）
    LaunchedEffect(gate, exo, retryTick) {
        if (gate is GateState.Allowed && exo != null) {
            mediaError = null
            mediaEnded = false
            mediaReady = false
            exo.setMediaItem(MediaItem.fromUri(vm.absoluteUrl(episode.file)))
            exo.prepare()
            exo.playWhenReady = playing
        }
    }

    // 播放/暂停意图同步到播放器
    LaunchedEffect(playing, gate, exo) {
        if (gate is GateState.Allowed && exo != null) exo.playWhenReady = playing
    }

    // 2) 真实视频计时：按 currentTime 前进累计观看时长
    LaunchedEffect(gate, exo) {
        val player = exo ?: return@LaunchedEffect
        if (gate !is GateState.Allowed) return@LaunchedEffect
        var lastPos = 0L
        var acc = 0.0
        try {
            while (isActive) {
                delay(250)
                val posMs = player.currentPosition
                val delta = (posMs - lastPos) / 1000.0
                lastPos = posMs
                progressSec = posMs / 1000f
                val st = player.playbackState
                val counting = (player.isPlaying && st == Player.STATE_READY) || st == Player.STATE_ENDED
                if (!counting) continue
                if (delta <= 0.0 || delta > 1.5) continue
                acc += delta
                val whole = acc.toInt()
                if (whole >= 1) {
                    acc -= whole
                    vm.reportUsage(whole)
                }
            }
        } finally {
            // 离开或切集时结算不足 1 秒的尾数
            val tail = round(acc).toInt()
            if (tail > 0) vm.reportUsage(tail)
        }
    }

    // 3) 模拟播放计时（演示数据）：每秒推进 1 秒
    LaunchedEffect(gate, exo) {
        if (exo != null || gate !is GateState.Allowed) return@LaunchedEffect
        while (isActive) {
            delay(1000)
            if (!playing) continue
            if (progressSec >= duration.toFloat()) break
            progressSec += 1f
            vm.reportUsage(1)
        }
    }

    // 4) 闸门到点 / 播完 → 结束页
    LaunchedEffect(gate, progressSec, mediaEnded, vm.dailyUsedSec, vm.sessionUsedSec, vm.dailyLocked) {
        if (gate !is GateState.Allowed || navigated) return@LaunchedEffect
        when {
            vm.dailyLimitSec > 0 && (vm.dailyLocked || vm.remainDailySec <= 0) -> {
                navigated = true
                onEnd("daily")
            }
            vm.onceLimitSec > 0 && vm.remainOnceSec <= 0 -> {
                navigated = true
                onEnd("rest")
            }
            (real && mediaEnded) || (!real && duration > 0 && progressSec >= duration.toFloat()) -> {
                navigated = true
                onEnd("done")
            }
        }
    }

    // 闸门直接拒绝每日/单次 → 结束页
    LaunchedEffect(gate) {
        val g = gate
        if (g is GateState.Blocked && (g.reason == "daily" || g.reason == "rest") && !navigated) {
            navigated = true
            onEnd(g.reason)
        }
    }

    val onToggle: () -> Unit = {
        if (real && mediaError != null) {
            playing = true
            mediaError = null
            retryTick += 1
        } else {
            playing = !playing
        }
    }

    Box(Modifier.fillMaxSize().background(DarkStage)) {
        Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
            // 顶部栏
            Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            Row(
                Modifier.widthIn(max = 1040.dp).fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                BackButton(onBack = onBack, dark = true)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(
                        collection.title,
                        color = Color.White,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        "第 ${episode.no} 集 · ${episode.title}",
                        color = Color.White.copy(alpha = 0.6f),
                        fontSize = 12.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
            }

            Box(Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.Center) {
                when (val g = gate) {
                    is GateState.Checking -> CenterNote(loading = true, title = "正在确认今天能不能看…")

                    is GateState.Failed -> CenterNote(
                        icon = "📡",
                        title = "暂时无法连接服务端",
                        subtitle = g.message,
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            PillButton("重试", modifier = Modifier.width(120.dp)) { gateAttempt += 1 }
                            PillButton(
                                "返回",
                                modifier = Modifier.width(120.dp),
                                background = Color.White.copy(alpha = 0.18f),
                                onClick = onBack
                            )
                        }
                    }

                    is GateState.Blocked -> if (g.reason == "invisible") {
                        CenterNote(
                            icon = "🙈",
                            title = "这个视频现在看不了哦",
                            subtitle = "可能不在宝宝的年龄分区或节奏范围里",
                        ) {
                            PillButton("返回", modifier = Modifier.width(140.dp), onClick = onBack)
                        }
                    } else {
                        CenterNote(
                            loading = true,
                            title = if (g.reason == "daily") "今天的时间用完啦" else "这一集的时间到啦",
                        )
                    }

                    is GateState.Allowed -> {
                        Column(Modifier.fillMaxSize()) {
                            BoxWithConstraints(
                                Modifier.fillMaxWidth().weight(1f),
                                contentAlignment = Alignment.Center
                            ) {
                                // 按可用宽高等比缩放画面（横屏手机 / 平板 / 竖屏都不溢出顶栏与底部控制条）
                                val ratio = if (orientation == "portrait") 9f / 16f else 16f / 9f
                                val fitW = minOf(maxWidth - 16.dp, (maxHeight - 8.dp) * ratio).coerceAtLeast(1.dp)
                                val fitH = fitW / ratio
                                val stageMod = Modifier.size(fitW, fitH)
                                if (exo != null) {
                                    RealStage(
                                        exo = exo,
                                        playing = playing,
                                        mediaReady = mediaReady,
                                        buffering = buffering,
                                        mediaError = mediaError,
                                        modifier = stageMod,
                                        onToggle = onToggle,
                                        onRetry = onToggle,
                                    )
                                } else {
                                    SimStage(collection, episode, playing, modifier = stageMod, onToggle = onToggle)
                                }
                            }
                            // 底部控制栏
                            Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                            Column(Modifier.widthIn(max = 1040.dp).fillMaxWidth().padding(horizontal = 20.dp, vertical = 10.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(
                                        fmtClock(progressSec.toInt()),
                                        color = Color.White.copy(alpha = 0.78f),
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                    Spacer(Modifier.width(10.dp))
                                    KidProgress(
                                        progress = if (duration > 0) progressSec / duration else 0f,
                                        modifier = Modifier.weight(1f),
                                        track = Color.White.copy(alpha = 0.16f),
                                    )
                                    Spacer(Modifier.width(10.dp))
                                    Text(
                                        fmtClock(duration),
                                        color = Color.White.copy(alpha = 0.78f),
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                                Spacer(Modifier.height(14.dp))
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    PillButton(
                                        text = when {
                                            real && mediaError != null -> "↻ 重试"
                                            playing -> "⏸ 暂停"
                                            else -> "▶ 继续播放"
                                        },
                                        modifier = Modifier.weight(1f),
                                        background = Color.White,
                                        contentColor = InkColor,
                                        onClick = onToggle,
                                    )
                                    Spacer(Modifier.width(14.dp))
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text("今日还能看", color = Color.White.copy(alpha = 0.55f), fontSize = 11.sp)
                                        Text(
                                            fmtMinutesCn(vm.remainDailySec),
                                            color = OrangeMain,
                                            fontSize = 15.sp,
                                            fontWeight = FontWeight.ExtraBold
                                        )
                                    }
                                }
                                Spacer(Modifier.height(6.dp))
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
private fun CenterNote(
    icon: String? = null,
    title: String,
    subtitle: String? = null,
    loading: Boolean = false,
    actions: @Composable () -> Unit = {},
) {
    Column(
        Modifier.fillMaxSize().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        if (loading) {
            CircularProgressIndicator(color = OrangeMain, strokeWidth = 3.dp, modifier = Modifier.size(36.dp))
        }
        if (icon != null) Text(icon, fontSize = 56.sp)
        Spacer(Modifier.height(16.dp))
        Text(title, color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
        if (subtitle != null) {
            Spacer(Modifier.height(8.dp))
            Text(
                subtitle,
                color = Color.White.copy(alpha = 0.62f),
                fontSize = 13.sp,
                textAlign = TextAlign.Center
            )
        }
        Spacer(Modifier.height(20.dp))
        actions()
    }
}

@Composable
private fun RealStage(
    exo: ExoPlayer,
    playing: Boolean,
    mediaReady: Boolean,
    buffering: Boolean,
    mediaError: String?,
    modifier: Modifier = Modifier,
    onToggle: () -> Unit,
    onRetry: () -> Unit,
) {
    Box(modifier.clip(RoundedCornerShape(20.dp)), contentAlignment = Alignment.Center) {
        AndroidView(
            factory = { ctx ->
                PlayerView(ctx).apply {
                    useController = false
                    player = exo
                }
            },
            update = { it.player = exo },
            modifier = Modifier.matchParentSize()
        )
        // 播放中点击画面切换暂停/继续
        Box(
            Modifier
                .matchParentSize()
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                ) { onToggle() }
        )
        if (mediaError != null) {
            Box(
                Modifier.matchParentSize().background(Color.Black.copy(alpha = 0.72f)),
                contentAlignment = Alignment.Center
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("😢", fontSize = 44.sp)
                    Spacer(Modifier.height(10.dp))
                    Text("视频加载失败", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(4.dp))
                    Text("可检查网络或稍后重试", color = Color.White.copy(alpha = 0.6f), fontSize = 12.sp)
                    Spacer(Modifier.height(16.dp))
                    PillButton("↻ 重试", modifier = Modifier.width(140.dp), onClick = onRetry)
                }
            }
        } else if (playing && (!mediaReady || buffering)) {
            CircularProgressIndicator(
                color = OrangeMain,
                strokeWidth = 3.dp,
                modifier = Modifier.size(40.dp)
            )
        }
    }
}

@Composable
private fun SimStage(
    collection: CollectionItem,
    episode: EpisodeItem,
    playing: Boolean,
    modifier: Modifier = Modifier,
    onToggle: () -> Unit,
) {
    val from = parseColorSafe(episode.from ?: collection.from, Color(0xFFFFF0DC))
    val to = parseColorSafe(episode.to ?: collection.to, Color(0xFFFFD39E))
    val emoji = episode.emoji ?: collection.emoji

    Box(
        modifier
            .clip(RoundedCornerShape(20.dp))
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
            ) { onToggle() }
    ) {
            Box(Modifier.matchParentSize().background(Brush.linearGradient(listOf(from, to))))
            Box(
                Modifier
                    .size(120.dp)
                    .align(Alignment.BottomStart)
                    .offset(x = (-28).dp, y = 36.dp)
                    .clip(CircleShape)
                    .background(Color.White.copy(alpha = 0.22f))
            )
            Box(
                Modifier
                    .size(92.dp)
                    .align(Alignment.TopEnd)
                    .offset(x = 22.dp, y = (-18).dp)
                    .clip(CircleShape)
                    .background(Color.White.copy(alpha = 0.18f))
            )
            if (playing) {
                Text(
                    "✨", fontSize = 26.sp,
                    modifier = Modifier.align(Alignment.TopStart).padding(start = 26.dp, top = 22.dp).alpha(0.65f)
                )
                Text(
                    "⭐", fontSize = 24.sp,
                    modifier = Modifier.align(Alignment.BottomEnd).padding(end = 28.dp, bottom = 26.dp).alpha(0.65f)
                )
                Text(
                    "☁️", fontSize = 22.sp,
                    modifier = Modifier.align(Alignment.TopEnd).padding(end = 64.dp, top = 26.dp).alpha(0.6f)
                )
            }
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text(emoji, fontSize = 96.sp, modifier = Modifier.alpha(if (playing) 1f else 0.55f))
            }
            if (!playing) {
                Box(
                    Modifier.matchParentSize().background(Color.Black.copy(alpha = 0.32f)),
                    contentAlignment = Alignment.Center
                ) {
                    Text("▶️", fontSize = 54.sp)
                }
            }
    }
}
