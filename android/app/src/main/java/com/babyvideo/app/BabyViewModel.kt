package com.babyvideo.app

import android.app.Application
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.babyvideo.app.data.Age
import com.babyvideo.app.data.AppUpdateInfo
import com.babyvideo.app.data.BabyApi
import com.babyvideo.app.data.BootstrapData
import com.babyvideo.app.data.CollectionItem
import com.babyvideo.app.data.Core
import com.babyvideo.app.data.EpisodeItem
import com.babyvideo.app.data.GateResponse
import com.babyvideo.app.data.Prefs
import com.babyvideo.app.data.PlaybackManifest
import com.babyvideo.app.data.SettingsProfile
import com.babyvideo.app.data.WatchProgress
import com.babyvideo.app.data.isValidBirthday
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.util.Calendar

class BabyViewModel(app: Application) : AndroidViewModel(app) {

    private val prefs = Prefs(app)
    /** 本机观看进度与自动连播偏好（三端同契约，仅本机保存） */
    val watchProgress = WatchProgress(prefs)
    private var adminTokenState by mutableStateOf(prefs.adminToken)
        private set
    private var parentTokenState by mutableStateOf(prefs.parentToken)
        private set
    // 注意：BabyApi 会在 Dispatchers.IO 的后台线程调用这些 lambda，
    // 不能读取 Compose 的 mutableStateOf（后台线程读快照状态会抛
    // "Reading a state that was created after the snapshot was taken..."）。
    // SharedPreferences 线程安全，直接读 prefs；界面响应性仍由上面的 State 负责。
    private val api = BabyApi(
        { prefs.serverBase },
        { prefs.adminToken },
        { prefs.parentToken },
    )
    private val usageMutex = Mutex()

    /** 已上报给服务端、尚未收到响应的本地增量（用于与服务端返回值对齐） */
    private var pendingUsageSec = 0

    var loading by mutableStateOf(true)
        private set
    var error by mutableStateOf<String?>(null)
        private set
    var serverBase by mutableStateOf(prefs.serverBase)
        private set
    var data by mutableStateOf<BootstrapData?>(null)
        private set

    // 今日与单次用量（bootstrap 初始化，播放中增量更新并以服务端回执校正）
    var dailyUsedSec by mutableStateOf(0)
        private set
    var sessionUsedSec by mutableStateOf(0)
        private set
    var dailyLimitSec by mutableStateOf(0)
        private set
    var onceLimitSec by mutableStateOf(0)
        private set
    var dailyLocked by mutableStateOf(false)
        private set

    val remainDailySec: Int get() = (dailyLimitSec - dailyUsedSec).coerceAtLeast(0)
    val remainOnceSec: Int get() = (onceLimitSec - sessionUsedSec).coerceAtLeast(0)
    val configured: Boolean get() = data?.settings?.birthdaySet == true
    val hasAdminToken: Boolean get() = adminTokenState.isNotEmpty()
    val hasParentToken: Boolean get() = parentTokenState.isNotEmpty()
    var parentPinConfigured by mutableStateOf(true)
        private set

    /** 首页选中的分类 id（离开首页后仍保留，返回时恢复上次选择） */
    var activeCat: String by mutableStateOf(prefs.activeCat)
        private set

    /** 三端共享的合集收藏列表 */
    var favorites: List<String> by mutableStateOf(emptyList())
        private set

    /** 播放页清晰度与倍速偏好（三端同键） */
    var playerQuality: String by mutableStateOf(prefs.playerQuality)
        private set
    var playerSpeed: Float by mutableStateOf(prefs.playerSpeed)
        private set

    /** 检测到的新版本（null 表示无需更新或已忽略） */
    var updateInfo by mutableStateOf<AppUpdateInfo?>(null)
        private set
    /** 手动检查更新的结果提示（如「当前已是最新版本」） */
    var updateMessage by mutableStateOf("")
        private set
    private var updateChecked = false

    val settings: SettingsProfile? get() = data?.settings
    val age: Age get() = data?.settings?.age ?: Age(0, 0)
    val zone: String get() = data?.settings?.zone ?: "启蒙"
    val paceOnly: Boolean get() = data?.settings?.paceOnly ?: false
    val blockExternalLinks: Boolean get() = data?.settings?.blockExternalLinks ?: false

    init {
        refresh()
    }

    // ---------- 加载 ----------

    fun refresh() {
        viewModelScope.launch {
            loading = true
            error = null
            try {
                val res = withContext(Dispatchers.IO) { api.bootstrap() }
                applyBootstrap(res)
            } catch (e: Exception) {
                error = e.message ?: "加载失败，请检查服务端地址"
            } finally {
                loading = false
            }
        }
    }

    /** 跨零点：回到前台时若服务端日键已变，重新拉取（清零今日用量） */
    fun refreshIfDayChanged() {
        val dk = data?.settings?.dayKey ?: return
        if (dk.isNotEmpty() && dk != todayKeyLocal()) refresh()
    }

    private fun applyBootstrap(res: BootstrapData) {
        data = res
        val s = res.settings
        dailyUsedSec = s.dailyUsedSec
        dailyLimitSec = s.dailyLimitSec
        onceLimitSec = s.onceLimitSec
        dailyLocked = s.dailyLocked
        favorites = res.favorites
        watchProgress.mergeRemote(res.progress)
        syncProgress()
        checkForUpdate()
    }

    /** 云端观看进度同步（节流，失败静默不影响播放） */
    private var lastProgressSyncAt = 0L
    fun syncProgress(force: Boolean = false) {
        val now = System.currentTimeMillis()
        if (!force && now - lastProgressSyncAt < 3000L) return
        val entries = watchProgress.entriesForSync()
        if (entries.isEmpty()) return
        lastProgressSyncAt = now
        viewModelScope.launch {
            try {
                val merged = withContext(Dispatchers.IO) { api.syncProgress(entries) }
                watchProgress.mergeRemote(merged)
            } catch (_: Exception) {
                // 网络异常时保留本机进度，下次启动再合并
            }
        }
    }

    suspend fun playbackManifest(episodeId: String): PlaybackManifest =
        withContext(Dispatchers.IO) { api.playbackManifest(episodeId) }

    fun selectPlayerQuality(id: String) {
        playerQuality = id
        prefs.playerQuality = id
    }

    fun selectPlayerSpeed(speed: Float) {
        playerSpeed = speed
        prefs.playerSpeed = speed
    }

    fun toggleFavorite(collectionId: String) {
        val favorited = collectionId !in favorites
        favorites = if (favorited) favorites + collectionId else favorites - collectionId
        viewModelScope.launch {
            try {
                favorites = withContext(Dispatchers.IO) { api.setFavorite(collectionId, favorited) }
            } catch (_: Exception) {
                favorites = if (favorited) favorites - collectionId else favorites + collectionId
            }
        }
    }

    /** 回到前台时允许再次静默检查，避免首次启动网络失败后永久不再检查 */
    fun resetUpdateCheck() {
        updateChecked = false
    }

    /** 在线检查更新：启动/回前台静默检查；manual=true 由家长中心主动触发并反馈结果 */
    fun checkForUpdate(manual: Boolean = false) {
        if (!manual && updateChecked) return
        updateChecked = true
        if (data == null) {
            if (manual) updateMessage = "请先连接服务端后再检查更新"
            return
        }
        viewModelScope.launch {
            if (manual) updateMessage = "正在检查更新…"
            try {
                val res = withContext(Dispatchers.IO) {
                    api.checkUpdate("android", BuildConfig.VERSION_CODE)
                }
                if (res.hasUpdate && res.downloadUrl.isNotBlank()) {
                    updateInfo = res
                    updateMessage = "发现新版本 v${res.versionName}"
                } else if (manual) {
                    updateMessage = "当前已是最新版本 v${BuildConfig.VERSION_NAME}"
                }
            } catch (e: Exception) {
                if (manual) updateMessage = "检查失败：${e.message ?: "无法连接服务端"}"
            }
        }
    }

    /** 忽略可选更新；强制更新不允许关闭 */
    fun dismissUpdate() {
        val u = updateInfo
        if (u != null && !u.forceUpdate) {
            updateInfo = null
        }
    }

    private fun applyProfile(s: SettingsProfile) {
        val current = data ?: return
        data = current.copy(settings = s)
        dailyUsedSec = s.dailyUsedSec
        dailyLimitSec = s.dailyLimitSec
        onceLimitSec = s.onceLimitSec
        dailyLocked = s.dailyLocked
    }

    // ---------- 内容访问 ----------

    val collections: List<CollectionItem> get() = data?.collections ?: emptyList()
    val episodes: List<EpisodeItem> get() = data?.episodes ?: emptyList()

    fun collectionOf(id: String): CollectionItem? = collections.firstOrNull { it.id == id }
    fun episodeOf(id: String): EpisodeItem? = episodes.firstOrNull { it.id == id }

    fun selectCat(catId: String) {
        activeCat = catId
        prefs.activeCat = catId
    }

    /** 某合集手动选中的选集分段索引（null = 按上次播放定位，0 = 全部） */
    fun activeRangeOf(collectionId: String): Int? = prefs.activeRangeOf(collectionId)
    fun selectRange(collectionId: String, index: Int) = prefs.selectRange(collectionId, index)

    fun episodesOf(collectionId: String): List<EpisodeItem> =
        episodes.filter { it.collectionId == collectionId }.sortedBy { it.no }

    fun boundCountOf(collectionId: String): Int =
        episodesOf(collectionId).count { it.file.isNotEmpty() && it.playable }

    /** 把服务端返回的相对路径（/api/media/...、/api/video/...）补全为可访问的绝对地址 */
    fun absoluteUrl(path: String): String {
        if (path.isBlank()) return ""
        if (path.startsWith("http://") || path.startsWith("https://")) return path
        return prefs.serverBase.trimEnd('/') + (if (path.startsWith("/")) path else "/$path")
    }

    // ---------- 闸门与用量 ----------

    fun resetSession() {
        sessionUsedSec = 0
    }

    /**
     * 起播前向服务端请求权威判定；同时用服务端上下文校正本地计数。
     * 网络失败时抛出 ApiException，由播放页展示重试，不静默放行。
     */
    suspend fun evaluate(episodeId: String): GateResponse {
        val dayKey = data?.settings?.dayKey?.takeIf { it == todayKeyLocal() } ?: ""
        val res = withContext(Dispatchers.IO) {
            api.evaluateGate(episodeId, sessionUsedSec, dayKey)
        }
        val c = res.context
        dailyUsedSec = c.dailyUsedSec
        if (c.dailyLimitSec > 0) dailyLimitSec = c.dailyLimitSec
        if (c.onceLimitSec > 0) onceLimitSec = c.onceLimitSec
        dailyLocked = c.dailyLocked
        return res
    }

    /** 上报观看秒数：本地先行累计，经串行队列同步服务端并以回执校正 */
    fun reportUsage(sec: Int) {
        if (sec <= 0) return
        // 跨天保护：跨零点后不带旧日键，由服务端按当天记账
        if (dailyLocked) return
        dailyUsedSec += sec
        sessionUsedSec += sec
        pendingUsageSec += sec
        val dayKey = data?.settings?.dayKey?.takeIf { it == todayKeyLocal() } ?: ""
        viewModelScope.launch {
            usageMutex.withLock {
                val send = sec
                try {
                    val res = withContext(Dispatchers.IO) { api.reportUsage(send, dayKey) }
                    if (res.dailyLimitSec > 0) dailyLimitSec = res.dailyLimitSec
                    // 服务端回执 + 仍在队列中的本地增量 = 当前真实已看
                    val behind = (pendingUsageSec - send).coerceAtLeast(0)
                    dailyUsedSec = (res.usedSec + behind).coerceAtMost(maxOf(dailyLimitSec, res.usedSec))
                    dailyLocked = dailyLocked || res.dailyLocked || dailyUsedSec >= dailyLimitSec
                } catch (_: Exception) {
                    // 网络抖动：保留本地计数，不中断播放
                } finally {
                    pendingUsageSec = (pendingUsageSec - send).coerceAtLeast(0)
                }
            }
        }
    }

    // ---------- 后台设置 ----------

    /** 首启免授权设置生日；返回 null 表示成功 */
    suspend fun firstTimeSetup(birthday: String): String? {
        return try {
            val s = withContext(Dispatchers.IO) { api.firstTimeSetup(birthday) }
            applyProfile(s)
            null
        } catch (e: Exception) {
            e.message ?: "生日保存失败，请检查网络"
        }
    }

    /** 用后台授权密钥换取签名令牌；返回 null 表示成功 */
    suspend fun login(key: String): String? {
        return try {
            val token = withContext(Dispatchers.IO) { api.login(key.trim()) }
            prefs.adminToken = token
            adminTokenState = token
            null
        } catch (e: Exception) {
            e.message ?: "后台授权密钥验证失败"
        }
    }

    /**
     * 保存设置到服务端；返回 null 表示成功，否则返回错误文案。
     * key 首次设置或令牌失效时必填；newBase 不为空时先切换服务端地址。
     */
    suspend fun saveSettings(
        birthday: String? = null,
        dailyLimitMin: Int? = null,
        onceLimitMin: Int? = null,
        paceOnly: Boolean? = null,
        blockExternalLinks: Boolean? = null,
        newBase: String? = null,
        key: String? = null,
    ): String? {
        if (birthday != null && !isValidBirthday(birthday)) {
            return "生日格式必须为 YYYY-MM-DD 且为有效日期"
        }
        val previousBase = prefs.serverBase
        val previousAdmin = prefs.adminToken
        val previousParent = prefs.parentToken
        fun rollbackBase() {
            if (newBase == null) return
            prefs.serverBase = previousBase
            serverBase = previousBase
            // 连同令牌一起恢复，避免切换失败后丢失家长门禁
            prefs.adminToken = previousAdmin
            adminTokenState = previousAdmin
            prefs.parentToken = previousParent
            parentTokenState = previousParent
        }
        if (newBase != null) {
            prefs.serverBase = newBase
            serverBase = prefs.serverBase
            // 切换服务端后旧令牌失效
            prefs.adminToken = ""
            adminTokenState = ""
            prefs.parentToken = ""
            parentTokenState = ""
        }
        if (!key.isNullOrBlank()) {
            val err = login(key)
            if (err != null) {
                rollbackBase()
                return err
            }
        }
        if (adminTokenState.isEmpty()) {
            rollbackBase()
            return "请先输入后台授权密钥"
        }
        return try {
            val s = withContext(Dispatchers.IO) {
                api.patchSettings(
                    birthday = birthday,
                    dailyLimitMin = dailyLimitMin,
                    onceLimitMin = onceLimitMin,
                    paceOnly = paceOnly,
                    blockExternalLinks = blockExternalLinks,
                )
            }
            if (data != null) applyProfile(s) else refresh()
            null
        } catch (e: Exception) {
            // 地址切换失败时回滚，避免卡在不可达的新地址上
            rollbackBase()
            e.message ?: "保存失败"
        }
    }

    /** 进入家长中心时向服务端复核门禁状态，过期则清除本地解锁 */
    suspend fun refreshParentGate() {
        try {
            val st = withContext(Dispatchers.IO) { api.parentAuthStatus() }
            parentPinConfigured = st.optBoolean("configured", false)
            if (!st.optBoolean("authenticated", false) && parentTokenState.isNotEmpty()) {
                prefs.parentToken = ""
                parentTokenState = ""
            }
        } catch (_: Exception) {
            // 网络抖动时保留本地解锁状态，避免误锁
        }
    }

    private fun saveParentToken(token: String) {
        prefs.parentToken = token
        parentTokenState = token
        parentPinConfigured = true
    }

    /** 首次设置家长中心访问密码（无需后台授权密钥） */
    suspend fun setupParentPin(pin: String): String? {
        val value = pin.trim()
        if (value.length < 6) return "访问密码至少 6 位"
        return try {
            val token = withContext(Dispatchers.IO) { api.parentAuth("setup", pin = value) }
            if (token.isEmpty()) return "访问密码设置失败"
            saveParentToken(token)
            null
        } catch (e: Exception) {
            e.message ?: "访问密码设置失败"
        }
    }

    /** 输入访问密码解锁家长中心 */
    suspend fun verifyParentPin(pin: String): String? {
        val value = pin.trim()
        if (value.length < 6) return "访问密码至少 6 位"
        return try {
            val token = withContext(Dispatchers.IO) { api.parentAuth("verify", pin = value) }
            if (token.isEmpty()) return "访问密码验证失败"
            saveParentToken(token)
            null
        } catch (e: Exception) {
            e.message ?: "访问密码验证失败"
        }
    }

    /** 在家长中心内修改访问密码 */
    suspend fun changeParentPin(pin: String, newPin: String): String? {
        val current = pin.trim()
        val next = newPin.trim()
        if (next.length < 6) return "新访问密码至少 6 位"
        return try {
            val token = withContext(Dispatchers.IO) {
                api.parentAuth("change", pin = current, newPin = next)
            }
            if (token.isEmpty()) return "访问密码修改失败"
            saveParentToken(token)
            null
        } catch (e: Exception) {
            e.message ?: "访问密码修改失败"
        }
    }

    /** 忘记访问密码：凭后台授权密钥重设并解锁（与 Web 家长门禁一致） */
    suspend fun recoverParentPin(adminKey: String, newPin: String): String? {
        val next = newPin.trim()
        if (adminKey.isBlank()) return "请输入后台授权密钥"
        if (next.length < 6) return "新访问密码至少 6 位"
        return try {
            val token = withContext(Dispatchers.IO) {
                api.parentAuth("change", newPin = next, adminKey = adminKey.trim())
            }
            if (token.isEmpty()) return "访问密码重设失败"
            saveParentToken(token)
            null
        } catch (e: Exception) {
            e.message ?: "访问密码重设失败"
        }
    }

    /** 锁定家长中心门禁，不影响后台授权令牌 */
    fun logoutParent() {
        prefs.parentToken = ""
        parentTokenState = ""
    }

    companion object {
        fun todayKeyLocal(): String {
            val c = Calendar.getInstance()
            return "%04d-%02d-%02d".format(
                c.get(Calendar.YEAR),
                c.get(Calendar.MONTH) + 1,
                c.get(Calendar.DAY_OF_MONTH),
            )
        }
    }
}
