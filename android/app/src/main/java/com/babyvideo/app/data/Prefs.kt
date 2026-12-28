package com.babyvideo.app.data

import android.content.Context

/** 本地轻量配置：服务端地址与设备号（用量与家长设置按设备隔离） */
class Prefs(context: Context) {
    private val sp = context.applicationContext.getSharedPreferences("baby_prefs", Context.MODE_PRIVATE)

    var serverBase: String
        get() = sp.getString(KEY_BASE, null) ?: DEFAULT_BASE
        set(value) {
            sp.edit().putString(KEY_BASE, normalizeBase(value)).apply()
        }

    val deviceId: String
        get() {
            var id = sp.getString(KEY_DEVICE, null)
            if (id.isNullOrBlank()) {
                id = "android-${System.currentTimeMillis().toString(36)}-${(100000..999999).random()}"
                sp.edit().putString(KEY_DEVICE, id).apply()
            }
            return id
        }

    /** 家长 PIN 换取的签名令牌，用于修改生日/时长等家长设置 */
    var adminToken: String
        get() = sp.getString(KEY_ADMIN_TOKEN, "") ?: ""
        set(value) { sp.edit().putString(KEY_ADMIN_TOKEN, value).apply() }

    /** 家长在后台签发的专属设备凭证，决定本机的独立限额 */
    var deviceToken: String
        get() = sp.getString(KEY_DEVICE_TOKEN, "") ?: ""
        set(value) { sp.edit().putString(KEY_DEVICE_TOKEN, value).apply() }

    companion object {
        const val DEFAULT_BASE = "http://10.0.2.2:3000"
        private const val KEY_BASE = "baby.server.base"
        private const val KEY_DEVICE = "baby.device.id"
        private const val KEY_ADMIN_TOKEN = "baby.admin.token"
        private const val KEY_DEVICE_TOKEN = "baby.device.token"

        fun normalizeBase(raw: String): String {
            var s = raw.trim()
            if (s.isEmpty()) return DEFAULT_BASE
            if (!s.startsWith("http://") && !s.startsWith("https://")) s = "http://$s"
            return s.trimEnd('/')
        }
    }
}
