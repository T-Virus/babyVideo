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

    companion object {
        const val DEFAULT_BASE = "http://10.0.2.2:3000"
        private const val KEY_BASE = "baby.server.base"
        private const val KEY_ADMIN_TOKEN = "baby.admin.token"
        private const val KEY_PARENT_TOKEN = "baby.parent.token"

        fun normalizeBase(raw: String): String {
            var s = raw.trim()
            if (s.isEmpty()) return DEFAULT_BASE
            if (!s.startsWith("http://") && !s.startsWith("https://")) s = "http://$s"
            return s.trimEnd('/')
        }
    }
}
