package com.babyvideo.app.ui

import android.os.Handler
import android.os.Looper
import android.text.format.Formatter
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.babyvideo.app.BabyViewModel
import com.babyvideo.app.BuildConfig
import com.babyvideo.app.UpdateInstaller
import com.babyvideo.app.data.AppUpdateInfo
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** 在线更新弹窗：展示版本与更新说明，下载 APK 并拉起系统安装器；强制更新不可关闭 */
@Composable
fun UpdateDialog(vm: BabyViewModel, info: AppUpdateInfo) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val mainHandler = remember { Handler(Looper.getMainLooper()) }
    var busy by remember { mutableStateOf(false) }
    var progress by remember { mutableStateOf(-1f) }
    var status by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    val force = info.forceUpdate
    val sizeText = remember(info.size) {
        if (info.size > 0) Formatter.formatShortFileSize(ctx, info.size) else ""
    }

    val startDownload = {
        if (!busy) {
            error = null
            status = ""
            busy = true
            progress = -1f
            val url = vm.absoluteUrl(info.downloadUrl)
            scope.launch {
                try {
                    val file = withContext(Dispatchers.IO) {
                        UpdateInstaller.download(ctx, url, info) { p ->
                            mainHandler.post { progress = p }
                        }
                    }
                    when (val r = UpdateInstaller.install(ctx, file)) {
                        is UpdateInstaller.InstallResult.Started -> {
                            progress = 1f
                            status = "下载完成，已打开系统安装界面，请按提示完成更新"
                        }
                        is UpdateInstaller.InstallResult.NeedPermission -> {
                            progress = 1f
                            error = "请允许本应用安装未知来源应用，返回后再次点击「立即更新」"
                        }
                        is UpdateInstaller.InstallResult.Failed -> {
                            error = r.message
                        }
                    }
                } catch (e: Exception) {
                    error = e.message ?: "更新失败，请稍后重试"
                } finally {
                    busy = false
                }
            }
        }
    }

    Dialog(
        onDismissRequest = { if (!force && !busy) vm.dismissUpdate() },
        properties = DialogProperties(
            dismissOnBackPress = !force && !busy,
            dismissOnClickOutside = !force && !busy,
            usePlatformDefaultWidth = false,
        ),
    ) {
        Box(
            Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.45f)).padding(20.dp),
            contentAlignment = Alignment.Center,
        ) {
            Column(
                Modifier
                    .widthIn(max = 460.dp)
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(28.dp))
                    .background(CardColor)
                    .padding(22.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Box(
                    Modifier.size(64.dp).clip(CircleShape).background(BrandBlueSoft),
                    contentAlignment = Alignment.Center,
                ) { Text("🚀", fontSize = 30.sp) }
                Spacer(Modifier.height(10.dp))
                Text(
                    "发现新版本 v${info.versionName}",
                    fontSize = 21.sp,
                    fontWeight = FontWeight.Bold,
                    color = InkColor,
                    textAlign = TextAlign.Center,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    listOfNotNull(
                        "当前版本 ${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})",
                        "新版本号 ${info.versionCode}",
                        sizeText.takeIf { it.isNotBlank() }?.let { "安装包 $it" },
                    ).joinToString(" · "),
                    fontSize = 12.sp,
                    color = SubColor,
                    textAlign = TextAlign.Center,
                )
                if (force) {
                    Spacer(Modifier.height(8.dp))
                    Box(
                        Modifier.clip(RoundedCornerShape(10.dp)).background(Color(0xFFFFF0F0))
                            .padding(horizontal = 10.dp, vertical = 4.dp)
                    ) {
                        Text("本次为重要更新，需要升级后才能继续使用", fontSize = 12.sp, color = Color(0xFFC94A4A), fontWeight = FontWeight.SemiBold)
                    }
                }
                if (info.notes.isNotBlank()) {
                    Spacer(Modifier.height(12.dp))
                    Column(
                        Modifier
                            .fillMaxWidth()
                            .heightIn(max = 170.dp)
                            .clip(RoundedCornerShape(16.dp))
                            .background(FieldBg)
                            .verticalScroll(rememberScrollState())
                            .padding(12.dp)
                    ) {
                        Text("更新内容", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = SubColor)
                        Spacer(Modifier.height(4.dp))
                        Text(info.notes, fontSize = 14.sp, color = InkColor, lineHeight = 21.sp)
                    }
                }
                if (busy || progress >= 0f) {
                    Spacer(Modifier.height(14.dp))
                    val shown = if (progress >= 0f) progress else 0.35f
                    KidProgress(shown, Modifier.fillMaxWidth(), height = 10.dp)
                    Spacer(Modifier.height(6.dp))
                    Text(
                        if (progress >= 0f) "正在下载更新… ${(progress * 100).toInt()}%" else "正在下载更新…",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = BrandBlueDeep,
                    )
                }
                if (!error.isNullOrBlank()) {
                    Spacer(Modifier.height(10.dp))
                    Text(
                        "⚠️ $error",
                        fontSize = 13.sp,
                        color = Color(0xFFC94A4A),
                        fontWeight = FontWeight.SemiBold,
                        textAlign = TextAlign.Center,
                    )
                }
                if (status.isNotBlank()) {
                    Spacer(Modifier.height(10.dp))
                    Text(
                        "✓ $status",
                        fontSize = 13.sp,
                        color = Color(0xFF2E7D55),
                        fontWeight = FontWeight.SemiBold,
                        textAlign = TextAlign.Center,
                    )
                }
                Spacer(Modifier.height(16.dp))
                if (info.storeUrl.isNotBlank()) {
                    PillButton(
                        text = if (busy) "处理中…" else "前往应用市场更新",
                        modifier = Modifier.fillMaxWidth(),
                        enabled = !busy,
                        height = 48.dp,
                        onClick = {
                            if (UpdateInstaller.openUrl(ctx, info.storeUrl)) {
                                status = "已打开应用市场，请在其中完成更新"
                                error = null
                            } else {
                                error = "无法打开应用市场链接，请使用下方方式更新"
                            }
                        },
                    )
                    Spacer(Modifier.height(8.dp))
                    Text(
                        if (busy) "正在下载安装包…" else "直接下载安装包更新",
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .clickable(enabled = !busy) { startDownload() }
                            .padding(horizontal = 12.dp, vertical = 8.dp),
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = BrandBlueDeep,
                    )
                } else {
                    PillButton(
                        text = when {
                            busy -> "正在下载更新…"
                            error != null -> "重试下载更新"
                            status.isNotBlank() -> "重新打开安装界面"
                            else -> "⬇️ 立即更新"
                        },
                        modifier = Modifier.fillMaxWidth(),
                        enabled = !busy,
                        height = 48.dp,
                        onClick = { startDownload() },
                    )
                }
                if (!force) {
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "稍后再说",
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .clickable(enabled = !busy) { vm.dismissUpdate() }
                            .padding(horizontal = 16.dp, vertical = 10.dp),
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = SubColor,
                    )
                }
            }
        }
    }
}
