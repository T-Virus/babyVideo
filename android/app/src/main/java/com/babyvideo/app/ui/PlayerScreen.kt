package com.babyvideo.app.ui

import android.app.Activity
import android.content.res.Configuration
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
import androidx.compose.foundation.layout.fillMaxHeight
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
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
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
import com.babyvideo.app.data.cctvClientFallback
import com.babyvideo.app.data.PlaybackManifest
import com.babyvideo.app.data.episodeRangeIndex
import com.babyvideo.app.data.episodeRanges
import com.babyvideo.app.data.fmtClock
import com.babyvideo.app.data.fmtDuration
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
        KpStateSubScreen(
            eyebrow = "播放", title = "找不到这一集",
            cardTitle = "找不到这一集", desc = "可能已被删除或链接有误，回去挑别的故事吧。",
            actions = listOf("返回" to onBack), onBack = onBack,
        )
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
                                    resumeHint = "已从上次位置 ${fmtDuration(saved.posSec)} 继续"
                                }
                            }
                        }
                    }
                }

                override fun onPlayerError(error: PlaybackException) {
                    // 与 Web / Harmony 一致：央视坏流/被拒线路先改写为腾讯云稳定线路再直连，
                    // 不能直接回退库里原始 videoStream（网宿 enc/enc2 会花屏）
                    val fallback = cctvClientFallback(episode.videoStream)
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
            val fallback = cctvClientFallback(episode.videoStream)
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

    val isLandscapeDevice = LocalConfiguration.current.orientation == Configuration.ORIENTATION_LANDSCAPE
    KpRoot(phoneFullScreen = true) { compact ->
        // 横屏播放（手机与平板通用）：底部左侧「上一集 / 播放 / 下一集」、右侧「选故事」，
        // 选集改为右侧抽屉（上方分集下拉 + 下方滚动列表）；竖屏保持居中控制栏 + 底部选集面板
        val landscape = compact && isLandscapeDevice
        val g = gate
        if (g is GateState.Failed || (g is GateState.Blocked && g.reason == "invisible")) {
            val failed = g is GateState.Failed
            PlayerSubScreen(
                compact = compact,
                eyebrow = "播放",
                title = if (failed) "暂时无法连接服务端" else "这一集暂时不能看",
                cardTitle = if (failed) "暂时无法连接服务端" else "这一集暂时不能看",
                desc = if (failed) (g as GateState.Failed).message else "换个适合宝宝的动画吧。",
                actions = if (failed) listOf("重新试试" to { gateAttempt += 1 }, "返回" to onBack)
                else listOf("返回合集" to onBack, "返回首页" to onBack),
                onBack = onBack,
            )
        } else {
            Box(Modifier.fillMaxSize().background(Color(0xFF0F0C0A))) {
                // 背景：封面压暗模糊感（低透明度渐变叠层）
                val coverUrl = pick(episode.cover, collection.cover)
                if (coverUrl.isNotBlank()) {
                    KpCover(
                        cover = coverUrl, fallback = kidCatOfCollection(collection.cat).art,
                        modifier = Modifier.fillMaxSize().graphicsLayer { alpha = 0.22f },
                        resolve = { vm.absoluteUrl(it) }, contentScale = ContentScale.Crop,
                    )
                }
                Box(
                    Modifier.fillMaxSize().background(
                        Brush.verticalGradient(
                            listOf(Color(0x990F0C0A), Color(0x220F0C0A), Color(0x660F0C0A), Color(0xD90F0C0A))
                        )
                    )
                )
                val revealControls = { controlsVisible = !controlsVisible }
                // 画面区域
                val surfaceMod: Modifier = if (compact) {
                    Modifier.fillMaxSize()
                } else {
                    Modifier.align(Alignment.Center).size(1240.dp, 698.dp).offset(y = (-12).dp)
                        .shadow(26.dp, RoundedCornerShape(34.dp), clip = false)
                        .clip(RoundedCornerShape(34.dp)).background(Color(0xFF191411))
                        .border(1.dp, Color(0x14FFFFFF), RoundedCornerShape(34.dp))
                }
                Box(surfaceMod) {
                    if (g is GateState.Allowed) {
                        when {
                            showEmbed -> EmbedStage(
                                vm = vm, url = episode.videoEmbed, playing = playing,
                                poster = pick(episode.cover, collection.cover), fallbackPoster = collection.cover,
                                emoji = pick(episode.emoji, collection.emoji),
                                from = pick(episode.from, collection.from), to = pick(episode.to, collection.to),
                                modifier = Modifier.fillMaxSize(), onToggle = revealControls,
                            )
                            exo != null -> RealStage(
                                exo = exo, playing = playing, mediaReady = mediaReady, buffering = buffering,
                                mediaError = mediaError, modifier = Modifier.fillMaxSize(),
                                onToggle = revealControls, onRetry = onToggle,
                            )
                            else -> SimStage(collection, episode, playing, modifier = Modifier.fillMaxSize(), onToggle = revealControls)
                        }
                        // 反馈层：失败 / 加载中 / 缓冲
                        if (real && mediaError != null) {
                            Column(
                                Modifier.fillMaxSize().background(Color(0x940C0907))
                                    .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null, onClick = onToggle),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.Center,
                            ) {
                                PlayerIconGlyph(PlayerIcon.Retry, color = Color.White.copy(alpha = 0.82f), iconSize = if (compact) 38.dp else 54.dp)
                                Spacer(Modifier.height(if (compact) 10.dp else 16.dp))
                                Text("视频加载失败", color = Color.White, fontSize = if (compact) 18.sp else 28.sp, fontWeight = FontWeight(900))
                                Spacer(Modifier.height(if (compact) 4.dp else 8.dp))
                                Text("点击画面重试", color = Color.White.copy(alpha = 0.75f), fontSize = if (compact) 12.5.sp else 18.sp, fontWeight = FontWeight(600))
                            }
                        } else if (real && mediaError == null && !mediaReady && playing) {
                            Column(
                                Modifier.fillMaxSize().background(Color(0x940C0907)),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.Center,
                            ) {
                                CircularProgressIndicator(color = Color(0xFFFFB688), strokeWidth = if (compact) 3.dp else 4.dp, modifier = Modifier.size(if (compact) 26.dp else 36.dp))
                                Spacer(Modifier.height(if (compact) 10.dp else 16.dp))
                                Text("视频加载中…", color = Color.White, fontSize = if (compact) 18.sp else 28.sp, fontWeight = FontWeight(900))
                            }
                        } else if (real && mediaError == null && mediaReady && buffering && playing) {
                            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                                Row(
                                    Modifier.height(if (compact) 40.dp else 56.dp).clip(RoundedCornerShape(999.dp))
                                        .background(Color(0xB8120D0A)).padding(horizontal = if (compact) 16.dp else 26.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    CircularProgressIndicator(color = Color(0xFFFFB688), strokeWidth = 2.dp, modifier = Modifier.size(if (compact) 16.dp else 24.dp))
                                    Spacer(Modifier.width(if (compact) 8.dp else 12.dp))
                                    Text("缓冲中…", color = Color.White, fontSize = if (compact) 13.5.sp else 20.sp, fontWeight = FontWeight(800))
                                }
                            }
                        }
                        if (mediaError == null && !playing) {
                            Box(
                                Modifier.align(Alignment.Center).size(if (compact) 74.dp else 112.dp).clip(CircleShape)
                                    .background(Color(0x7A140E0A)).border(if (compact) 1.dp else 2.dp, Color(0x47FFFFFF), CircleShape),
                                contentAlignment = Alignment.Center,
                            ) {
                                Box(Modifier.offset(x = if (compact) 2.dp else 3.dp)) {
                                    PlayerIconGlyph(PlayerIcon.Play, color = Color.White, iconSize = if (compact) 30.dp else 46.dp)
                                }
                            }
                        }
                    }
                    // 非可播状态：显示居中加载提示
                    if (g is GateState.Checking) {
                        Column(
                            Modifier.fillMaxSize().background(Color(0xFF0F0C0A)),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.Center,
                        ) {
                            CircularProgressIndicator(color = Color(0xFFFFB688), strokeWidth = 4.dp, modifier = Modifier.size(if (compact) 30.dp else 40.dp))
                            Spacer(Modifier.height(14.dp))
                            Text("正在确认今天能不能看…", color = Color.White, fontSize = if (compact) 15.sp else 22.sp, fontWeight = FontWeight(800))
                        }
                    } else if (g is GateState.Blocked) {
                        Column(
                            Modifier.fillMaxSize().background(Color(0xFF0F0C0A)),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.Center,
                        ) {
                            Text(
                                if (g.reason == "daily") "今天的时间用完啦" else "这一集的时间到啦",
                                color = Color.White, fontSize = if (compact) 15.sp else 22.sp, fontWeight = FontWeight(800),
                            )
                        }
                    }
                }
                // 顶部控制层（选集面板打开时隐藏，避免与抽屉叠在一起）
                if (controlsVisible && !showEpisodes) {
                    Row(
                        Modifier.align(Alignment.TopCenter).fillMaxWidth()
                            .background(Brush.verticalGradient(listOf(Color(0xB80A0806), Color(0x000A0806))))
                            .then(if (compact) Modifier.statusBarsPadding().padding(start = 12.dp, end = 12.dp, top = 12.dp, bottom = 10.dp)
                            else Modifier.padding(start = 34.dp, end = 34.dp, top = 26.dp)),
                        verticalAlignment = Alignment.Top,
                    ) {
                        PlayerRoundButton(size = if (compact) 44.dp else 66.dp, glass = true, enabled = true, onClick = onBack) {
                            PlayerIconGlyph(PlayerIcon.Back, color = Color.White, iconSize = if (compact) 22.dp else 32.dp)
                        }
                        Column(
                            Modifier.weight(1f).padding(top = if (compact) 2.dp else 4.dp).then(if (compact) Modifier.padding(start = 10.dp) else Modifier),
                            horizontalAlignment = if (compact) Alignment.Start else Alignment.CenterHorizontally,
                        ) {
                            Text(
                                collection.title, color = Color.White.copy(alpha = 0.72f),
                                fontSize = if (compact) 11.5.sp else 17.sp, fontWeight = FontWeight(700),
                                maxLines = 1, overflow = TextOverflow.Ellipsis,
                            )
                            Spacer(Modifier.height(if (compact) 2.dp else 4.dp))
                            Text(
                                "第 ${episode.no} 集 · ${episode.title}", color = Color.White,
                                fontSize = if (compact) 15.sp else 25.sp, fontWeight = FontWeight(900),
                                maxLines = 1, overflow = TextOverflow.Ellipsis,
                            )
                        }
                        Spacer(Modifier.width(if (compact) 8.dp else 16.dp))
                        val remainLabel = if (vm.dailyLocked || vm.remainDailySec <= 0) {
                            "今日时间已用完"
                        } else {
                            "今日还剩 ${kotlin.math.ceil(vm.remainDailySec / 60.0).toInt().coerceAtLeast(1)} 分钟"
                        }
                        Box(
                            Modifier.padding(top = if (compact) 4.dp else 8.dp)
                                .height(if (compact) 30.dp else 46.dp)
                                .clip(RoundedCornerShape(999.dp)).background(Color(0x7A18110C))
                                .border(1.dp, Color(0x2EFFFFFF), RoundedCornerShape(999.dp))
                                .padding(horizontal = if (compact) 10.dp else 18.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(remainLabel, color = Color(0xFFFFF4E2), fontSize = if (compact) 11.sp else 17.sp, fontWeight = FontWeight(800), maxLines = 1)
                        }
                    }
                    // 底部控制层
                    Box(
                        Modifier.align(Alignment.BottomCenter).fillMaxWidth()
                            .background(Brush.verticalGradient(listOf(Color(0x00090705), Color(0xB8090705), Color(0xED090705))))
                            .then(
                                when {
                                    landscape -> Modifier.navigationBarsPadding().padding(start = 22.dp, end = 22.dp, top = 26.dp, bottom = 10.dp)
                                    compact -> Modifier.navigationBarsPadding().padding(start = 16.dp, end = 16.dp, top = 46.dp, bottom = 16.dp)
                                    else -> Modifier.padding(start = 210.dp, end = 210.dp, top = 70.dp, bottom = 24.dp)
                                }
                            )
                    ) {
                        if (landscape) {
                            // 手机横屏：左侧上一集/播放/下一集，右侧选故事（点开为右侧选集抽屉）
                            PlayerLandscapeControls(
                                playing = playing,
                                retrying = real && mediaError != null,
                                prevEnabled = prevEp != null,
                                nextEnabled = nextEp != null,
                                progressSec = progressSec,
                                totalSec = if (duration > 0) duration.toFloat() else seekMax,
                                onPrev = { prevEp?.let { onSwitch(it.id) } },
                                onNext = { nextEp?.let { onSwitch(it.id) } },
                                onToggle = onToggle,
                                onOpenEpisodes = { showEpisodes = true },
                            )
                        } else {
                        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                            Row(
                                Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.Center,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                PlayerRoundButton(
                                    size = if (compact) 48.dp else 76.dp, glass = false, enabled = prevEp != null,
                                    onClick = { if (prevEp != null) onSwitch(prevEp.id) },
                                ) { PlayerIconGlyph(PlayerIcon.Prev, color = Color.White, iconSize = if (compact) 22.dp else 32.dp) }
                                Spacer(Modifier.width(if (compact) 24.dp else 38.dp))
                                // 主按钮
                                val icon = when {
                                    real && mediaError != null -> PlayerIcon.Retry
                                    playing -> PlayerIcon.Pause
                                    else -> PlayerIcon.Play
                                }
                                Box(
                                    Modifier.size(if (compact) 64.dp else 92.dp)
                                        .shadow(if (compact) 6.dp else 8.dp, CircleShape, clip = false, ambientColor = Color(0xFFD66642), spotColor = Color(0xFFD66642))
                                        .clip(CircleShape)
                                        .background(Brush.verticalGradient(listOf(Color(0xFFFFB184), Color(0xFFFF8C60))))
                                        .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null, onClick = onToggle),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Box(Modifier.offset(x = if (icon == PlayerIcon.Play) (if (compact) 2.dp else 3.dp) else 0.dp)) {
                                        PlayerIconGlyph(icon, color = Color(0xFF42200F), iconSize = if (compact) 28.dp else 40.dp)
                                    }
                                }
                                Spacer(Modifier.width(if (compact) 24.dp else 38.dp))
                                PlayerRoundButton(
                                    size = if (compact) 48.dp else 76.dp, glass = false, enabled = nextEp != null,
                                    onClick = { if (nextEp != null) onSwitch(nextEp.id) },
                                ) { PlayerIconGlyph(PlayerIcon.Next, color = Color.White, iconSize = if (compact) 22.dp else 32.dp) }
                            }
                            Spacer(Modifier.height(if (compact) 10.dp else 16.dp))
                            val totalSec = if (duration > 0) duration.toFloat() else seekMax
                            val pct = if (totalSec > 0f) (progressSec / totalSec).coerceIn(0f, 1f) else 0f
                            BoxWithConstraints(Modifier.fillMaxWidth().height(if (compact) 24.dp else 28.dp)) {
                                val barW = maxWidth
                                val barH = if (compact) 7.dp else 10.dp
                                val knob = if (compact) 18.dp else 24.dp
                                Box(
                                    Modifier.fillMaxWidth().height(barH).align(Alignment.CenterStart)
                                        .clip(RoundedCornerShape(99.dp)).background(Color(0x3DFFFFFF))
                                )
                                Box(
                                    Modifier.fillMaxWidth(pct.coerceAtLeast(0.001f)).height(barH).align(Alignment.CenterStart)
                                        .clip(RoundedCornerShape(99.dp))
                                        .background(Brush.horizontalGradient(listOf(Color(0xFFFFD47E), Color(0xFFFF9366))))
                                )
                                Box(
                                    Modifier.align(Alignment.CenterStart)
                                        .offset(x = ((barW - knob) * pct).coerceAtLeast(0.dp))
                                        .size(knob).clip(CircleShape).background(Color(0xFFFFF9EF))
                                )
                            }
                            Spacer(Modifier.height(if (compact) 2.dp else 4.dp))
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(
                                    fmtClock(progressSec.roundToInt()), color = Color.White.copy(alpha = 0.78f),
                                    fontSize = if (compact) 12.sp else 17.sp, fontWeight = FontWeight(800),
                                )
                                Text(
                                    fmtClock(totalSec.roundToInt()), color = Color.White.copy(alpha = 0.78f),
                                    fontSize = if (compact) 12.sp else 17.sp, fontWeight = FontWeight(800),
                                )
                            }
                            Spacer(Modifier.height(if (compact) 8.dp else 12.dp))
                            Row(
                                Modifier.height(if (compact) 42.dp else 56.dp)
                                    .clip(RoundedCornerShape(999.dp))
                                    .background(Color(0x1FFFFFFF))
                                    .border(1.dp, Color(0x3DFFFFFF), RoundedCornerShape(999.dp))
                                    .clickable { showEpisodes = true }
                                    .padding(horizontal = if (compact) 20.dp else 30.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                PlayerIconGlyph(PlayerIcon.Episodes, color = Color(0xFFFFF9EF), iconSize = if (compact) 18.dp else 24.dp)
                                Spacer(Modifier.width(if (compact) 7.dp else 10.dp))
                                Text("选故事", color = Color(0xFFFFF9EF), fontSize = if (compact) 14.sp else 20.sp, fontWeight = FontWeight(900))
                            }
                        }
                        }
                    }
                }
                // 控制栏隐藏时的提示
                if (!controlsVisible && !showEpisodes) {
                    Text(
                        "轻点画面显示控制栏",
                        color = Color(0x9EFFFFFF),
                        fontSize = if (compact) 11.5.sp else 15.sp,
                        fontWeight = FontWeight(700),
                        modifier = Modifier.align(Alignment.BottomCenter)
                            .then(if (compact) Modifier.navigationBarsPadding() else Modifier)
                            .padding(bottom = if (compact) 10.dp else 22.dp),
                    )
                }
                // 续播提示
                if (resumeHint.isNotEmpty()) {
                    Box(
                        Modifier.align(Alignment.TopCenter)
                            .then(if (compact) Modifier.statusBarsPadding().padding(top = 64.dp) else Modifier.padding(top = 26.dp))
                            .height(if (compact) 36.dp else 52.dp)
                            .clip(RoundedCornerShape(999.dp)).background(Color(0xC7140E0A))
                            .padding(horizontal = if (compact) 14.dp else 24.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            resumeHint, color = Color(0xFFFFF9EF),
                            fontSize = if (compact) 12.5.sp else 19.sp, fontWeight = FontWeight(800), maxLines = 1,
                        )
                    }
                }
                if (showEpisodes) {
                    val closeSheet = {
                        showEpisodes = false
                        controlsVisible = true
                    }
                    val pickEp: (EpisodeItem) -> Unit = { ep ->
                        showEpisodes = false
                        if (ep.id != episodeId) onSwitch(ep.id)
                    }
                    if (landscape) {
                        KidEpisodeDrawer(
                            vm = vm,
                            collection = collection,
                            episodes = siblings,
                            currentEpisodeId = episodeId,
                            initialRange = sheetInitialRange,
                            onClose = closeSheet,
                            onPick = pickEp,
                            mode = "player",
                        )
                    } else {
                        KidEpisodeSheet(
                            vm = vm,
                            collection = collection,
                            episodes = siblings,
                            currentEpisodeId = episodeId,
                            initialRange = sheetInitialRange,
                            onRangeChange = {},
                            onClose = closeSheet,
                            onPick = pickEp,
                            mode = "player",
                        )
                    }
                }
            }
        }
    }
}

/** 手机横屏底部控制层：左侧上一集/播放/下一集，右侧选故事；上方全宽进度条与时间 */
@Composable
private fun PlayerLandscapeControls(
    playing: Boolean,
    retrying: Boolean,
    prevEnabled: Boolean,
    nextEnabled: Boolean,
    progressSec: Float,
    totalSec: Float,
    onPrev: () -> Unit,
    onNext: () -> Unit,
    onToggle: () -> Unit,
    onOpenEpisodes: () -> Unit,
) {
    Column(Modifier.fillMaxWidth()) {
        val pct = if (totalSec > 0f) (progressSec / totalSec).coerceIn(0f, 1f) else 0f
        BoxWithConstraints(Modifier.fillMaxWidth().height(20.dp)) {
            val barW = maxWidth
            val barH = 6.dp
            val knob = 14.dp
            Box(
                Modifier.fillMaxWidth().height(barH).align(Alignment.CenterStart)
                    .clip(RoundedCornerShape(99.dp)).background(Color(0x3DFFFFFF))
            )
            Box(
                Modifier.fillMaxWidth(pct.coerceAtLeast(0.001f)).height(barH).align(Alignment.CenterStart)
                    .clip(RoundedCornerShape(99.dp))
                    .background(Brush.horizontalGradient(listOf(Color(0xFFFFD47E), Color(0xFFFF9366))))
            )
            Box(
                Modifier.align(Alignment.CenterStart)
                    .offset(x = ((barW - knob) * pct).coerceAtLeast(0.dp))
                    .size(knob).clip(CircleShape).background(Color(0xFFFFF9EF))
            )
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(
                fmtClock(progressSec.roundToInt()), color = Color.White.copy(alpha = 0.82f),
                fontSize = 11.5.sp, fontWeight = FontWeight(800),
            )
            Text(
                fmtClock(totalSec.roundToInt()), color = Color.White.copy(alpha = 0.82f),
                fontSize = 11.5.sp, fontWeight = FontWeight(800),
            )
        }
        Spacer(Modifier.height(8.dp))
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            // 左侧：上一集 / 播放 / 下一集
            Row(verticalAlignment = Alignment.CenterVertically) {
                PlayerRoundButton(size = 42.dp, glass = true, enabled = prevEnabled, onClick = onPrev) {
                    PlayerIconGlyph(PlayerIcon.Prev, color = Color.White, iconSize = 20.dp)
                }
                Spacer(Modifier.width(12.dp))
                val icon = when {
                    retrying -> PlayerIcon.Retry
                    playing -> PlayerIcon.Pause
                    else -> PlayerIcon.Play
                }
                Box(
                    Modifier.size(54.dp)
                        .shadow(6.dp, CircleShape, clip = false, ambientColor = Color(0xFFD66642), spotColor = Color(0xFFD66642))
                        .clip(CircleShape)
                        .background(Brush.verticalGradient(listOf(Color(0xFFFFB184), Color(0xFFFF8C60))))
                        .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null, onClick = onToggle),
                    contentAlignment = Alignment.Center,
                ) {
                    Box(Modifier.offset(x = if (icon == PlayerIcon.Play) 2.dp else 0.dp)) {
                        PlayerIconGlyph(icon, color = Color(0xFF42200F), iconSize = 24.dp)
                    }
                }
                Spacer(Modifier.width(12.dp))
                PlayerRoundButton(size = 42.dp, glass = true, enabled = nextEnabled, onClick = onNext) {
                    PlayerIconGlyph(PlayerIcon.Next, color = Color.White, iconSize = 20.dp)
                }
            }
            Spacer(Modifier.weight(1f))
            // 右侧：选故事
            Row(
                Modifier.height(44.dp)
                    .clip(RoundedCornerShape(999.dp))
                    .background(Color(0x1FFFFFFF))
                    .border(1.dp, Color(0x3DFFFFFF), RoundedCornerShape(999.dp))
                    .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null, onClick = onOpenEpisodes)
                    .padding(horizontal = 18.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                PlayerIconGlyph(PlayerIcon.Episodes, color = Color(0xFFFFF9EF), iconSize = 18.dp)
                Spacer(Modifier.width(7.dp))
                Text("选故事", color = Color(0xFFFFF9EF), fontSize = 14.sp, fontWeight = FontWeight(900))
            }
        }
    }
}

/** 播放器圆形按钮（.pl-round）：宽屏 76 / 手机 48；glass 66 / 44 */
@Composable
private fun PlayerRoundButton(
    size: androidx.compose.ui.unit.Dp,
    glass: Boolean,
    enabled: Boolean,
    onClick: () -> Unit,
    content: @Composable () -> Unit,
) {
    Box(
        Modifier.size(size)
            .then(if (enabled) Modifier else Modifier.alpha(0.32f))
            .clip(CircleShape)
            .background(Color(0x24FFFFFF))
            .border(1.dp, Color(0x33FFFFFF), CircleShape)
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null, enabled = enabled, onClick = onClick,
            ),
        contentAlignment = Alignment.Center,
    ) { content() }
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
        Modifier.fillMaxSize().background(Color(0xFF0F0C0A)).padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        if (loading) {
            CircularProgressIndicator(color = Color(0xFFFFB688), strokeWidth = 4.dp, modifier = Modifier.size(40.dp))
        }
        if (icon != null) Text(icon, fontSize = 56.sp)
        Spacer(Modifier.height(16.dp))
        Text(title, color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, textAlign = TextAlign.Center)
        if (subtitle != null) {
            Spacer(Modifier.height(8.dp))
            Text(subtitle, color = Color.White.copy(alpha = 0.7f), fontSize = 15.sp, textAlign = TextAlign.Center)
        }
        Spacer(Modifier.height(20.dp))
        actions()
    }
}

/** 状态子页（找不到这一集 / 无法连接服务端 / 暂时不能看）：原型天空 + 纸面 + 状态卡 */
@Composable
private fun KpStateSubScreen(
    eyebrow: String,
    title: String,
    cardTitle: String,
    desc: String,
    actions: List<Pair<String, () -> Unit>>,
    onBack: () -> Unit,
) {
    KpRoot(phoneFullScreen = true) { compact ->
        PlayerSubScreen(compact, eyebrow, title, cardTitle, desc, actions, onBack)
    }
}

@Composable
private fun PlayerSubScreen(
    compact: Boolean,
    eyebrow: String,
    title: String,
    cardTitle: String,
    desc: String,
    actions: List<Pair<String, () -> Unit>>,
    onBack: () -> Unit,
) {
    Box(Modifier.fillMaxSize()) {
        KpSubSky(compact)
        Column(Modifier.fillMaxSize()) {
            KpSubTop(compact = compact, eyebrow = eyebrow, title = title, onBack = onBack)
            KpPaperPanel(compact = compact, modifier = Modifier.weight(1f)) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Column(
                        Modifier.padding(horizontal = if (compact) 24.dp else 40.dp, vertical = if (compact) 24.dp else 40.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        val art = if (compact) 112.dp else 168.dp
                        Box(
                            Modifier.size(art).clip(RoundedCornerShape(if (compact) 34.dp else 54.dp)).background(Color(0xFFFFF3D6)),
                            contentAlignment = Alignment.Center,
                        ) {
                            Box(Modifier.size(if (compact) 76.dp else 112.dp)) { KpArtError() }
                        }
                        Spacer(Modifier.height(if (compact) 14.dp else 24.dp))
                        Text(cardTitle, color = KpInkStrong, fontSize = if (compact) 23.sp else 42.sp, fontWeight = FontWeight(900), textAlign = TextAlign.Center)
                        Spacer(Modifier.height(if (compact) 8.dp else 14.dp))
                        Text(
                            desc, color = KpInkSoft, fontSize = if (compact) 13.5.sp else 22.sp, fontWeight = FontWeight(700),
                            lineHeight = if (compact) 21.6.sp else 36.3.sp, textAlign = TextAlign.Center,
                            modifier = Modifier.widthIn(max = if (compact) 300.dp else 620.dp),
                        )
                        Spacer(Modifier.height(if (compact) 18.dp else 26.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(if (compact) 8.dp else 14.dp)) {
                            actions.forEachIndexed { i, (label, fn) ->
                                val ghost = i > 0
                                Box(
                                    Modifier.height(if (compact) 46.dp else 72.dp)
                                        .clip(RoundedCornerShape(if (compact) 16.dp else 24.dp))
                                        .background(
                                            if (ghost) Brush.verticalGradient(listOf(Color(0xFFFFFDF7), Color(0xFFFFF2DF)))
                                            else Brush.verticalGradient(listOf(Color(0xFFFFB184), Color(0xFFFF8C60)))
                                        )
                                        .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null, onClick = fn)
                                        .padding(horizontal = if (compact) 18.dp else 36.dp),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Text(
                                        label, color = if (ghost) KpInkStrong else Color(0xFF3E1E0E),
                                        fontSize = if (compact) 14.sp else 23.sp, fontWeight = FontWeight(900),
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
        // 点击画面：显示/隐藏控制栏（由外层统一处理），反馈层单独处理重试
        Box(
            Modifier.matchParentSize().clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
            ) { onToggle() }
        )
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
            Modifier.size(120.dp).align(Alignment.BottomStart).offset(x = (-28).dp, y = 36.dp)
                .clip(CircleShape).background(Color.White.copy(alpha = 0.22f))
        )
        Box(
            Modifier.size(92.dp).align(Alignment.TopEnd).offset(x = 22.dp, y = (-18).dp)
                .clip(CircleShape).background(Color.White.copy(alpha = 0.18f))
        )
        if (playing) {
            Text("✨", fontSize = 26.sp, modifier = Modifier.align(Alignment.TopStart).padding(start = 26.dp, top = 22.dp).alpha(0.65f))
            Text("⭐", fontSize = 24.sp, modifier = Modifier.align(Alignment.BottomEnd).padding(end = 28.dp, bottom = 26.dp).alpha(0.65f))
            Text("☁️", fontSize = 22.sp, modifier = Modifier.align(Alignment.TopEnd).padding(end = 64.dp, top = 26.dp).alpha(0.6f))
        }
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text(emoji, fontSize = 96.sp, modifier = Modifier.alpha(if (playing) 1f else 0.55f))
        }
    }
}
