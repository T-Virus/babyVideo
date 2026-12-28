package com.babyvideo.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.util.Calendar

/** 读取仓库共享的跨端规则向量，保证 Android 与 Web(lib/core.ts) 语义一致 */
class RuleVectorsTest {

    private fun vectorFile(): File {
        val candidates = listOf(
            File("../../shared/rule-vectors.tsv"),
            File("../shared/rule-vectors.tsv"),
            File("shared/rule-vectors.tsv"),
        )
        return candidates.firstOrNull { it.isFile }
            ?: throw AssertionError("找不到 shared/rule-vectors.tsv（工作目录：${System.getProperty("user.dir")}）")
    }

    private fun day(y: Int, m: Int, d: Int): Calendar =
        Calendar.getInstance().apply {
            set(y, m - 1, d, 12, 0, 0)
            set(Calendar.MILLISECOND, 0)
        }

    private fun collection(zone: String, minAge: Int, maxAge: Int, pace: String, playable: Boolean) =
        CollectionItem(
            id = "c1", title = "测试", desc = "", cat = listOf("habit"), zones = listOf(zone),
            minAge = minAge, maxAge = maxAge, pace = pace, orientation = "landscape",
            cover = "", emoji = "🎬", from = "#fff0dc", to = "#ffd39e",
            source = "本地媒体库", playable = playable,
        )

    private fun episode(pace: String, playable: Boolean, file: String) =
        EpisodeItem(
            id = "e1", collectionId = "c1", no = 1, title = "第一集", duration = 180,
            pace = pace, orientation = null, file = file, cover = null, emoji = null,
            from = null, to = null, source = "本地媒体库", playable = playable,
        )

    @Test
    fun matchesSharedRuleVectors() {
        val lines = vectorFile().readLines()
            .map { it.trim().removePrefix("\uFEFF").trim() }
            .filter { it.isNotEmpty() && !it.startsWith("#") }
        var checked = 0
        lines.forEach { line ->
            val f = line.split("\t", limit = 20)
            when (f[0]) {
                "AGE" -> {
                    val (birth, today, years, months) = listOf(f[1], f[2], f[3], f[4])
                    val y = today.substring(0, 4).toInt()
                    val m = today.substring(5, 7).toInt()
                    val d = today.substring(8, 10).toInt()
                    assertEquals("AGE $line", Age(years.toInt(), months.toInt()), Core.computeAge(birth, day(y, m, d)))
                }
                "ZONE" -> assertEquals("ZONE $line", f[3], Core.zoneOf(Age(f[1].toInt(), f[2].toInt())))
                "DAILY" -> assertEquals("DAILY $line", f[2].toInt(), Core.clampDailyLimit(f[1].toInt()))
                "ONCE" -> assertEquals("ONCE $line", f[3].toInt(), Core.clampOnceLimit(f[1].toInt(), f[2]))
                "GATE" -> {
                    val zone = f[1]
                    val c = collection(zone, f[2].toInt(), f[3].toInt(), f[4], f[5] == "1")
                    val e = episode(f[6], f[7] == "1", f[8])
                    val result = Core.evaluate(
                        e = e,
                        c = c,
                        age = Age(3, 0),
                        zone = zone,
                        paceOnly = f[9] == "1",
                        dailyUsedSec = f[10].toInt(),
                        dailyLimitSec = f[11].toInt(),
                        sessionUsedSec = f[12].toInt(),
                        onceLimitSec = f[13].toInt(),
                        dailyLocked = f[14] == "1",
                    )
                    assertEquals("GATE $line", f[15], result)
                }
                else -> throw AssertionError("未知向量类型：${f[0]}")
            }
            checked++
        }
        assertTrue("向量数量异常", checked >= 30)
    }
}
