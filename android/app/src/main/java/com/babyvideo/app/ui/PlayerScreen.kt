package com.babyvideo.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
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
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.data.CollectionItem
import com.babyvideo.app.data.Core
import com.babyvideo.app.data.EpisodeItem
import com.babyvideo.app.data.fmtClock
import com.babyvideo.app.data.fmtDuration
import com.babyvideo.app.data.fmtMinutesCn
import com.babyvideo.app.data.WatchProgress
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlin.math.round
import kotlin.math.roundToInt

// ============================================================
// 播放页：
// 1) 进入先调用 /api/gate/evaluate 做权威判定（Allow / DailyLock / OnceLimit / NotVisible）
// 2) 已上传视频（/api/media/ 或 http(s)）走 ExoPlayer 真实播放，演示数据走封面动效模拟播放
// 3) 计时只统计真实播放推进的时间（暂停/缓冲/跳转不计），实时上报 /api/usage
// 4) 拖动进度 / 本地断点续播 / 自动下一集；每日与单次到点始终优先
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
    onSwitch: (String) -> Unit,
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
    // 平台内嵌（B站 / YouTube / 腾讯 / 优酷 / 土豆 / 抖音等）走纯净 WebView，与 Web 端一致
    val isEmbed = episode.videoKind == "embed" && episode.videoEmbed.isNotEmpty()
    // 服务端代理与客户端直连均失败时回退纯净内嵌（与 Web / Harmony 端一致）
    var embedFallback by remember(episodeId) { mutableStateOf(false) }
    val embedFallbackState = rememberUpdatedState(embedFallback)
    val showEmbed = isEmbed || (embedFallback && episode.videoEmbed.isNotEmpty())
    val real = Core.isStreamable(episode.file) && !showEmbed

    // 平台内嵌无法观测 / 控制播放位置：不记录中途位置，仅在播完时标记已看完
    fun saveProgress(posSec: Int, durSec: Int, done: Boolean = false) {
        if (showEmbed && !done) return
        vm.watchProgress.save(episodeId, collection.id, posSec, durSec, done)
    }
    var orientation by remember(episodeId, episode.orientation, collection.orientation) {
        mutableStateOf(episode.orientation ?: collection.orientation)
    }
    val duration = episode.duration

    var showEpisodes by remember { mutableStateOf(false) }
    var gate by remember { mutableStateOf<GateState>(GateState.Checking) }
    var gateAttempt by remember { mutableStateOf(0) }

    // 内嵌播放器需用户点击起播（满足平台自动播放策略），与 Web 端初始状态一致
    var playing by remember(episodeId, isEmbed) { mutableStateOf(!isEmbed) }
    val savedProgress = remember(episodeId) { vm.watchProgress.get(episodeId) }
    // 平台内嵌无法定位到上次位置，跳过断点续播
    val resumeSec = if (!isEmbed && savedProgress != null &&
        !vm.watchProgress.isCompleted(savedProgress) &&
        savedProgress.posSec >= WatchProgress.RESUME_MIN_SEC
    ) savedProgress.posSec.toFloat() else 0f
    var progressSec by remember(episodeId) { mutableStateOf(resumeSec) }
    var mediaDurationSec by remember(episodeId) { mutableStateOf(duration.toFloat()) }
    var seeking by remember(episodeId) { mutableStateOf(false) }
    val seekingState = rememberUpdatedState(seeking)
    var resumed by remember(episodeId) { mutableStateOf(false) }
    var completed by remember(episodeId) { mutableStateOf(false) }
    var autoNext by remember(episodeId) { mutableStateOf(vm.watchProgress.autoNext) }
    var resumeHint by remember(episodeId) { mutableStateOf("") }
    var mediaReady by remember { mutableStateOf(false) }
    var mediaEnded by remember { mutableStateOf(false) }
    var mediaError by remember { mutableStateOf<String?>(null) }
    var buffering by remember { mutableStateOf(false) }
    var retryTick by remember { mutableStateOf(0) }
    var navigated by remember { mutableStateOf(false) }
    // 服务端代理失败时自动回退到视频直连源（如央视 CDN，公网主机出口 IP 可能被拒）
    var directFallback by remember(episodeId) { mutableStateOf(false) }
    val directFallbackState = rememberUpdatedState(directFallback)

    val exo: ExoPlayer? = remember(episodeId, real) {
        if (real) ExoPlayer.Builder(context).build() else null
    }
    val seekMax = if (real && mediaDurationSec > 0f) mediaDurationSec else duration.toFloat()
    val canSeek = !showEmbed && (real || duration > 0)
    val nextEp = vm.watchProgress.nextPlayable(vm.episodesOf(collection.id), episodeId)

    LaunchedEffect(resumeHint) {
        if (resumeHint.isNotEmpty()) {
            delay(2400)
            resumeHint = ""
        }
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
                    if (playbackState == Player.STATE_READY && exo.duration > 0) {
                        mediaDurationSec = exo.duration / 1000f
                        // 元数据就绪后跳到本机上次观看位置（仅一次）
                        if (!resumed && !showEmbed) {
                            resumed = true
                            val saved = vm.watchProgress.get(episodeId)
                            if (saved != null &&
                                !vm.watchProgress.isCompleted(saved) &&
                                saved.posSec >= WatchProgress.RESUME_MIN_SEC
                            ) {
                                val target = minOf(
                                    saved.posSec.toLong() * 1000L,
                                    (exo.duration - 2000L).coerceAtLeast(0L)
                                )
                                if (target > 0) {
                                    exo.seekTo(target)
                                    progressSec = target / 1000f
                                    resumeHint = "已从上次位置 ${fmtClock(saved.posSec)} 继续"
                                }
                            }
                        }
                    }
                }

                override fun onPlayerError(error: PlaybackException) {
                    val fallback = episode.videoStream
                    val canDirect = episode.file.startsWith("/api/video/") &&
                        (fallback.startsWith("http://") || fallback.startsWith("https://"))
                    if (!directFallbackState.value && canDirect) {
                        // 代理彻底失败（如公网主机出口 IP 被 CDN 拒绝）时切换客户端直连
                        directFallback = true
                        mediaError = null
                        return
                    }
                    // 代理与直连均失败：有内嵌地址则回退纯净内嵌（与 Web / Harmony 端一致）
                    if (!embedFallbackState.value &&
                        episode.videoKind != "embed" && episode.videoEmbed.isNotEmpty()
                    ) {
                        embedFallback = true
                        playing = false
                        mediaError = null
                        return
                    }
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

    // 放行后装载片源（重试或切换直连时重新 prepare）
    LaunchedEffect(gate, exo, retryTick, directFallback) {
        if (gate is GateState.Allowed && exo != null) {
            mediaError = null
            mediaEnded = false
            mediaReady = false
            val fallback = episode.videoStream
            val useDirect = directFallback &&
                (fallback.startsWith("http://") || fallback.startsWith("https://"))
            val src = if (useDirect) fallback else vm.absoluteUrl(episode.file)
            // 代理地址 /api/video/<id> 没有 .m3u8 后缀，ExoPlayer 仅凭 URL 推断会把 HLS 当成普通进度流；
            // 按分集类型/视频源显式指定 MIME，确保 HLS 走 HlsMediaSource，不再依赖直连回退
            val isHls = useDirect || episode.videoKind == "hls" ||
                episode.videoStream.contains(".m3u8", ignoreCase = true) ||
                episode.file.contains(".m3u8", ignoreCase = true)
            val itemBuilder = MediaItem.Builder().setUri(src)
            if (isHls) itemBuilder.setMimeType(MimeTypes.APPLICATION_M3U8)
            exo.setMediaItem(itemBuilder.build())
            exo.prepare()
            exo.playWhenReady = playing
        }
    }

    // 播放/暂停意图同步到播放器
    LaunchedEffect(playing, gate, exo) {
        if (gate is GateState.Allowed && exo != null) exo.playWhenReady = playing
    }

    // 播完决策：每日/单次到点优先，否则按开关自动下一集；同时标记本机已看完
    val onEpisodeDone: () -> Unit = {
        if (!completed && gate is GateState.Allowed) {
            completed = true
            saveProgress(seekMax.roundToInt(), seekMax.roundToInt(), true)
            if (vm.dailyLimitSec > 0 && (vm.dailyLocked || vm.remainDailySec <= 0)) {
                onEnd("daily")
            } else if (vm.onceLimitSec > 0 && vm.remainOnceSec <= 0) {
                onEnd("rest")
            } else if (autoNext && nextEp != null) {
                onSwitch(nextEp.id)
            } else {
                onEnd("done")
            }
        }
    }

    // 2) 真实视频计时：按 currentTime 前进累计观看时长；拖动期间不计入时长
    LaunchedEffect(gate, exo) {
        val player = exo ?: return@LaunchedEffect
        if (gate !is GateState.Allowed) return@LaunchedEffect
        var lastPos = player.currentPosition
        var acc = 0.0
        var lastSave = 0L
        try {
            while (isActive) {
                delay(250)
                val posMs = player.currentPosition
                val delta = (posMs - lastPos) / 1000.0
                lastPos = posMs
                if (player.duration > 0) mediaDurationSec = player.duration / 1000f
                if (!seekingState.value) progressSec = posMs / 1000f
                val st = player.playbackState
                val counting = (player.isPlaying && st == Player.STATE_READY) || st == Player.STATE_ENDED
                if (!counting || seekingState.value) continue
                if (delta <= 0.0 || delta > 1.5) continue
                acc += delta
                val whole = acc.toInt()
                if (whole >= 1) {
                    acc -= whole
                    vm.reportUsage(whole)
                }
                val now = System.currentTimeMillis()
                if (now - lastSave >= 3000) {
                    lastSave = now
                    val durSec = if (player.duration > 0) player.duration / 1000f else seekMax
                    saveProgress((posMs / 1000f).roundToInt(), durSec.roundToInt())
                }
            }
        } finally {
            // 离开或切集时结算不足 1 秒的尾数
            val tail = round(acc).toInt()
            if (tail > 0) vm.reportUsage(tail)
            val durSec = if (player.duration > 0) player.duration / 1000f else seekMax
            if (!completed) saveProgress(progressSec.roundToInt(), durSec.roundToInt())
        }
    }

    // 3) 模拟播放计时（演示数据）：每秒推进 1 秒
    LaunchedEffect(gate, exo) {
        if (exo != null || gate !is GateState.Allowed) return@LaunchedEffect
        var lastSave = 0L
        while (isActive) {
            delay(1000)
            if (!playing) continue
            if (progressSec >= duration.toFloat()) break
            progressSec += 1f
            vm.reportUsage(1)
            val now = System.currentTimeMillis()
            if (now - lastSave >= 3000) {
                lastSave = now
                saveProgress(progressSec.roundToInt(), duration)
            }
        }
        if (!completed) saveProgress(progressSec.roundToInt(), duration)
    }

    // 4) 闸门到点 / 播完 → 结束页或自动下一集
    LaunchedEffect(gate, progressSec, mediaEnded, vm.dailyUsedSec, vm.sessionUsedSec, vm.dailyLocked, onEpisodeDone) {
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
                onEpisodeDone()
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
            // 重试前保存当前位置，重新装载后由 STATE_READY 按断点续播跳回
            if (!completed) saveProgress(progressSec.roundToInt(), seekMax.roundToInt())
            resumed = false
            playing = true
            mediaError = null
            // 直连也失败时重试先回到服务端代理（服务端可能已恢复）
            directFallback = false
            embedFallback = false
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
                Modifier.widthIn(max = 1120.dp).fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                BackButton(onBack = onBack, dark = true)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(
                        collection.title,
                        color = Color.White.copy(alpha = 0.6f),
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        "第 ${episode.no} 集 · ${episode.title}",
                        color = Color.White,
                        fontSize = 19.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Box(
                    Modifier
                        .height(48.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(Color.White.copy(alpha = 0.16f))
                        .clickable {
                            orientation = if (orientation == "portrait") "landscape" else "portrait"
                        }
                        .padding(horizontal = 12.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        if (orientation == "portrait") "▯ 竖屏" else "▭ 横屏",
                        color = Color.White,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold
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
                                if (showEmbed) {
                                    EmbedStage(
                                        url = episode.videoEmbed,
                                        playing = playing,
                                        poster = episode.cover ?: collection.cover,
                                        emoji = episode.emoji ?: collection.emoji,
                                        from = episode.from ?: collection.from,
                                        to = episode.to ?: collection.to,
                                        modifier = stageMod,
                                        onToggle = onToggle,
                                    )
                                } else if (exo != null) {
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
                            // 底部控制面板（与 Web / Harmony 统一圆角深色面板）
                            Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                                Column(
                                    Modifier
                                        .widthIn(max = 1120.dp)
                                        .fillMaxWidth()
                                        .padding(horizontal = 16.dp, vertical = 8.dp)
                                        .clip(RoundedCornerShape(24.dp))
                                        .background(Color(0xFF1E2730))
                                        .padding(horizontal = 16.dp, vertical = 12.dp)
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Text(
                                            fmtClock(progressSec.toInt()),
                                            color = Color.White.copy(alpha = 0.85f),
                                            fontSize = 14.sp,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                        Spacer(Modifier.width(10.dp))
                                        if (canSeek) {
                                            val maxSec = seekMax.coerceAtLeast(1f)
                                            Slider(
                                                value = progressSec.coerceIn(0f, maxSec),
                                                onValueChange = { v ->
                                                    seeking = true
                                                    progressSec = v.coerceIn(0f, maxSec)
                                                },
                                                onValueChangeFinished = {
                                                    seeking = false
                                                    // 拖动过程中只更新展示值，松手后再真正跳转，避免高频 seek
                                                    exo?.seekTo((progressSec * 1000f).toLong())
                                                    saveProgress(progressSec.roundToInt(), seekMax.roundToInt())
                                                },
                                                valueRange = 0f..maxSec,
                                                colors = SliderDefaults.colors(
                                                    thumbColor = Color.White,
                                                    activeTrackColor = BrandBlue,
                                                    inactiveTrackColor = Color.White.copy(alpha = 0.22f),
                                                ),
                                                modifier = Modifier.weight(1f).height(36.dp),
                                            )
                                        } else {
                                            KidProgress(
                                                progress = if (duration > 0) progressSec / duration else 0f,
                                                modifier = Modifier.weight(1f),
                                                track = Color.White.copy(alpha = 0.2f),
                                                start = BrandBlue,
                                                end = BrandBlue,
                                                height = 8.dp,
                                            )
                                        }
                                        Spacer(Modifier.width(10.dp))
                                        Text(
                                            fmtClock(seekMax.roundToInt()),
                                            color = Color.White.copy(alpha = 0.85f),
                                            fontSize = 14.sp,
                                            fontWeight = FontWeight.SemiBold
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
                                            background = BrandBlue,
                                            contentColor = Color.White,
                                            height = 60.dp,
                                            onClick = onToggle,
                                        )
                                        Spacer(Modifier.width(10.dp))
                                        Box(
                                            Modifier
                                                .height(60.dp)
                                                .clip(RoundedCornerShape(20.dp))
                                                .background(Color.White.copy(alpha = 0.16f))
                                                .clickable { showEpisodes = true }
                                                .padding(horizontal = 16.dp),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Text("📺 选集", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                                        }
                                    }
                                    Spacer(Modifier.height(10.dp))
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Box(
                                            Modifier.clip(RoundedCornerShape(12.dp))
                                                .background(
                                                    if (autoNext) BrandBlue.copy(alpha = 0.28f)
                                                    else Color.White.copy(alpha = 0.1f)
                                                )
                                                .clickable {
                                                    autoNext = !autoNext
                                                    vm.watchProgress.autoNext = autoNext
                                                }
                                                .padding(horizontal = 10.dp, vertical = 5.dp)
                                        ) {
                                            Text(
                                                "⏭ 自动下一集 ${if (autoNext) "开" else "关"}",
                                                color = Color.White,
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.SemiBold
                                            )
                                        }
                                        Box(
                                            Modifier.clip(RoundedCornerShape(12.dp))
                                                .background(Color.White.copy(alpha = 0.1f))
                                                .padding(horizontal = 10.dp, vertical = 5.dp)
                                        ) {
                                            Text(
                                                "单次还能看 ${fmtMinutesCn(vm.remainOnceSec)}",
                                                color = Color.White.copy(alpha = 0.85f),
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.SemiBold
                                            )
                                        }
                                        Box(
                                            Modifier.clip(RoundedCornerShape(12.dp))
                                                .background(Color.White.copy(alpha = 0.1f))
                                                .padding(horizontal = 10.dp, vertical = 5.dp)
                                        ) {
                                            Text(
                                                "今日剩余 ${fmtMinutesCn(vm.remainDailySec)}",
                                                color = Color.White.copy(alpha = 0.85f),
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.SemiBold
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
        if (resumeHint.isNotEmpty()) {
            Box(
                Modifier.fillMaxSize().padding(24.dp),
                contentAlignment = Alignment.Center
            ) {
                Box(
                    Modifier.clip(RoundedCornerShape(18.dp))
                        .background(Color.Black.copy(alpha = 0.75f))
                        .padding(horizontal = 20.dp, vertical = 12.dp)
                ) {
                    Text(resumeHint, color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }
        if (showEpisodes) {
            EpisodeSheet(
                vm = vm,
                collection = collection,
                currentId = episodeId,
                autoNext = autoNext,
                onClose = { showEpisodes = false },
                onPick = { eid ->
                    showEpisodes = false
                    if (eid != episodeId) onSwitch(eid)
                },
            )
        }
    }
}

@Composable
private fun EpisodeSheet(
    vm: BabyViewModel,
    collection: CollectionItem,
    currentId: String,
    autoNext: Boolean,
    onClose: () -> Unit,
    onPick: (String) -> Unit,
) {
    val eps = vm.episodesOf(collection.id)
    Box(
        Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = 0.65f))
            .clickable { onClose() },
        contentAlignment = Alignment.BottomCenter
    ) {
        Column(
            Modifier
                .fillMaxWidth()
                .widthIn(max = 720.dp)
                .clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
                .background(Color.White)
                .clickable {}
                .padding(horizontal = 16.dp, vertical = 18.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("选集", fontSize = 14.sp, color = MutedColor, fontWeight = FontWeight.SemiBold)
                    Text(collection.title, fontSize = 20.sp, color = InkColor, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(
                        "共 ${eps.size} 集 · 点击分集立即切换" +
                            if (autoNext) " · 播完自动下一集" else " · 自动下一集已关闭",
                        fontSize = 14.sp, color = SubColor, fontWeight = FontWeight.SemiBold
                    )
                }
                Box(
                    Modifier.size(48.dp).clip(CircleShape).background(Color(0xFFF1F5F9)).clickable { onClose() },
                    contentAlignment = Alignment.Center
                ) { Text("✕", color = SubColor, fontSize = 18.sp, fontWeight = FontWeight.Bold) }
            }
            Spacer(Modifier.height(12.dp))
            Column(
                Modifier.height(360.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                if (eps.isEmpty()) {
                    Text("📼 这个合集还没有分集", color = SubColor, fontSize = 16.sp, modifier = Modifier.padding(vertical = 24.dp))
                } else {
                    eps.forEach { e ->
                        val canPlay = e.playable && e.file.isNotEmpty()
                        val current = e.id == currentId
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .alpha(if (canPlay) 1f else 0.6f)
                                .clip(RoundedCornerShape(20.dp))
                                .background(if (current) BrandBlueSoft else Color.White)
                                .border(2.dp, if (current) BrandBlue else LineColor, RoundedCornerShape(20.dp))
                                .clickable(enabled = canPlay && !current) { onPick(e.id) }
                                .padding(10.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Box(Modifier.width(if ((e.orientation ?: collection.orientation) == "portrait") 42.dp else 76.dp)) {
                                CoverImage(
                                    vm = vm,
                                    cover = e.cover ?: collection.cover,
                                    emoji = e.emoji ?: collection.emoji,
                                    from = e.from ?: collection.from,
                                    to = e.to ?: collection.to,
                                    orientation = e.orientation ?: collection.orientation,
                                    modifier = Modifier.fillMaxWidth(),
                                    emojiSp = 18,
                                    radius = 12.dp,
                                )
                            }
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text("第 ${e.no} 集 · ${e.title}", fontSize = 16.sp, color = InkColor, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis, lineHeight = 22.sp)
                                Spacer(Modifier.height(3.dp))
                                Text(if (canPlay) fmtDuration(e.duration) else "还没有内容", fontSize = 14.sp, color = SubColor, fontWeight = FontWeight.SemiBold)
                            }
                            Spacer(Modifier.width(8.dp))
                            when {
                                current -> Text("● 播放中", color = BrandBlueDeep, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                                canPlay -> Box(
                                    Modifier.size(44.dp).clip(CircleShape).background(BrandBlue),
                                    contentAlignment = Alignment.Center
                                ) { Text("▶", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Bold) }
                                else -> Text("🔒", color = MutedColor, fontSize = 18.sp)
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
            CircularProgressIndicator(color = BrandBlue, strokeWidth = 4.dp, modifier = Modifier.size(40.dp))
        }
        if (icon != null) Text(icon, fontSize = 56.sp)
        Spacer(Modifier.height(16.dp))
        Text(title, color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center)
        if (subtitle != null) {
            Spacer(Modifier.height(8.dp))
            Text(
                subtitle,
                color = Color.White.copy(alpha = 0.7f),
                fontSize = 15.sp,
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
    Box(modifier.clip(RoundedCornerShape(24.dp)), contentAlignment = Alignment.Center) {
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
                color = BrandBlue,
                strokeWidth = 4.dp,
                modifier = Modifier.size(44.dp)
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
            .clip(RoundedCornerShape(24.dp))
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
                    Modifier.matchParentSize().background(Color.Black.copy(alpha = 0.35f)),
                    contentAlignment = Alignment.Center
                ) {
                    Box(
                        Modifier.size(76.dp).clip(CircleShape).background(BrandBlue),
                        contentAlignment = Alignment.Center
                    ) { Text("▶", color = Color.White, fontSize = 30.sp, fontWeight = FontWeight.Bold) }
                }
            }
    }
}
