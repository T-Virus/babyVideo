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

    companion object {
        const val DEFAULT_BASE = "http://10.0.2.2:3000"
        private const val KEY_BASE = "baby.server.base"
        private const val KEY_DEVICE = "baby.device.id"

        fun normalizeBase(raw: String): String {
            var s = raw.trim()
            if (s.isEmpty()) return DEFAULT_BASE
            if (!s.startsWith("http://") && !s.startsWith("https://")) s = "http://$s"
            return s.trimEnd('/')
        }
    }
}
