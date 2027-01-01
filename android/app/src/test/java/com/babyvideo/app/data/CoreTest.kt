package com.babyvideo.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar

/** 校验原生镜像规则与服务端 lib/core.ts 语义一致 */
class CoreTest {

    private fun day(y: Int, m: Int, d: Int): Calendar =
        Calendar.getInstance().apply {
            set(y, m - 1, d, 12, 0, 0)
            set(Calendar.MILLISECOND, 0)
        }

    private fun collection(
        zones: List<String> = listOf("启蒙"),
        minAge: Int = 12,
        maxAge: Int = 48,
        pace: String = "慢",
        playable: Boolean = true,
    ) = CollectionItem(
        id = "c1", title = "测试", desc = "", cat = listOf("habit"), zones = zones,
        minAge = minAge, maxAge = maxAge, pace = pace, orientation = "landscape",
        cover = "", emoji = "🧸", from = "#fff0dc", to = "#ffd39e",
        source = "本地媒体库", playable = playable,
    )

    private fun episode(
        file: String = "/data/baby/c1/e1.mp4",
        playable: Boolean = true,
        pace: String = "慢",
    ) = EpisodeItem(
        id = "e1", collectionId = "c1", no = 1, title = "第一集", duration = 180,
        pace = pace, orientation = null, file = file, cover = null, emoji = null,
        from = null, to = null, source = "本地媒体库", playable = playable,
    )

    @Test
    fun leapBirthdayTurnsOnFeb28() {
        assertEquals(Age(1, 0), Core.computeAge("2024-02-29", day(2025, 2, 28)))
        assertEquals(Age(0, 11), Core.computeAge("2024-02-29", day(2025, 2, 27)))
    }

    @Test
    fun ageDoesNotAdvanceBeforeBirthday() {
        assertEquals(Age(2, 11), Core.computeAge("2023-06-15", day(2026, 6, 14)))
        assertEquals(Age(3, 0), Core.computeAge("2023-06-15", day(2026, 6, 15)))
    }

    @Test
    fun zoneBoundaries() {
        assertEquals("启蒙", Core.zoneOf(Age(0, 6)))
        assertEquals("启蒙", Core.zoneOf(Age(2, 11)))
        assertEquals("探索", Core.zoneOf(Age(3, 0)))
        assertEquals("进阶", Core.zoneOf(Age(4, 0)))
        assertEquals("进阶", Core.zoneOf(Age(4, 11)))
        assertEquals("成长", Core.zoneOf(Age(5, 0)))
        assertEquals("成长", Core.zoneOf(Age(9, 0)))
    }

    @Test
    fun ageRangeDerivedFromZones() {
        assertEquals(0 to 35, Core.ageRangeOfZones(listOf("启蒙")))
        assertEquals(36 to 47, Core.ageRangeOfZones(listOf("探索")))
        assertEquals(48 to 59, Core.ageRangeOfZones(listOf("进阶")))
        assertEquals(60 to 0, Core.ageRangeOfZones(listOf("成长")))
        assertEquals(0 to 47, Core.ageRangeOfZones(listOf("启蒙", "探索")))
        assertEquals(48 to 0, Core.ageRangeOfZones(listOf("成长", "进阶")))
    }

    @Test
    fun dailyLimitClampedTo5And60Minutes() {
        assertEquals(300, Core.clampDailyLimit(0))
        assertEquals(300, Core.clampDailyLimit(299))
        assertEquals(1200, Core.clampDailyLimit(1200))
        assertEquals(3600, Core.clampDailyLimit(3600))
        assertEquals(3600, Core.clampDailyLimit(9999))
    }

    @Test
    fun onceLimitClampedByZoneCeiling() {
        assertEquals(60, Core.clampOnceLimit(0, "启蒙"))
        assertEquals(300, Core.clampOnceLimit(300, "启蒙"))
        assertEquals(600, Core.clampOnceLimit(1200, "启蒙"))
        assertEquals(900, Core.clampOnceLimit(1200, "探索"))
        assertEquals(1200, Core.clampOnceLimit(3600, "进阶"))
        assertEquals(1500, Core.clampOnceLimit(1800, "成长"))
    }

    @Test
    fun visibilityFollowsZoneAgePaceRules() {
        val c = collection(zones = listOf("启蒙", "探索"), minAge = 12, maxAge = 48)
        assertTrue(Core.visibleCollection(c, Age(1, 0), "启蒙", false))
        assertFalse(Core.visibleCollection(c, Age(1, 0), "进阶", false))
        assertFalse(Core.visibleCollection(c, Age(0, 11), "启蒙", false))
        assertFalse(Core.visibleCollection(c, Age(4, 1), "启蒙", false))
        assertTrue(Core.visibleCollection(c, Age(4, 0), "探索", false))
        // paceOnly 时节奏为「正常」的合集不可见
        val fast = collection(pace = "正常")
        assertFalse(Core.visibleCollection(fast, Age(1, 0), "启蒙", true))
        assertTrue(Core.visibleCollection(fast, Age(1, 0), "启蒙", false))
    }

    @Test
    fun episodeVisibilityRequiresBoundFile() {
        val c = collection()
        val ok = episode()
        val unbound = episode(file = "", playable = false)
        assertTrue(Core.visibleEpisode(ok, c, Age(1, 0), "启蒙", false))
        assertFalse(Core.visibleEpisode(unbound, c, Age(1, 0), "启蒙", false))
        assertFalse(Core.visibleEpisode(episode(pace = "正常"), c, Age(1, 0), "启蒙", true))
    }

    @Test
    fun streamableMatchesWebRule() {
        assertTrue(Core.isStreamable("/api/media/videos/a.mp4"))
        assertTrue(Core.isStreamable("http://192.168.1.2:3000/api/media/videos/a.mp4"))
        assertTrue(Core.isStreamable("https://cdn.example.com/a.mp4"))
        assertFalse(Core.isStreamable("/data/baby/col-habit-brush/e1.mp4"))
        assertFalse(Core.isStreamable(""))
    }

    @Test
    fun cctvClientFallbackMatchesWebRule() {
        val guid = "58cbec3421a34d38bc1c74da96a69cca"
        assertEquals(
            "https://newcntv.qcloudcdn.com/asp/hls/850/0303000a/3/default/$guid/850.m3u8",
            cctvClientFallback(
                "https://dhls2.cntv.cdn20.com/asp/enc2/hls/main/0303000a/3/default/$guid/main.m3u8?maxbr=2048&contentid=161251027175538"
            ),
        )
        // 已是稳定 /asp/hls/ 线路时保持不变
        val stable = "https://hls.cntv.lxdns.com/asp/hls/main/0303000a/3/default/$guid/main.m3u8?maxbr=2048"
        assertEquals(stable, cctvClientFallback(stable))
        // 非央视域名原样返回
        assertEquals("https://cdn.example.com/a/index.m3u8", cctvClientFallback("https://cdn.example.com/a/index.m3u8"))
        assertEquals("", cctvClientFallback(""))
    }

    @Test
    fun birthdayValidation() {
        assertTrue(isValidBirthday("2024-05-18"))
        assertFalse(isValidBirthday("2024-02-30"))
        assertFalse(isValidBirthday("2024-13-01"))
        assertFalse(isValidBirthday("24-05-18"))
    }
}
