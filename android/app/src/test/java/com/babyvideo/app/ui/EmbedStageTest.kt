package com.babyvideo.app.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** 校验原生端内嵌播放地址构造与 Web 端 withEmbedAutoplay 语义一致 */
class EmbedStageTest {

    @Test
    fun tudouPreservesBase64PaddingAndTogglesAutoplay() {
        val base = "https://player.youku.com/embed/XNDk4MzQ1NTE4MA==?autoplay=0"
        assertEquals(
            "https://player.youku.com/embed/XNDk4MzQ1NTE4MA==?autoplay=1",
            embedPlayUrl(base, true)
        )
        assertEquals(
            "https://player.youku.com/embed/XNDk4MzQ1NTE4MA==?autoplay=0",
            embedPlayUrl(base, false)
        )
    }

    @Test
    fun youtubeAddsCleanParamsAndNeverDuplicates() {
        val url = embedPlayUrl("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1", true)
        assertTrue(url.contains("autoplay=1"))
        assertTrue(url.contains("rel=0"))
        assertTrue(url.contains("controls=0"))
        assertEquals(1, url.split("autoplay=").size - 1)
    }

    @Test
    fun bilibiliDisablesDanmaku() {
        val url = embedPlayUrl("https://player.bilibili.com/player.html?bvid=BV1GJ411x7h7", true)
        assertTrue(url.contains("danmaku=0"))
        assertTrue(url.contains("autoplay=1"))
        assertFalse(url.contains("danmaku=1"))
    }
}
