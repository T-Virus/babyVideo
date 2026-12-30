package com.babyvideo.app.data

import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/** 服务端业务错误（响应体 error 字段或网络不可达） */
class ApiException(message: String) : Exception(message)

/**
 * 双端共用的 REST 客户端：
 * 统一响应 { ok, data, error }；所有终端共享家庭额度，
 * 后台写操作需 X-Admin-Token（由超长授权密钥换取），家长中心门禁用 X-Parent-Token。
 */
class BabyApi(
    private val baseProvider: () -> String,
    private val adminTokenProvider: () -> String = { "" },
    private val parentTokenProvider: () -> String = { "" },
) {

    private fun request(path: String, method: String, body: JSONObject? = null): JSONObject {
        val base = baseProvider().trimEnd('/')
        var conn: HttpURLConnection? = null
        try {
            conn = (URL(base + path).openConnection() as HttpURLConnection).apply {
                requestMethod = method
                connectTimeout = 8000
                readTimeout = 15000
                setRequestProperty("Accept", "application/json")
                val adminToken = adminTokenProvider()
                if (adminToken.isNotEmpty()) setRequestProperty("X-Admin-Token", adminToken)
                val parentToken = parentTokenProvider()
                if (parentToken.isNotEmpty()) setRequestProperty("X-Parent-Token", parentToken)
            }
            if (body != null) {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
            val json = try {
                JSONObject(text)
            } catch (e: Exception) {
                throw ApiException("服务端响应异常 ($code)")
            }
            if (code !in 200..299 || !json.optBoolean("ok", false)) {
                throw ApiException(json.optString("error", "请求失败 ($code)"))
            }
            return json.optJSONObject("data") ?: JSONObject()
        } catch (e: ApiException) {
            throw e
        } catch (e: IOException) {
            throw ApiException("无法连接服务端：${e.message ?: "网络异常"}")
        } catch (e: Exception) {
            throw ApiException(e.message ?: "请求异常")
        } finally {
            conn?.disconnect()
        }
    }

    fun bootstrap(): BootstrapData = parseBootstrap(request("/api/bootstrap", "GET"))

    /** 首启免授权设置生日（仅首次允许，无需后台授权密钥） */
    fun firstTimeSetup(birthday: String): SettingsProfile =
        parseSettings(request("/api/setup", "POST", JSONObject().put("birthday", birthday)))

    fun login(key: String): String =
        request("/api/auth/login", "POST", JSONObject().put("key", key)).getString("token")

    /** 家长中心访问密码门禁状态（configured / authenticated / lockedSec） */
    fun parentAuthStatus(): JSONObject = request("/api/parent-auth", "GET")

    /** 访问密码设置 / 解锁 / 修改 / 凭后台授权密钥重设，返回家长门禁令牌 */
    fun parentAuth(action: String, pin: String = "", newPin: String = "", adminKey: String = ""): String {
        val body = JSONObject().put("action", action)
        if (pin.isNotEmpty()) body.put("pin", pin)
        if (newPin.isNotEmpty()) body.put("newPin", newPin)
        if (adminKey.isNotEmpty()) body.put("adminKey", adminKey)
        return request("/api/parent-auth", "POST", body).optString("token", "")
    }

    fun evaluateGate(episodeId: String, sessionUsedSec: Int, dayKey: String): GateResponse {
        val body = JSONObject()
            .put("episodeId", episodeId)
            .put("sessionUsedSec", sessionUsedSec)
        if (dayKey.isNotEmpty()) body.put("dayKey", dayKey)
        return parseGate(request("/api/gate/evaluate", "POST", body))
    }

    fun reportUsage(sec: Int, dayKey: String): UsageResult {
        val body = JSONObject().put("sec", sec)
        if (dayKey.isNotEmpty()) body.put("dayKey", dayKey)
        return parseUsage(request("/api/usage", "POST", body))
    }

    fun patchSettings(
        birthday: String? = null,
        dailyLimitMin: Int? = null,
        onceLimitMin: Int? = null,
        paceOnly: Boolean? = null,
        resetLimits: Boolean? = null,
    ): SettingsProfile {
        val body = JSONObject()
        if (birthday != null) body.put("birthday", birthday)
        if (dailyLimitMin != null) body.put("dailyLimitMin", dailyLimitMin)
        if (onceLimitMin != null) body.put("onceLimitMin", onceLimitMin)
        if (paceOnly != null) body.put("paceOnly", paceOnly)
        if (resetLimits == true) body.put("resetLimits", true)
        // 使用 POST 别名：HttpURLConnection 不支持 PATCH 方法
        return parseSettings(request("/api/settings", "POST", body))
    }

    /** 在线更新检查：/api/app/version?platform=android&versionCode=<当前版本号> */
    fun checkUpdate(platform: String, versionCode: Int): AppUpdateInfo {
        val p = URLEncoder.encode(platform, "UTF-8")
        return parseUpdate(request("/api/app/version?platform=$p&versionCode=$versionCode", "GET"))
    }

}
