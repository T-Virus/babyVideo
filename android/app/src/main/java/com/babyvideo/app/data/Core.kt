package com.babyvideo.app.data

import java.util.Calendar

// ============================================================
// 核心规则（服务端 lib/core.ts 的原生镜像）
// 铁律：年龄/分区/时长钳制/可见性/闸门判定只由服务端 evaluate 权威决定，
// 本层仅用于端内展示过滤与提前提示，起播前仍必须调用 /api/gate/evaluate。
// ============================================================

data class ZoneRule(val onceSec: Int, val dailySec: Int)

object Core {
    const val HARD_DAILY_CAP_SEC = 60 * 60
    const val MIN_DAILY_LIMIT_SEC = 5 * 60
    // 最近播放 / 观看记录保留上限：超出时按 updatedAt 移除最旧，仅保留最新 8 条（三端一致）
    const val RECENT_PROGRESS_LIMIT = 8

    val ZONE_ORDER: List<String> = listOf("启蒙", "探索", "进阶", "成长")

    val ZONE_RULES: Map<String, ZoneRule> = mapOf(
        "启蒙" to ZoneRule(onceSec = 10 * 60, dailySec = 20 * 60),
        "探索" to ZoneRule(onceSec = 15 * 60, dailySec = 30 * 60),
        "进阶" to ZoneRule(onceSec = 20 * 60, dailySec = 45 * 60),
        "成长" to ZoneRule(onceSec = 25 * 60, dailySec = 60 * 60),
    )

    // 分区对应的固定月龄区间（maxAge = 0 表示不限上限）
    val ZONE_AGE_RANGES: Map<String, Pair<Int, Int>> = mapOf(
        "启蒙" to (0 to 35),
        "探索" to (36 to 47),
        "进阶" to (48 to 59),
        "成长" to (60 to 0),
    )

    fun ruleOf(zone: String): ZoneRule = ZONE_RULES[zone] ?: ZONE_RULES.getValue("启蒙")

    /** 适用规则由所选分区自动派生 */
    fun ageRangeOfZones(zones: List<String>): Pair<Int, Int> {
        val valid = zones.filter { it in ZONE_AGE_RANGES }
        if (valid.isEmpty()) return 0 to 0
        val minAge = valid.minOf { ZONE_AGE_RANGES.getValue(it).first }
        val maxAge = if (valid.any { ZONE_AGE_RANGES.getValue(it).second == 0 }) {
            0
        } else {
            valid.maxOf { ZONE_AGE_RANGES.getValue(it).second }
        }
        return minAge to maxAge
    }

    /** 年龄计算：2/29 生日按 2/28 满岁；生日未到不提前进档 */
    fun computeAge(birth: String, today: Calendar = Calendar.getInstance()): Age {
        val parts = birth.split("-")
        if (parts.size != 3) return Age(0, 0)
        val by = parts[0].toIntOrNull() ?: return Age(0, 0)
        val bm = parts[1].toIntOrNull() ?: return Age(0, 0)
        val bd = parts[2].toIntOrNull() ?: return Age(0, 0)
        if (bm !in 1..12 || bd !in 1..31) return Age(0, 0)
        val effDay = if (bm == 2 && bd == 29) 28 else bd
        var months = (today.get(Calendar.YEAR) - by) * 12 + (today.get(Calendar.MONTH) + 1 - bm)
        if (today.get(Calendar.DAY_OF_MONTH) < effDay) months -= 1
        if (months < 0) months = 0
        return Age(months / 12, months % 12)
    }

    /** ≤2 岁启蒙 / 3 岁探索 / 4 岁进阶 / ≥5 岁成长 */
    fun zoneOf(age: Age): String = when {
        age.years <= 2 -> "启蒙"
        age.years == 3 -> "探索"
        age.years == 4 -> "进阶"
        else -> "成长"
    }

    /** 每日上限钳制：[5, 60] 分钟 */
    fun clampDailyLimit(sec: Int): Int = sec.coerceIn(MIN_DAILY_LIMIT_SEC, HARD_DAILY_CAP_SEC)

    /** 单次上限钳制：不得超过分区单次档位上限 */
    fun clampOnceLimit(sec: Int, zone: String): Int = sec.coerceIn(60, ruleOf(zone).onceSec)

    fun ageMonths(age: Age): Int = age.years * 12 + age.months

    private fun paceAllowed(pace: String, paceOnly: Boolean): Boolean =
        !paceOnly || pace == "极慢" || pace == "慢"

    /** 合集可见性：可播 / 分区 / 月龄 / 慢节奏 */
    fun visibleCollection(
        c: CollectionItem,
        age: Age,
        zone: String,
        paceOnly: Boolean,
    ): Boolean {
        if (!c.playable) return false
        if (!c.zones.contains(zone)) return false
        val m = ageMonths(age)
        if (m < c.minAge) return false
        if (c.maxAge > 0 && m > c.maxAge) return false
        if (!paceAllowed(c.pace, paceOnly)) return false
        return true
    }

    /** 分集可见性：所属合集可见 + 已绑定文件 + 慢节奏 */
    fun visibleEpisode(
        e: EpisodeItem,
        c: CollectionItem,
        age: Age,
        zone: String,
        paceOnly: Boolean,
        blockExternalLinks: Boolean = false,
    ): Boolean {
        if (!visibleCollection(c, age, zone, paceOnly)) return false
        if (!e.playable || e.file.isEmpty()) return false
        if (!paceAllowed(e.pace, paceOnly)) return false
        if (blockExternalLinks && e.videoKind == "embed" && e.videoEmbed.isNotEmpty() &&
            !e.videoPlatform.equals("bilibili", ignoreCase = true) &&
            !e.videoUrl.contains("bilibili.com", ignoreCase = true)
        ) return false
        return true
    }

    /** 闸门规则镜像：与服务端 lib/core.ts evaluate 一一对应（仅用于展示过滤，起播仍以服务端为准） */
    fun evaluate(
        e: EpisodeItem,
        c: CollectionItem,
        age: Age,
        zone: String,
        paceOnly: Boolean,
        dailyUsedSec: Int,
        dailyLimitSec: Int,
        sessionUsedSec: Int,
        onceLimitSec: Int,
        dailyLocked: Boolean,
    ): String {
        if (!visibleEpisode(e, c, age, zone, paceOnly)) return "NotVisible"
        if (dailyLocked || dailyUsedSec >= dailyLimitSec) return "DailyLock"
        if (sessionUsedSec >= onceLimitSec) return "OnceLimit"
        return "Allow"
    }

    /** 分集是否走原生播放器（其余为封面动效模拟播放，与 Web 端一致） */
    fun isStreamable(file: String): Boolean =
        file.startsWith("/api/media/") || file.startsWith("/api/video/") ||
            Regex("^(https?:)?//", RegexOption.IGNORE_CASE).containsMatchIn(file)
}

/** 生日格式校验：YYYY-MM-DD 且为真实存在的日期 */
fun isValidBirthday(s: String): Boolean {
    val m = Regex("^(\\d{4})-(\\d{2})-(\\d{2})$").matchEntire(s.trim()) ?: return false
    val y = m.groupValues[1].toInt()
    val mo = m.groupValues[2].toInt()
    val d = m.groupValues[3].toInt()
    if (mo !in 1..12 || d !in 1..31) return false
    val c = Calendar.getInstance()
    c.set(y, mo - 1, d)
    return c.get(Calendar.YEAR) == y &&
        c.get(Calendar.MONTH) == mo - 1 &&
        c.get(Calendar.DAY_OF_MONTH) == d
}

/** 把 "H:MM" / "M:SS" 秒数格式化为 "X分YY秒" 或 "MM:SS" */
fun fmtClock(sec: Int): String {
    val s = sec.coerceAtLeast(0)
    val m = s / 60
    val r = s % 60
    return "%d:%02d".format(m, r)
}

fun fmtMinutesCn(sec: Int): String {
    val s = sec.coerceAtLeast(0)
    val m = s / 60
    val r = s % 60
    return if (r == 0) "${m} 分钟" else "${m} 分 ${r} 秒"
}

/** 合集/分集时长展示：X分钟 或 X分Y秒 */
fun fmtDuration(sec: Int): String {
    if (sec <= 0) return "—"
    val m = sec / 60
    val r = sec % 60
    return if (r > 0) "${m}分${r}秒" else "${m}分钟"
}

/** 选集分段：每 10 集一组，标签按真实集号生成（1~10、11~20……），三端统一 */
const val EPISODE_TAB_SIZE = 10

data class EpisodeRange<T>(val label: String, val from: Int, val to: Int, val items: List<T>)

fun <T> episodeRanges(eps: List<T>, noOf: (T) -> Int): List<EpisodeRange<T>> {
    return eps.sortedBy(noOf).chunked(EPISODE_TAB_SIZE).map { items ->
        val from = noOf(items.first())
        val to = noOf(items.last())
        EpisodeRange("$from~$to", from, to, items)
    }
}

fun <T> episodeRangeIndex(ranges: List<EpisodeRange<T>>, no: Int): Int {
    val idx = ranges.indexOfFirst { it.from <= no && no <= it.to }
    return if (idx >= 0) idx else 0
}
