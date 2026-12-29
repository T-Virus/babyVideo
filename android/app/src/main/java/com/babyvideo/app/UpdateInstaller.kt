package com.babyvideo.app

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import com.babyvideo.app.data.AppUpdateInfo
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * Android 在线更新：下载 APK 到应用缓存目录、校验 SHA-256、通过 FileProvider 拉起系统安装器。
 * 需要 Manifest 声明 REQUEST_INSTALL_PACKAGES 与 FileProvider（authorities=${applicationId}.fileprovider）。
 */
object UpdateInstaller {
    sealed class InstallResult {
        data object Started : InstallResult()
        data object NeedPermission : InstallResult()
        data class Failed(val message: String) : InstallResult()
    }

    /**
     * 下载安装包（阻塞调用，请在 IO 线程执行）。
     * @param onProgress 0f~1f；服务端未返回 Content-Length 时回调 -1f 表示不确定进度
     */
    fun download(
        context: Context,
        url: String,
        info: AppUpdateInfo,
        onProgress: (Float) -> Unit,
    ): File {
        if (url.isBlank()) throw IllegalStateException("下载地址为空")
        val dir = File(context.cacheDir, "updates").apply { mkdirs() }
        val target = File(dir, "update-${info.versionCode}.apk")
        val part = File(dir, "update-${info.versionCode}.apk.part")
        if (part.exists()) part.delete()

        var current = url
        var redirects = 0
        var conn: HttpURLConnection? = null
        try {
            while (true) {
                conn = (URL(current).openConnection() as HttpURLConnection).apply {
                    instanceFollowRedirects = false
                    connectTimeout = 10_000
                    readTimeout = 30_000
                    setRequestProperty("Accept", "application/octet-stream")
                    setRequestProperty("User-Agent", "BabyVideo-Android/${BuildConfig.VERSION_NAME}")
                }
                val code = conn.responseCode
                if (code in 300..399) {
                    val loc = conn.getHeaderField("Location")
                    conn.disconnect()
                    if (loc.isNullOrBlank()) throw IllegalStateException("下载重定向地址缺失")
                    if (++redirects > 5) throw IllegalStateException("下载重定向次数过多")
                    current = URL(URL(current), loc).toString()
                    continue
                }
                if (code !in 200..299) {
                    conn.disconnect()
                    throw IllegalStateException("下载失败（HTTP $code）")
                }
                break
            }

            // 服务端可能以分块传输不返回 Content-Length，退化使用发布元数据中的安装包大小
            val headerLen = conn!!.contentLengthLong
            val total = if (headerLen > 0) headerLen else info.size
            val md = MessageDigest.getInstance("SHA-256")
            var written = 0L
            conn.inputStream.use { input ->
                part.outputStream().use { out ->
                    val buf = ByteArray(64 * 1024)
                    while (true) {
                        val n = input.read(buf)
                        if (n < 0) break
                        out.write(buf, 0, n)
                        md.update(buf, 0, n)
                        written += n
                        onProgress(if (total > 0) (written.toFloat() / total).coerceIn(0f, 1f) else -1f)
                    }
                }
            }
            if (written <= 0L) throw IllegalStateException("安装包内容为空")
            if (info.sha256.isNotBlank()) {
                val digest = md.digest().joinToString("") { "%02x".format(it) }
                if (!digest.equals(info.sha256, ignoreCase = true)) {
                    part.delete()
                    throw IllegalStateException("安装包校验失败，请重试")
                }
            }
            if (target.exists()) target.delete()
            if (!part.renameTo(target)) {
                part.delete()
                throw IllegalStateException("保存安装包失败")
            }
            onProgress(1f)
            return target
        } finally {
            conn?.disconnect()
            if (part.exists()) part.delete()
        }
    }

    /** 拉起系统安装器；未授予「安装未知应用」权限时引导到系统设置页 */
    fun install(context: Context, apk: File): InstallResult {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
                !context.packageManager.canRequestPackageInstalls()
            ) {
                val intent = Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:${context.packageName}")
                ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(intent)
                return InstallResult.NeedPermission
            }
            val uri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                apk
            )
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            InstallResult.Started
        } catch (e: Exception) {
            InstallResult.Failed(e.message ?: "无法启动系统安装器")
        }
    }

    fun openUrl(context: Context, url: String): Boolean {
        return try {
            if (url.isBlank()) return false
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            true
        } catch (_: Exception) {
            false
        }
    }
}
