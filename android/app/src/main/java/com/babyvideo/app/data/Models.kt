package com.babyvideo.app.data

import org.json.JSONArray
import org.json.JSONObject

// ============================================================
// 与服务端 /api/* 契约一致的数据模型（字段名与 TypeScript 端一一对应）
// ============================================================

data class Age(val years: Int, val months: Int)

data class CollectionItem(
    val id: String,
    val title: String,
    val desc: String,
    val cat: List<String>,
    val zones: List<String>,
    val minAge: Int,
    val maxAge: Int,
    val pace: String,
    val orientation: String,
    val cover: String,
    val emoji: String,
    val from: String,
    val to: String,
    val source: String,
    val playable: Boolean,
)

data class EpisodeItem(
    val id: String,
    val collectionId: String,
    val no: Int,
    val title: String,
    val duration: Int,
    val pace: String,
    val orientation: String?,
    val file: String,
    val cover: String?,
    val emoji: String?,
    val from: String?,
    val to: String?,
    val source: String,
    val playable: Boolean,
    val videoUrl: String = "",
    val videoKind: String = "",
    val videoPlatform: String = "",
    val videoEmbed: String = "",
    val videoStream: String = "",
)

data class SettingsProfile(
    val birthday: String,
    val birthdaySet: Boolean,
    val customDailySec: Int?,
    val customOnceSec: Int?,
    val paceOnly: Boolean,
    val blockExternalLinks: Boolean = false,
    val age: Age,
    val zone: String,
    val dailyLimitSec: Int,
    val onceLimitSec: Int,
    val dailyUsedSec: Int,
    val dailyLocked: Boolean,
    val remainDailySec: Int,
    val dayKey: String,
)

data class BootstrapData(
    val collections: List<CollectionItem>,
    val episodes: List<EpisodeItem>,
    val settings: SettingsProfile,
    val favorites: List<String> = emptyList(),
    val progress: Map<String, WatchProgressEntry> = emptyMap(),
)

/** 统一播放源清单（与 Web lib/playback-manifest.ts、Harmony Models.ets 一致） */
data class PlaybackQuality(
    val id: String,
    val label: String,
    val height: Int,
    val bandwidth: Int,
    val url: String,
)

data class PlaybackSource(
    val type: String,
    val platform: String,
    val url: String,
    val qualities: List<PlaybackQuality>,
)

data class PlaybackManifest(
    val videoId: String,
    val title: String,
    val episode: Int,
    val defaultQuality: String,
    val sources: List<PlaybackSource>,
    val supportsSpeed: Boolean,
) {
    fun urlFor(qualityId: String): String =
        sources.flatMap { it.qualities }.firstOrNull { it.id == qualityId }?.url
            ?: sources.firstOrNull()?.url ?: ""
    fun hasQuality(qualityId: String): Boolean =
        sources.any { s -> s.qualities.any { it.id == qualityId } }
}

val PLAYBACK_SPEEDS = listOf(0.75, 1.0, 1.25, 1.5, 2.0)

data class GateContext(
    val age: Age,
    val zone: String,
    val dailyUsedSec: Int,
    val dailyLimitSec: Int,
    val onceLimitSec: Int,
    val sessionUsedSec: Int,
    val paceOnly: Boolean,
    val dailyLocked: Boolean,
    val remainDailySec: Int,
    val remainOnceSec: Int,
    val dayKey: String,
    val deviceId: String,
)

data class GateResponse(
    val result: String,
    val episodeId: String,
    val collectionId: String,
    val context: GateContext,
)

data class UsageResult(
    val usedSec: Int,
    val dailyLimitSec: Int,
    val dailyLocked: Boolean,
    val remainDailySec: Int,
)

/** 在线更新检查结果（来自 /api/app/version） */
data class AppUpdateInfo(
    val platform: String,
    val hasUpdate: Boolean,
    val forceUpdate: Boolean,
    val currentVersionCode: Int,
    val versionName: String,
    val versionCode: Int,
    val notes: String,
    val size: Long,
    val sha256: String,
    val downloadUrl: String,
    val storeUrl: String,
)

// ---------- 解析 ----------

private fun JSONObject.str(key: String, fallback: String = ""): String =
    if (isNull(key)) fallback else optString(key, fallback)

private fun JSONObject.optIntOrNull(key: String): Int? =
    if (isNull(key)) null else optInt(key, 0)

private fun JSONArray.toStringList(): List<String> {
    val out = ArrayList<String>(length())
    for (i in 0 until length()) out.add(optString(i, ""))
    return out
}

fun parseAge(o: JSONObject?): Age {
    if (o == null) return Age(0, 0)
    return Age(o.optInt("years", 0), o.optInt("months", 0))
}

fun parseCollection(o: JSONObject): CollectionItem = CollectionItem(
    id = o.str("id"),
    title = o.str("title"),
    desc = o.str("desc"),
    cat = o.optJSONArray("cat")?.toStringList() ?: emptyList(),
    zones = o.optJSONArray("zones")?.toStringList() ?: emptyList(),
    minAge = o.optInt("minAge", 0),
    maxAge = o.optInt("maxAge", 0),
    pace = o.str("pace", "慢"),
    orientation = o.str("orientation", "landscape"),
    cover = o.str("cover"),
    emoji = o.str("emoji", "🎬"),
    from = o.str("from", "#FFEFB9"),
    to = o.str("to", "#F8D5C4"),
    source = o.str("source", "本地媒体库"),
    playable = o.optBoolean("playable", true),
)

fun parseEpisode(o: JSONObject): EpisodeItem = EpisodeItem(
    id = o.str("id"),
    collectionId = o.str("collectionId"),
    no = o.optInt("no", 1),
    title = o.str("title"),
    duration = o.optInt("duration", 0).coerceAtLeast(1),
    pace = o.str("pace", "慢"),
    orientation = if (o.isNull("orientation")) null else o.str("orientation"),
    file = o.str("file"),
    cover = if (o.isNull("cover")) null else o.str("cover"),
    emoji = if (o.isNull("emoji")) null else o.str("emoji"),
    from = if (o.isNull("from")) null else o.str("from"),
    to = if (o.isNull("to")) null else o.str("to"),
    source = o.str("source"),
    playable = o.optBoolean("playable", false),
    videoUrl = o.str("videoUrl"),
    videoKind = o.str("videoKind"),
    videoPlatform = o.str("videoPlatform"),
    videoEmbed = o.str("videoEmbed"),
    videoStream = o.str("videoStream"),
)

fun parseSettings(o: JSONObject): SettingsProfile = SettingsProfile(
    birthday = o.str("birthday"),
    birthdaySet = o.optBoolean("birthdaySet", false),
    customDailySec = o.optIntOrNull("customDailySec"),
    customOnceSec = o.optIntOrNull("customOnceSec"),
    paceOnly = o.optBoolean("paceOnly", false),
    blockExternalLinks = o.optBoolean("blockExternalLinks", false),
    age = parseAge(o.optJSONObject("age")),
    zone = o.str("zone", "启蒙"),
    dailyLimitSec = o.optInt("dailyLimitSec", 0),
    onceLimitSec = o.optInt("onceLimitSec", 0),
    dailyUsedSec = o.optInt("dailyUsedSec", 0),
    dailyLocked = o.optBoolean("dailyLocked", false),
    remainDailySec = o.optInt("remainDailySec", 0),
    dayKey = o.str("dayKey"),
)

fun parseBootstrap(data: JSONObject): BootstrapData {
    val cols = ArrayList<CollectionItem>()
    data.optJSONArray("collections")?.let { arr ->
        for (i in 0 until arr.length()) arr.optJSONObject(i)?.let { cols.add(parseCollection(it)) }
    }
    val eps = ArrayList<EpisodeItem>()
    data.optJSONArray("episodes")?.let { arr ->
        for (i in 0 until arr.length()) arr.optJSONObject(i)?.let { eps.add(parseEpisode(it)) }
    }
    val settings = data.optJSONObject("settings")?.let { parseSettings(it) }
        ?: error("bootstrap 响应缺少 settings")
    val favorites = ArrayList<String>()
    data.optJSONArray("favorites")?.let { arr ->
        for (i in 0 until arr.length()) favorites.add(arr.optString(i, ""))
    }
    val progress = HashMap<String, WatchProgressEntry>()
    data.optJSONObject("progress")?.let { root ->
        val keys = root.keys()
        while (keys.hasNext()) {
            val id = keys.next()
            val o = root.optJSONObject(id) ?: continue
            progress[id] = WatchProgressEntry(
                collectionId = o.optString("collectionId", ""),
                posSec = o.optInt("posSec", 0),
                durationSec = o.optInt("durationSec", 0),
                updatedAt = o.optLong("updatedAt", 0L),
                completed = o.optBoolean("completed", false),
            )
        }
    }
    return BootstrapData(cols, eps, settings, favorites, progress)
}

fun parsePlaybackManifest(o: JSONObject): PlaybackManifest {
    val sources = ArrayList<PlaybackSource>()
    o.optJSONArray("sources")?.let { arr ->
        for (i in 0 until arr.length()) {
            val s = arr.optJSONObject(i) ?: continue
            val qs = ArrayList<PlaybackQuality>()
            s.optJSONArray("qualities")?.let { qa ->
                for (j in 0 until qa.length()) {
                    val q = qa.optJSONObject(j) ?: continue
                    qs.add(
                        PlaybackQuality(
                            id = q.optString("id", "auto"),
                            label = q.optString("label", "自动"),
                            height = q.optInt("height", 0),
                            bandwidth = q.optInt("bandwidth", 0),
                            url = q.optString("url", ""),
                        )
                    )
                }
            }
            sources.add(
                PlaybackSource(
                    type = s.optString("type", "mp4"),
                    platform = s.optString("platform", ""),
                    url = s.optString("url", ""),
                    qualities = qs,
                )
            )
        }
    }
    return PlaybackManifest(
        videoId = o.optString("videoId", ""),
        title = o.optString("title", ""),
        episode = o.optInt("episode", 1),
        defaultQuality = o.optString("defaultQuality", "auto"),
        sources = sources,
        supportsSpeed = o.optBoolean("supportsSpeed", true),
    )
}

fun parseGate(data: JSONObject): GateResponse {
    val ctx = data.optJSONObject("context")
    return GateResponse(
        result = data.str("result", "NotVisible"),
        episodeId = data.str("episodeId"),
        collectionId = data.str("collectionId"),
        context = GateContext(
            age = parseAge(ctx?.optJSONObject("age")),
            zone = ctx?.str("zone", "启蒙") ?: "启蒙",
            dailyUsedSec = ctx?.optInt("dailyUsedSec", 0) ?: 0,
            dailyLimitSec = ctx?.optInt("dailyLimitSec", 0) ?: 0,
            onceLimitSec = ctx?.optInt("onceLimitSec", 0) ?: 0,
            sessionUsedSec = ctx?.optInt("sessionUsedSec", 0) ?: 0,
            paceOnly = ctx?.optBoolean("paceOnly", false) ?: false,
            dailyLocked = ctx?.optBoolean("dailyLocked", false) ?: false,
            remainDailySec = ctx?.optInt("remainDailySec", 0) ?: 0,
            remainOnceSec = ctx?.optInt("remainOnceSec", 0) ?: 0,
            dayKey = ctx?.str("dayKey") ?: "",
            deviceId = ctx?.str("deviceId") ?: "",
        ),
    )
}

fun parseUsage(data: JSONObject): UsageResult = UsageResult(
    usedSec = data.optInt("usedSec", 0),
    dailyLimitSec = data.optInt("dailyLimitSec", 0),
    dailyLocked = data.optBoolean("dailyLocked", false),
    remainDailySec = data.optInt("remainDailySec", 0),
)

fun parseUpdate(data: JSONObject): AppUpdateInfo {
    val latest = if (data.isNull("latest")) null else data.optJSONObject("latest")
    return AppUpdateInfo(
        platform = data.str("platform", "android"),
        hasUpdate = data.optBoolean("hasUpdate", false),
        forceUpdate = data.optBoolean("forceUpdate", false),
        currentVersionCode = data.optInt("currentVersionCode", 0),
        versionName = latest?.str("versionName") ?: "",
        versionCode = latest?.optInt("versionCode", 0) ?: 0,
        notes = latest?.str("notes") ?: "",
        size = latest?.optLong("size", 0L) ?: 0L,
        sha256 = latest?.str("sha256") ?: "",
        downloadUrl = latest?.str("downloadUrl") ?: "",
        storeUrl = latest?.str("storeUrl") ?: "",
    )
}
