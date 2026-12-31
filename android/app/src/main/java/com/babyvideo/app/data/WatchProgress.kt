package com.babyvideo.app.data

import org.json.JSONObject

// ============================================================
// 本机观看进度记录（与 Web lib/watch-progress.ts、HarmonyOS WatchProgress.ets 同契约）
// 仅保存在本机 SharedPreferences，不影响家庭共享时长的服务端记账
// 用于「继续观看 / 上次看到哪里」、断点续播与播完自动下一集
// 仅保留最近 8 条（Core.RECENT_PROGRESS_LIMIT），写入新数据时按 updatedAt 移除最旧
// ============================================================

data class WatchProgressEntry(
    val collectionId: String,
    val posSec: Int,
    val durationSec: Int,
    val updatedAt: Long,
    val completed: Boolean = false,
)

data class ResumeTarget(
    val episodeId: String,
    val posSec: Int,
    val reason: String, // continue | next | start | rewatch
)

data class LastPlayed(
    val episodeId: String,
    val no: Int,
    val posSec: Int,
    val durationSec: Int,
    val updatedAt: Long,
)

class WatchProgress(private val prefs: Prefs) {

    var autoNext: Boolean
        get() = prefs.autoNext
        set(value) { prefs.autoNext = value }

    fun get(episodeId: String): WatchProgressEntry? = readMap()[episodeId]

    fun save(
        episodeId: String,
        collectionId: String,
        posSec: Int,
        durationSec: Int,
        completed: Boolean = false,
    ) {
        if (episodeId.isBlank()) return
        val map = readMap()
        val pos = posSec.coerceAtLeast(0)
        // 已看完的分集再次打开，不足续播阈值就退出时不覆盖「已看完」标记
        val prev = map[episodeId]
        if (!completed && pos < RESUME_MIN_SEC && prev != null && isCompleted(prev)) return
        map[episodeId] = WatchProgressEntry(
            collectionId = collectionId,
            posSec = pos,
            durationSec = durationSec.coerceAtLeast(0),
            updatedAt = nextUpdatedAt(),
            completed = completed,
        )
        writeMap(map)
    }

    fun clear(episodeId: String) {
        val map = readMap()
        if (map.remove(episodeId) != null) writeMap(map)
    }

    fun isCompleted(entry: WatchProgressEntry?): Boolean {
        if (entry == null) return false
        return entry.completed || (entry.durationSec > 0 && entry.posSec >= entry.durationSec - COMPLETE_TAIL_SEC)
    }

    /** 当前集之后的下一集可播放分集 */
    fun nextPlayable(eps: List<EpisodeItem>, currentId: String): EpisodeItem? {
        val ordered = playable(eps)
        val idx = ordered.indexOfFirst { it.id == currentId }
        if (idx < 0) return null
        return ordered.getOrNull(idx + 1)
    }

    /** 当前集之前的上一集可播放分集 */
    fun prevPlayable(eps: List<EpisodeItem>, currentId: String): EpisodeItem? {
        val ordered = playable(eps)
        val idx = ordered.indexOfFirst { it.id == currentId }
        if (idx <= 0) return null
        return ordered[idx - 1]
    }

    /** 合并云端进度：同一分集按 updatedAt 取新 */
    fun mergeRemote(remote: Map<String, WatchProgressEntry>) {
        if (remote.isEmpty()) return
        val map = readMap()
        var changed = false
        for ((id, e) in remote) {
            val prev = map[id]
            if (e.collectionId.isNotBlank() && (prev == null || e.updatedAt > prev.updatedAt)) {
                map[id] = e
                changed = true
            }
        }
        // 即使云端没有新增，也顺手清理历史遗留的超限本机记录
        if (changed || map.size > Core.RECENT_PROGRESS_LIMIT) writeMap(map)
    }

    /** 首页「最近播放」：按更新时间倒序，仅保留有效分集与合集 */
    fun recent(
        eps: List<EpisodeItem>,
        cols: List<CollectionItem>,
        limit: Int = Core.RECENT_PROGRESS_LIMIT,
    ): List<Pair<EpisodeItem, WatchProgressEntry>> {
        val epById = eps.associateBy { it.id }
        val colIds = cols.map { it.id }.toSet()
        return readMap().entries
            .filter { (id, e) ->
                e.updatedAt > 0 && e.collectionId in colIds &&
                    epById[id]?.let { it.playable && it.file.isNotBlank() } == true
            }
            .sortedByDescending { it.value.updatedAt }
            .take(limit)
            .mapNotNull { (id, e) -> epById[id]?.let { it to e } }
    }

    /** 进度版本号，供界面在云端合并后刷新「最近播放」 */
    fun revision(): Long = readMap().values.maxOfOrNull { it.updatedAt } ?: 0L

    /** 待上传的本机进度（按更新时间降序，最多保留最近 8 条） */
    fun entriesForSync(): List<Pair<String, WatchProgressEntry>> =
        readMap().entries
            .sortedByDescending { it.value.updatedAt }
            .take(Core.RECENT_PROGRESS_LIMIT)
            .map { it.key to it.value }

    /** 合集最近一次播放的分集与进度（用于信息卡上「上次播放」回显） */
    fun lastPlayed(collectionId: String, eps: List<EpisodeItem>): LastPlayed? {
        val ordered = playable(eps.filter { it.collectionId == collectionId })
        val map = readMap()
        val best = ordered.mapNotNull { ep -> map[ep.id]?.let { ep to it } }
            .maxByOrNull { it.second.updatedAt }
        return best?.let { (ep, e) -> LastPlayed(ep.id, ep.no, e.posSec, e.durationSec, e.updatedAt) }
    }

    /** 合集「继续观看」目标：未完成续播 → 已看完推下一集 → 从头开始 */
    fun resumeTarget(collectionId: String, eps: List<EpisodeItem>): ResumeTarget? {
        val ordered = playable(eps.filter { it.collectionId == collectionId })
        if (ordered.isEmpty()) return null
        val map = readMap()
        val entries = ordered
            .mapNotNull { ep -> map[ep.id]?.let { ep to it } }
            .sortedByDescending { it.second.updatedAt }

        val inProgress = entries.firstOrNull { (_, e) -> !isCompleted(e) && e.posSec >= RESUME_MIN_SEC }
        if (inProgress != null) {
            return ResumeTarget(inProgress.first.id, inProgress.second.posSec, "continue")
        }
        val latest = entries.firstOrNull()
        if (latest != null) {
            if (isCompleted(latest.second)) {
                val idx = ordered.indexOfFirst { it.id == latest.first.id }
                val next = ordered.getOrNull(idx + 1)
                if (next != null) return ResumeTarget(next.id, 0, "next")
                return ResumeTarget(latest.first.id, 0, "rewatch")
            }
            return ResumeTarget(latest.first.id, 0, "continue")
        }
        return ResumeTarget(ordered.first().id, 0, "start")
    }

    private fun playable(eps: List<EpisodeItem>): List<EpisodeItem> =
        eps.filter { it.playable && it.file.isNotBlank() }.sortedBy { it.no }

    /** 同一毫秒内连续保存也保证严格递增，便于稳定判断「最近观看」 */
    private fun nextUpdatedAt(): Long = synchronized(stampLock) {
        lastUpdatedAt = maxOf(System.currentTimeMillis(), lastUpdatedAt + 1)
        lastUpdatedAt
    }

    private fun readMap(): MutableMap<String, WatchProgressEntry> {
        val out = LinkedHashMap<String, WatchProgressEntry>()
        try {
            val root = JSONObject(prefs.watchProgressJson)
            val keys = root.keys()
            while (keys.hasNext()) {
                val id = keys.next()
                val o = root.optJSONObject(id) ?: continue
                out[id] = WatchProgressEntry(
                    collectionId = o.optString("collectionId", ""),
                    posSec = o.optInt("posSec", 0),
                    durationSec = o.optInt("durationSec", 0),
                    updatedAt = o.optLong("updatedAt", 0L),
                    completed = o.optBoolean("completed", false),
                )
            }
        } catch (_: Exception) {
            // 损坏的本地记录直接忽略，从空记录重新开始
        }
        return out
    }

    private fun writeMap(map: MutableMap<String, WatchProgressEntry>) {
        if (map.size > Core.RECENT_PROGRESS_LIMIT) {
            map.entries
                .sortedBy { it.value.updatedAt }
                .take(map.size - Core.RECENT_PROGRESS_LIMIT)
                .forEach { map.remove(it.key) }
        }
        val root = JSONObject()
        for ((id, e) in map) {
            val o = JSONObject()
            o.put("collectionId", e.collectionId)
            o.put("posSec", e.posSec)
            o.put("durationSec", e.durationSec)
            o.put("updatedAt", e.updatedAt)
            o.put("completed", e.completed)
            root.put(id, o)
        }
        prefs.watchProgressJson = root.toString()
    }

    companion object {
        const val RESUME_MIN_SEC = 3
        const val COMPLETE_TAIL_SEC = 5
        private val stampLock = Any()
        private var lastUpdatedAt = 0L
    }
}
