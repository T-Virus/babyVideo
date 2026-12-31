package com.babyvideo.app.ui

import android.annotation.SuppressLint
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import coil.compose.AsyncImage
import com.babyvideo.app.BabyViewModel
import java.net.URI

// ============================================================
// 平台纯净内嵌播放（与 Web 端 CleanEmbed 行为一致）：
// - 仅渲染平台播放器的视频区域，上下遮罩盖住标题/底栏
// - 禁用平台页面跳转、弹窗、权限请求，点击画面仅控制暂停/继续
// - 起播参数与 Web 端 withEmbedAutoplay 保持一致（关闭推荐/弹幕等）
// ============================================================

private const val DESKTOP_UA =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

/** 与 Web 端 withEmbedAutoplay 保持一致 */
fun embedPlayUrl(raw: String, playing: Boolean): String {
    if (raw.isBlank()) return raw
    return try {
        val uri = URI(raw)
        val host = (uri.host ?: "").lowercase()
        val params = (uri.query ?: "")
            .split("&")
            .filter { it.isNotEmpty() && !it.startsWith("autoplay=") }
            .toMutableList()
        params.add("autoplay=${if (playing) "1" else "0"}")
        if (host.contains("youtube")) {
            params.addAll(
                listOf(
                    "rel=0", "modestbranding=1", "iv_load_policy=3",
                    "controls=0", "disablekb=1", "playsinline=1", "fs=1"
                )
            )
        }
        if (host.contains("bilibili")) {
            params.addAll(listOf("danmaku=0", "high_quality=1"))
        }
        "${raw.substringBefore("?")}?${params.joinToString("&")}"
    } catch (_: Exception) {
        raw
    }
}

/** 仅允许初始内嵌页同注册域的导航，阻止跳转平台主页 / 应用商店 / 下载页 */
private fun sameSite(base: String, target: String): Boolean {
    fun regDomain(url: String): String? {
        return try {
            val host = URI(url).host?.lowercase() ?: return null
            val parts = host.split(".")
            if (parts.size >= 2) parts.takeLast(2).joinToString(".") else host
        } catch (_: Exception) {
            null
        }
    }
    val a = regDomain(base) ?: return false
    val b = regDomain(target) ?: return false
    return a == b
}

@SuppressLint("SetJavaScriptEnabled")
private fun configureEmbedWebView(web: WebView, baseUrl: String, onLoaded: () -> Unit) {
    web.settings.apply {
        javaScriptEnabled = true
        domStorageEnabled = true
        mediaPlaybackRequiresUserGesture = false
        mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
        userAgentString = DESKTOP_UA
        javaScriptCanOpenWindowsAutomatically = false
        allowFileAccess = false
        setSupportZoom(false)
    }
    web.webViewClient = object : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            return !sameSite(baseUrl, request.url.toString())
        }

        @Deprecated("Deprecated in Java")
        override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
            return !sameSite(baseUrl, url)
        }

        override fun onPageFinished(view: WebView, url: String) {
            onLoaded()
        }
    }
    web.webChromeClient = object : WebChromeClient() {
        override fun onCreateWindow(
            view: WebView, isDialog: Boolean, isUserGesture: Boolean, resultMsg: android.os.Message?
        ): Boolean = false

        override fun onJsAlert(view: WebView, url: String, message: String, result: android.webkit.JsResult): Boolean {
            result.confirm()
            return true
        }

        override fun onJsConfirm(view: WebView, url: String, message: String, result: android.webkit.JsResult): Boolean {
            result.confirm()
            return true
        }

        override fun onJsPrompt(
            view: WebView, url: String, message: String, defaultValue: String, result: android.webkit.JsPromptResult
        ): Boolean {
            result.confirm()
            return true
        }

        override fun onPermissionRequest(request: android.webkit.PermissionRequest) {
            request.deny()
        }
    }
}

@Composable
fun EmbedStage(
    vm: BabyViewModel,
    url: String,
    playing: Boolean,
    poster: String?,
    fallbackPoster: String?,
    emoji: String,
    from: String,
    to: String,
    modifier: Modifier = Modifier,
    onToggle: () -> Unit,
) {
    val target = remember(url, playing) { embedPlayUrl(url, playing) }
    var loading by remember(target) { mutableStateOf(true) }
    val posters = remember(poster, fallbackPoster) {
        listOfNotNull(
            poster?.takeIf { it.isNotEmpty() },
            fallbackPoster?.takeIf { it.isNotEmpty() }
        ).distinct()
    }
    var posterFail by remember(poster, fallbackPoster) { mutableStateOf(0) }
    val activePoster = posters.getOrNull(posterFail).orEmpty()

    Box(modifier.background(Color.Black), contentAlignment = Alignment.Center) {
        if (playing) {
            // target 变化时重建 WebView（与 Web 端 iframe key={src} 行为一致）
            key(target) {
                AndroidView(
                    factory = { ctx ->
                        WebView(ctx).apply {
                            configureEmbedWebView(this, target) { loading = false }
                            loadUrl(target)
                        }
                    },
                    onRelease = { web ->
                        web.stopLoading()
                        web.destroy()
                    },
                    modifier = Modifier.matchParentSize()
                )
            }
            // 上下渐变遮罩覆盖平台标题与底栏（与 Web strictMask 一致）
            Box(
                Modifier
                    .align(Alignment.TopCenter)
                    .fillMaxWidth()
                    .height(44.dp)
                    .background(Brush.verticalGradient(listOf(Color(0xE6000000), Color.Transparent)))
            )
            Box(
                Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .height(56.dp)
                    .background(Brush.verticalGradient(listOf(Color.Transparent, Color(0xE6000000))))
            )
            // 透明点击层：禁止小朋友点击平台播放器 UI，点击画面仅切换暂停/继续
            Box(
                Modifier
                    .matchParentSize()
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                    ) { onToggle() }
            )
            if (loading) {
                CircularProgressIndicator(
                    color = BrandBlue,
                    strokeWidth = 4.dp,
                    modifier = Modifier.size(44.dp)
                )
            }
        } else {
            // 未起播/暂停：显示封面与播放按钮（与 Web CleanEmbed 一致）
            val fromColor = parseColorSafe(from, Color(0xFFFFF4D6))
            val toColor = parseColorSafe(to, Color(0xFFFFDFB8))
            Box(Modifier.matchParentSize().background(Brush.linearGradient(listOf(fromColor, toColor))))
            if (activePoster.isNotEmpty()) {
                AsyncImage(
                    model = vm.absoluteUrl(activePoster),
                    contentDescription = null,
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.matchParentSize(),
                    onError = { posterFail = (posterFail + 1).coerceAtMost(posters.size) }
                )
            } else {
                Text(
                    emoji,
                    fontSize = 72.sp,
                    color = Color.White,
                    modifier = Modifier.align(Alignment.Center)
                )
            }
            Box(Modifier.matchParentSize().background(Color.Black), contentAlignment = Alignment.Center) {
                Box(
                    Modifier.size(48.dp).clip(CircleShape).background(Color.Black.copy(alpha = 0.45f))
                        .border(1.dp, Color.White.copy(alpha = 0.25f), CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    Text("▶", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                }
            }
            Box(
                Modifier
                    .matchParentSize()
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                    ) { onToggle() }
            )
        }
    }
}
