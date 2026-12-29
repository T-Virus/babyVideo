package com.babyvideo.app.data

import android.content.Context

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

    companion object {
        /** 服务端地址固定：家庭服务器公网 IP，三端写死，首启无需填写 */
        const val DEFAULT_BASE = "http://47.96.161.5"
        private const val KEY_BASE = "baby.server.base"
        private const val KEY_ADMIN_TOKEN = "baby.admin.token"
        private const val KEY_PARENT_TOKEN = "baby.parent.token"
        private const val KEY_WATCH_PROGRESS = "baby.watch.progress"
        private const val KEY_AUTO_NEXT = "baby.auto.next"

        fun normalizeBase(raw: String): String {
            var s = raw.trim()
            if (s.isEmpty()) return DEFAULT_BASE
            if (!s.startsWith("http://") && !s.startsWith("https://")) s = "http://$s"
            return s.trimEnd('/')
        }
    }
}
