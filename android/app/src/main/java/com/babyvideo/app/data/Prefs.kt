package com.babyvideo.app.data

import android.content.Context
import org.json.JSONObject

/** 本地轻量配置：服务端地址与授权令牌（全部终端共享家庭额度） */
class Prefs(context: Context) {
    private val sp = context.applicationContext.getSharedPreferences("baby_prefs", Context.MODE_PRIVATE)

    var serverBase: String
        get() = sp.getString(KEY_BASE, null) ?: DEFAULT_BASE
        set(value) {
            sp.edit().putString(KEY_BASE, normalizeBase(value)).apply()
        }

    /** 后台授权密钥换取的签名令牌，用于修改生日/时长等设置 */
    var adminToken: String
        get() = sp.getString(KEY_ADMIN_TOKEN, "") ?: ""
        set(value) { sp.edit().putString(KEY_ADMIN_TOKEN, value).apply() }

    /** 家长中心访问密码换取的门禁令牌，仅用于进入家长中心 */
    var parentToken: String
        get() = sp.getString(KEY_PARENT_TOKEN, "") ?: ""
        set(value) { sp.edit().putString(KEY_PARENT_TOKEN, value).apply() }

    /** 本机观看进度记录（JSON map，键名与 Web / HarmonyOS 一致） */
    var watchProgressJson: String
        get() = sp.getString(KEY_WATCH_PROGRESS, "{}") ?: "{}"
        set(value) { sp.edit().putString(KEY_WATCH_PROGRESS, value).commit() }

    /** 播完自动下一集开关，默认开启 */
    var autoNext: Boolean
        get() = sp.getBoolean(KEY_AUTO_NEXT, true)
        set(value) { sp.edit().putBoolean(KEY_AUTO_NEXT, value).commit() }

    /** 首页选中的分类 id，返回首页时恢复（三端统一本机偏好） */
    var activeCat: String
        get() = sp.getString(KEY_ACTIVE_CAT, "") ?: ""
        set(value) { sp.edit().putString(KEY_ACTIVE_CAT, value).commit() }

    /** 播放页清晰度偏好（"auto" 或 "720p"） */
    var playerQuality: String
        get() = sp.getString(KEY_PLAYER_QUALITY, "auto") ?: "auto"
        set(value) { sp.edit().putString(KEY_PLAYER_QUALITY, value.ifBlank { "auto" }).commit() }

    /** 播放页倍速偏好（0.75 / 1 / 1.25 / 1.5 / 2） */
    var playerSpeed: Float
        get() = sp.getFloat(KEY_PLAYER_SPEED, 1f)
        set(value) { sp.edit().putFloat(KEY_PLAYER_SPEED, value).commit() }

    /** 各合集选中的选集分段索引（JSON map，键名与 Web / HarmonyOS 一致） */
    var activeRangeJson: String
        get() = sp.getString(KEY_ACTIVE_RANGE, "{}") ?: "{}"
        set(value) { sp.edit().putString(KEY_ACTIVE_RANGE, value).commit() }

    /** 某合集手动选中的选集分段索引；null 表示从未手动选过（按上次播放定位），0 表示「全部」 */
    fun activeRangeOf(collectionId: String): Int? {
        if (collectionId.isBlank()) return null
        return try {
            val obj = JSONObject(activeRangeJson)
            if (obj.has(collectionId)) obj.optInt(collectionId, 0).coerceAtLeast(0) else null
        } catch (e: Exception) {
            null
        }
    }

    fun selectRange(collectionId: String, index: Int) {
        if (collectionId.isBlank()) return
        val map = try {
            JSONObject(activeRangeJson)
        } catch (e: Exception) {
            JSONObject()
        }
        map.put(collectionId, index.coerceAtLeast(0))
        if (map.length() > MAX_ACTIVE_RANGES) {
            val keys = mutableListOf<String>()
            val it = map.keys()
            while (it.hasNext()) keys.add(it.next())
            keys.take(map.length() - MAX_ACTIVE_RANGES).forEach { map.remove(it) }
        }
        activeRangeJson = map.toString()
    }

    companion object {
        /** 服务端地址固定：家庭服务器公网 IP，三端写死，首启无需填写 */
        const val DEFAULT_BASE = "http://47.96.161.5"
        private const val KEY_BASE = "baby.server.base"
        private const val KEY_ADMIN_TOKEN = "baby.admin.token"
        private const val KEY_PARENT_TOKEN = "baby.parent.token"
        private const val KEY_WATCH_PROGRESS = "baby.watch.progress"
        private const val KEY_AUTO_NEXT = "baby.auto.next"
        private const val KEY_ACTIVE_CAT = "baby.active.cat"
        private const val KEY_ACTIVE_RANGE = "baby.active.range"
        private const val KEY_PLAYER_QUALITY = "baby.player.quality"
        private const val KEY_PLAYER_SPEED = "baby.player.speed"
        private const val MAX_ACTIVE_RANGES = 100

        fun normalizeBase(raw: String): String {
            var s = raw.trim()
            if (s.isEmpty()) return DEFAULT_BASE
            if (!s.startsWith("http://") && !s.startsWith("https://")) s = "http://$s"
            return s.trimEnd('/')
        }
    }
}
