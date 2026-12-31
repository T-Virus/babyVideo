package com.babyvideo.app.ui

import android.app.Activity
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
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.PlaybackParameters
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.trackselection.DefaultTrackSelector
import androidx.media3.ui.PlayerView
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.data.CollectionItem
import com.babyvideo.app.data.Core
import com.babyvideo.app.data.EpisodeItem
import com.babyvideo.app.data.PlaybackManifest
import com.babyvideo.app.data.episodeRangeIndex
import com.babyvideo.app.data.episodeRanges
import com.babyvideo.app.data.fmtClock
import com.babyvideo.app.data.WatchProgress
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlin.math.round
import kotlin.math.roundToInt

/** 分集字段为空时回退合集字段（空字符串也视为不存在） */
private fun pick(first: String?, fallback: String): String =
    first?.takeIf { it.isNotEmpty() } ?: fallback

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
        KdSkyBackground {
            Column(
                Modifier
                    .widthIn(max = 560.dp)
                    .fillMaxSize()
                    .statusBarsPadding()
                    .navigationBarsPadding()
                    .padding(horizontal = 16.dp)
            ) {
                KdSubHead(eyebrow = "播放", title = "找不到这一集", onBack = onBack)
                Spacer(Modifier.height(8.dp))
                Box(
                    Modifier
                        .fillMaxWidth()
                        .weight(1f)
                        .clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
                        .background(Brush.verticalGradient(listOf(KdPaperTop, KdPaperBottom))),
                    contentAlignment = Alignment.Center,
                ) {
                    KdStateCard(
                        art = com.babyvideo.app.R.drawable.kid_moon,
                        title = "找不到这一集",
                        desc = "可能已被删除或链接有误，回去挑别的故事吧。",
                        actions = listOf("返回" to onBack),
                    )
                }
            }
        }
        return
    }

    val context = LocalContext.current
    val view = LocalView.current
    val lifecycleOwner = LocalLifecycleOwner.current
    // B 站由服务端解析真实视频流并代理输出，不走 player.bilibili.com 跨域内嵌
    // （其 mbplayer.html 在非 bilibili.com 域名下会向父窗口写 window.player 抛 SecurityError）
    val isBilibili = episode.videoPlatform.equals("bilibili", ignoreCase = true) ||
        episode.videoUrl.contains("bilibili.com", ignoreCase = true)
    // 其余平台内嵌（YouTube / 腾讯 / 优酷 / 土豆 / 抖音等）走纯净 WebView，与 Web 端一致
    val isEmbed = !isBilibili && episode.videoKind == "embed" && episode.videoEmbed.isNotEmpty()
    // 服务端代理与客户端直连均失败时回退纯净内嵌（与 Web / Harmony 端一致）
    var embedFallback by remember(episodeId) { mutableStateOf(false) }
    val embedFallbackState = rememberUpdatedState(embedFallback)
    val showEmbed = isEmbed || (!isBilibili && embedFallback && episode.videoEmbed.isNotEmpty())
    val real = Core.isStreamable(episode.file) && !showEmbed

    // 平台内嵌无法观测 / 控制播放位置：不记录中途位置，仅在播完时标记已看完
    fun saveProgress(posSec: Int, durSec: Int, done: Boolean = false) {
        if (showEmbed && !done) return
        vm.watchProgress.save(episodeId, collection.id, posSec, durSec, done)
        vm.syncProgress(done)
    }
    val duration = episode.duration

    var showEpisodes by remember { mutableStateOf(false) }
    var manifest by remember(episodeId) { mutableStateOf<PlaybackManifest?>(null) }
    var qualityId by remember(episodeId) { mutableStateOf(vm.playerQuality) }
    var speed by remember(episodeId) { mutableStateOf(vm.playerSpeed) }
    var qualitySwitch by remember(episodeId) { mutableStateOf(false) }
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
    var resumed by remember(episodeId) { mutableStateOf(false) }
    var completed by remember(episodeId) { mutableStateOf(false) }
    var resumeHint by remember(episodeId) { mutableStateOf("") }
    var mediaReady by remember { mutableStateOf(false) }
    var mediaEnded by remember { mutableStateOf(false) }
    var mediaError by remember { mutableStateOf<String?>(null) }
    var buffering by remember { mutableStateOf(false) }
    var retryTick by remember { mutableStateOf(0) }
    var navigated by remember { mutableStateOf(false) }
    // 进入播放页即沉浸全屏，控制栏自动隐藏，轻点画面唤出
    var controlsVisible by remember(episodeId) { mutableStateOf(true) }
    // 服务端代理失败时自动回退到视频直连源（如央视 CDN，公网主机出口 IP 可能被拒）
    var directFallback by remember(episodeId) { mutableStateOf(false) }
    val directFallbackState = rememberUpdatedState(directFallback)

    val exo: ExoPlayer? = remember(episodeId, real) {
        if (real) {
            // 多码率 HLS 优先最高支持码率，与服务端 master 定档及 Web / Harmony 端策略一致，
            // 避免 ExoPlayer 按屏幕尺寸或网络估算从低档起播
            val selector = DefaultTrackSelector(context).apply {
                setParameters(buildUponParameters().setForceHighestSupportedBitrate(true))
            }
            ExoPlayer.Builder(context).setTrackSelector(selector).build()
        } else null
    }
    val seekMax = if (real && mediaDurationSec > 0f) mediaDurationSec else duration.toFloat()
    val siblings = vm.episodesOf(collection.id)
    val sheetRanges = episodeRanges<EpisodeItem>(siblings) { it.no }
    val sheetInitialRange = if (sheetRanges.isNotEmpty()) episodeRangeIndex(sheetRanges, episode.no) + 1 else 0
    val nextEp = vm.watchProgress.nextPlayable(siblings, episodeId)
    val prevEp = vm.watchProgress.prevPlayable(siblings, episodeId)
    val activeSrc = manifest?.urlFor(qualityId).takeIf { !it.isNullOrBlank() } ?: episode.file

    // 加载服务端统一播放源清单，与 Web / HarmonyOS 共用清晰度档位
    LaunchedEffect(episodeId) {
        try {
            val m = vm.playbackManifest(episodeId)
            manifest = m
            qualityId = if (m.hasQuality(vm.playerQuality)) vm.playerQuality else "auto"
            speed = vm.playerSpeed
        } catch (_: Exception) {
            manifest = null
            qualityId = "auto"
        }
    }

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

    // 进入播放页默认全屏：隐藏系统栏并让画面铺满整个屏幕，退出时恢复
    val activity = context as? Activity
    val window = activity?.window
    val configOrientation = LocalConfiguration.current.orientation
    DisposableEffect(window) {
        if (window != null) {
            WindowCompat.setDecorFitsSystemWindows(window, false)
            val controller = WindowInsetsControllerCompat(window, window.decorView)
            controller.hide(WindowInsetsCompat.Type.systemBars())
            controller.systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
        onDispose {
            if (window != null) {
                WindowCompat.setDecorFitsSystemWindows(window, true)
                WindowInsetsControllerCompat(window, window.decorView)
                    .show(WindowInsetsCompat.Type.systemBars())
            }
        }
    }
    // 手持方向变化后系统可能重新显示系统栏，立即重新进入沉浸全屏
    DisposableEffect(window, configOrientation) {
        if (window != null) {
            WindowCompat.setDecorFitsSystemWindows(window, false)
            val controller = WindowInsetsControllerCompat(window, window.decorView)
            controller.hide(WindowInsetsCompat.Type.systemBars())
            controller.systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
        onDispose { }
    }

    LaunchedEffect(controlsVisible, showEpisodes) {
        if (controlsVisible && !showEpisodes) {
            delay(3000)
            controlsVisible = false
        }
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
                            val switching = qualitySwitch
                            qualitySwitch = false
                            val resumeFrom = if (switching) progressSec.toLong()
                            else if (saved != null &&
                                !vm.watchProgress.isCompleted(saved) &&
                                saved.posSec >= WatchProgress.RESUME_MIN_SEC
                            ) saved.posSec.toLong() else 0L
                            val target = minOf(
                                resumeFrom * 1000L,
                                (exo.duration - 2000L).coerceAtLeast(0L)
                            )
                            if (target > 0) {
                                exo.seekTo(target)
                                progressSec = target / 1000f
                                if (!switching && saved != null) {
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
                    // B 站例外：签名过期由服务端重解析，不回退跨域内嵌播放器
                    val isBili = episode.videoPlatform.equals("bilibili", ignoreCase = true) ||
                        episode.videoUrl.contains("bilibili.com", ignoreCase = true)
                    if (!isBili && !embedFallbackState.value &&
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
    LaunchedEffect(gate, exo, retryTick, directFallback, activeSrc) {
        if (gate is GateState.Allowed && exo != null) {
            mediaError = null
            mediaEnded = false
            mediaReady = false
            val fallback = episode.videoStream
            val useDirect = directFallback &&
                (fallback.startsWith("http://") || fallback.startsWith("https://"))
            val src = if (useDirect) fallback else vm.absoluteUrl(activeSrc)
            // 代理地址 /api/video/<id> 没有 .m3u8 后缀，ExoPlayer 仅凭 URL 推断会把 HLS 当成普通进度流；
            // 按分集类型/视频源显式指定 MIME，确保 HLS 走 HlsMediaSource，不再依赖直连回退
            val isHls = episode.videoKind == "hls" ||
                episode.videoStream.contains(".m3u8", ignoreCase = true) ||
                episode.file.contains(".m3u8", ignoreCase = true) ||
                episode.videoUrl.contains(".m3u8", ignoreCase = true) ||
                (useDirect && fallback.contains(".m3u8", ignoreCase = true))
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

    // 倍速同步到 ExoPlayer（与 Web / HarmonyOS 统一）
    LaunchedEffect(speed, exo) {
        if (exo != null) exo.playbackParameters = PlaybackParameters(speed)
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
            } else if (vm.watchProgress.autoNext && nextEp != null) {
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
        val revealControls = { controlsVisible = !controlsVisible }
        // 全屏画面：轻点画面只唤出/收起控制栏，不会误暂停，小朋友可直接观看
        Box(
            Modifier.fillMaxSize().clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = revealControls
            )
        ) {
            when (val g = gate) {
                is GateState.Checking -> CenterNote(loading = true, title = "正在确认今天能不能看…")

                is GateState.Failed -> KdSkyBackground {
                    Column(
                        Modifier
                            .widthIn(max = 560.dp)
                            .fillMaxSize()
                            .statusBarsPadding()
                            .navigationBarsPadding()
                            .padding(horizontal = 16.dp)
                    ) {
                        KdSubHead(eyebrow = "播放", title = "暂时无法连接服务端", onBack = onBack)
                        Spacer(Modifier.height(8.dp))
                        Box(
                            Modifier
                                .fillMaxWidth()
                                .weight(1f)
                                .clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
                                .background(Brush.verticalGradient(listOf(KdPaperTop, KdPaperBottom))),
                            contentAlignment = Alignment.Center,
                        ) {
                            KdStateCard(
                                art = com.babyvideo.app.R.drawable.kid_moon,
                                title = "暂时无法连接服务端",
                                desc = g.message,
                                actions = listOf(
                                    "重新试试" to { gateAttempt += 1 },
                                    "返回" to onBack,
                                ),
                            )
                        }
                    }
                }

                is GateState.Blocked -> if (g.reason == "invisible") {
                    KdSkyBackground {
                        Column(
                            Modifier
                                .widthIn(max = 560.dp)
                                .fillMaxSize()
                                .statusBarsPadding()
                                .navigationBarsPadding()
                                .padding(horizontal = 16.dp)
                        ) {
                            KdSubHead(eyebrow = "播放", title = "这一集暂时不能看", onBack = onBack)
                            Spacer(Modifier.height(8.dp))
                            Box(
                                Modifier
                                    .fillMaxWidth()
                                    .weight(1f)
                                    .clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
                                    .background(Brush.verticalGradient(listOf(KdPaperTop, KdPaperBottom))),
                                contentAlignment = Alignment.Center,
                            ) {
                                KdStateCard(
                                    art = com.babyvideo.app.R.drawable.kid_moon,
                                    title = "这一集暂时不能看",
                                    desc = "换个适合宝宝的动画吧。",
                                    actions = listOf(
                                        "返回合集" to onBack,
                                    ),
                                )
                            }
                        }
                    }
                } else {
                    CenterNote(
                        loading = true,
                        title = if (g.reason == "daily") "今天的时间用完啦" else "这一集的时间到啦",
                    )
                }

                is GateState.Allowed -> {
                    // 全屏黑底舞台：画面铺满视口等比居中，控制层以渐变悬浮，无卡片边框
                    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        val stageMod = Modifier.fillMaxSize()
                        if (showEmbed) {
                            EmbedStage(
                                vm = vm,
                                url = episode.videoEmbed,
                                playing = playing,
                                poster = pick(episode.cover, collection.cover),
                                fallbackPoster = collection.cover,
                                emoji = pick(episode.emoji, collection.emoji),
                                from = pick(episode.from, collection.from),
                                to = pick(episode.to, collection.to),
                                modifier = stageMod,
                                onToggle = revealControls,
                            )
                        } else if (exo != null) {
                            RealStage(
                                exo = exo,
                                playing = playing,
                                mediaReady = mediaReady,
                                buffering = buffering,
                                mediaError = mediaError,
                                modifier = stageMod,
                                onToggle = revealControls,
                                onRetry = onToggle,
                            )
                        } else {
                            SimStage(collection, episode, playing, modifier = stageMod, onToggle = revealControls)
                        }
                    }
                }
            }
        }
        if (controlsVisible) {
            // 顶部控制层：返回 + 当前故事 + 今日剩余时间
            Row(
                Modifier
                    .align(Alignment.TopCenter)
                    .fillMaxWidth()
                    .background(Brush.verticalGradient(listOf(Color(0xCC0B0F14), Color.Transparent)))
                    .statusBarsPadding()
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    Modifier
                        .size(44.dp)
                        .clip(CircleShape)
                        .background(Color.White.copy(alpha = 0.16f))
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null,
                            onClick = onBack,
                        ),
                    contentAlignment = Alignment.Center,
                ) {
                    PlayerIconGlyph(PlayerIcon.Back, color = Color.White, iconSize = 19.dp)
                }
                Column(
                    Modifier.weight(1f).padding(horizontal = 10.dp),
                    horizontalAlignment = Alignment.Start
                ) {
                    Text(
                        collection.title,
                        color = Color.White.copy(alpha = 0.70f),
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Spacer(Modifier.height(1.dp))
                    Text(
                        "第 ${episode.no} 集 · ${episode.title}",
                        color = Color.White,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                val remainLabel = if (vm.dailyLocked || vm.remainDailySec <= 0) {
                    "今日时间用完"
                } else {
                    "今日还剩 ${kotlin.math.ceil(vm.remainDailySec / 60.0).toInt().coerceAtLeast(1)} 分钟"
                }
                Box(
                    Modifier
                        .clip(RoundedCornerShape(999.dp))
                        .background(Color(0x73000000))
                        .padding(horizontal = 11.dp, vertical = 7.dp)
                ) {
                    Text(remainLabel, color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.ExtraBold, maxLines = 1)
                }
            }
            // 底部控制层：宝宝只看到 播放/暂停（最大）· 上一集 · 下一集 · 进度条 · 选故事
            Box(
                Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .background(
                        Brush.verticalGradient(
                            listOf(Color.Transparent, Color(0x99000000), Color(0xE6000000))
                        )
                    )
                    .navigationBarsPadding()
                    .padding(horizontal = 22.dp)
                    .padding(top = 14.dp, bottom = 20.dp)
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Row(
                        Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        if (prevEp != null) {
                            RoundControl(PlayerIcon.Prev) { onSwitch(prevEp.id) }
                            Spacer(Modifier.width(26.dp))
                        }
                        MainControl(
                            icon = when {
                                real && mediaError != null -> PlayerIcon.Retry
                                playing -> PlayerIcon.Pause
                                else -> PlayerIcon.Play
                            },
                            onClick = onToggle,
                        )
                        if (nextEp != null) {
                            Spacer(Modifier.width(26.dp))
                            RoundControl(PlayerIcon.Next) { onSwitch(nextEp.id) }
                        }
                    }
                    Spacer(Modifier.height(18.dp))
                    val totalSec = if (duration > 0) duration.toFloat() else seekMax
                    val pct = if (totalSec > 0f) (progressSec / totalSec).coerceIn(0f, 1f) else 0f
                    BoxWithConstraints(Modifier.fillMaxWidth().height(18.dp)) {
                        val barW = maxWidth
                        Box(
                            Modifier
                                .fillMaxWidth()
                                .height(6.dp)
                                .align(Alignment.CenterStart)
                                .clip(RoundedCornerShape(999.dp))
                                .background(Color.White.copy(alpha = 0.24f))
                        )
                        Box(
                            Modifier
                                .fillMaxWidth(pct)
                                .height(6.dp)
                                .align(Alignment.CenterStart)
                                .clip(RoundedCornerShape(999.dp))
                                .background(Brush.horizontalGradient(listOf(KdCoralLight, KdCoral)))
                        )
                        Box(
                            Modifier
                                .align(Alignment.CenterStart)
                                .offset(x = ((barW - 14.dp) * pct).coerceAtLeast(0.dp))
                                .size(14.dp)
                                .clip(CircleShape)
                                .background(Color(0xFFFFFDF7))
                                .border(2.dp, KdCoral, CircleShape)
                        )
                    }
                    Spacer(Modifier.height(4.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(
                            fmtClock(progressSec.roundToInt()),
                            color = Color.White.copy(alpha = 0.78f),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            fmtClock(totalSec.roundToInt()),
                            color = Color.White.copy(alpha = 0.78f),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                    Spacer(Modifier.height(12.dp))
                    val pickShape = RoundedCornerShape(999.dp)
                    Row(
                        Modifier
                            .height(48.dp)
                            .clip(pickShape)
                            .background(Color.White.copy(alpha = 0.12f))
                            .border(1.dp, Color.White.copy(alpha = 0.30f), pickShape)
                            .clickable { showEpisodes = true }
                            .padding(horizontal = 22.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        PlayerIconGlyph(PlayerIcon.Episodes, color = Color.White, iconSize = 17.dp)
                        Spacer(Modifier.width(8.dp))
                        Text("选故事", color = Color.White, fontSize = 14.5.sp, fontWeight = FontWeight.ExtraBold)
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
                    Modifier.clip(RoundedCornerShape(999.dp))
                        .background(Color(0xE65B3720))
                        .padding(horizontal = 20.dp, vertical = 11.dp)
                ) {
                    Text(
                        resumeHint,
                        color = Color.White,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.SemiBold,
                        textAlign = TextAlign.Center,
                        lineHeight = 22.sp
                    )
                }
            }
        }
        if (showEpisodes) {
            KidEpisodeSheet(
                vm = vm,
                collection = collection,
                episodes = siblings,
                currentEpisodeId = episodeId,
                initialRange = sheetInitialRange,
                onRangeChange = {},
                onClose = {
                    showEpisodes = false
                    controlsVisible = true
                },
                onPick = { ep ->
                    showEpisodes = false
                    if (ep.id != episodeId) onSwitch(ep.id)
                },
            )
        }
    }
}

/** 圆形控制按钮：56×56 圆角圆形的半透明按钮（上一集 / 下一集） */
@Composable
private fun RoundControl(icon: PlayerIcon, onClick: () -> Unit) {
    Box(
        Modifier
            .size(56.dp)
            .clip(CircleShape)
            .background(Color.White.copy(alpha = 0.15f))
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick,
            ),
        contentAlignment = Alignment.Center,
    ) {
        PlayerIconGlyph(icon, color = Color.White, iconSize = 22.dp)
    }
}

/** 主播放按钮：78×84 珊瑚橙渐变 + 底部厚边（对齐原型 .kd-pl-main） */
@Composable
private fun MainControl(icon: PlayerIcon, onClick: () -> Unit) {
    Box(
        Modifier
            .width(78.dp)
            .height(84.dp)
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick,
            )
    ) {
        Box(
            Modifier
                .matchParentSize()
                .padding(top = 6.dp)
                .clip(RoundedCornerShape(28.dp))
                .background(KdCoralDeep)
        )
        Box(
            Modifier
                .matchParentSize()
                .padding(bottom = 6.dp)
                .clip(RoundedCornerShape(28.dp))
                .background(Brush.verticalGradient(listOf(KdCoralLight, KdCoral))),
            contentAlignment = Alignment.Center,
        ) {
            PlayerIconGlyph(icon, color = KdOnCta, iconSize = 34.dp)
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
            CircularProgressIndicator(color = KdCoralLight, strokeWidth = 4.dp, modifier = Modifier.size(40.dp))
        }
        if (icon != null) Text(icon, fontSize = 56.sp)
        Spacer(Modifier.height(16.dp))
        Text(title, color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, textAlign = TextAlign.Center)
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
    Box(modifier.background(Color.Black), contentAlignment = Alignment.Center) {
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
                Modifier.matchParentSize().background(Color.Black.copy(alpha = 0.68f)),
                contentAlignment = Alignment.Center
            ) {
                Row(
                    Modifier
                        .clip(RoundedCornerShape(20.dp))
                        .background(Color(0xEB0F151C))
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null,
                            onClick = onRetry,
                        )
                        .padding(horizontal = 18.dp, vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    PlayerIconGlyph(PlayerIcon.Retry, color = KdCoralLight, iconSize = 26.dp)
                    Spacer(Modifier.width(12.dp))
                    Column {
                        Text("视频加载失败", color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.ExtraBold)
                        Spacer(Modifier.height(2.dp))
                        Text("点这里再试一次", color = Color.White.copy(alpha = 0.68f), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        } else if (playing && (!mediaReady || buffering)) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                CircularProgressIndicator(
                    color = KdCoralLight,
                    strokeWidth = 3.5.dp,
                    modifier = Modifier.size(38.dp)
                )
                Spacer(Modifier.height(10.dp))
                Box(
                    Modifier
                        .clip(RoundedCornerShape(999.dp))
                        .background(Color(0x990B0F14))
                        .padding(horizontal = 12.dp, vertical = 6.dp)
                ) {
                    Text(
                        if (!mediaReady) "视频加载中…" else "缓冲中…",
                        color = Color.White,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.ExtraBold,
                    )
                }
            }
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
    val from = parseColorSafe(pick(episode.from, collection.from), Color(0xFFFFEFB9))
    val to = parseColorSafe(pick(episode.to, collection.to), Color(0xFFF6CFBB))
    val emoji = pick(episode.emoji, collection.emoji)

    Box(
        modifier
            .background(Color.Black)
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
                    Modifier.matchParentSize().background(Color.Black.copy(alpha = 0.25f)),
                    contentAlignment = Alignment.Center
                ) {
                    Box(
                        Modifier.size(48.dp).clip(CircleShape).background(Color.Black.copy(alpha = 0.45f))
                            .border(1.dp, Color.White.copy(alpha = 0.25f), CircleShape),
                        contentAlignment = Alignment.Center
                    ) { Text("▶", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold) }
                }
            }
    }
}
