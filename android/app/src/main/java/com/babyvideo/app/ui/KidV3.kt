package com.babyvideo.app.ui

import androidx.annotation.DrawableRes
import androidx.compose.ui.graphics.Color
import com.babyvideo.app.R

// ============================================================
// 宝宝端分类元数据（对齐 Web lib/kid-theme.ts、Harmony view/KidV3.ets）
// 名称 / 插画 / 渐变底色 / 墨色 / 文案，供首页、分类列表、合集页等共用
// ============================================================

data class KidCat(
    val id: String,
    val name: String,
    @DrawableRes val art: Int,
    val c1: Color,
    val c2: Color,
    val ink: Color,
    val soft: Color,
    val tagline: String,
    val sub: String,
)

private val KidCatFallback = KidCat(
    id = "habit",
    name = "小故事",
    art = R.drawable.kid_star,
    c1 = Color(0xFFFFE9CF),
    c2 = Color(0xFFFFD2A4),
    ink = Color(0xFF9A5018),
    soft = Color(0xFFFFF1E0),
    tagline = "陪宝宝一起看个小故事。",
    sub = "慢慢看，不用急。",
)

val KID_CATS: Map<String, KidCat> = listOf(
    KidCat("favorites", "我的收藏", R.drawable.kid_star, Color(0xFFFFE9A8), Color(0xFFFFD35F), Color(0xFF7A4B12), Color(0xFFFFF3CF), "喜欢的故事，都收在这里。", "点一下星星，就能把喜欢的故事放进来。"),
    KidCat("habit", "好习惯", R.drawable.kid_bunny, Color(0xFFDFF3D2), Color(0xFFC1E7AB), Color(0xFF2F6B2F), Color(0xFFEAF6E1), "慢慢来，好习惯会像小树一样长大。", "自己刷牙、穿衣、吃饭，每一件小事都算数。"),
    KidCat("emotion", "心情故事", R.drawable.kid_girl, Color(0xFFFFE2EA), Color(0xFFFFC7D7), Color(0xFF9A3F5D), Color(0xFFFFEDF2), "每一种心情，都值得被听见。", "开心、难过、生气、想念，都可以说出来。"),
    KidCat("math", "数字游戏", R.drawable.kid_blocks, Color(0xFFD9EFFF), Color(0xFFBEE1FF), Color(0xFF1F5E9E), Color(0xFFE8F4FF), "数一数、比一比，数字真有趣。", "把数字变成积木，一边玩一边认识它。"),
    KidCat("language", "听听故事", R.drawable.kid_book, Color(0xFFE9DFFF), Color(0xFFD4C4FF), Color(0xFF57409B), Color(0xFFF0EAFF), "听一个好故事，让想象飞起来。", "城堡、森林、音乐会，故事里什么都有。"),
    KidCat("science", "奇妙发现", R.drawable.kid_dino, Color(0xFFD5F2EA), Color(0xFFB7E8DE), Color(0xFF1E6B66), Color(0xFFE6F7F3), "世界那么大，一起去发现。", "小恐龙、雨滴、种子，都有小秘密。"),
    KidCat("art", "唱唱画画", R.drawable.kid_palette, Color(0xFFFFE9CF), Color(0xFFFFD2A4), Color(0xFF9A5018), Color(0xFFFFF1E0), "唱一唱、画一画，把想象变成颜色。", "拍拍手、涂涂色，每个宝贝都是小艺术家。"),
    KidCat("soothe", "睡前放松", R.drawable.kid_moon, Color(0xFFDEE7FF), Color(0xFFC4D3FF), Color(0xFF3C4C9E), Color(0xFFEBF0FF), "轻轻的，慢慢安静下来。", "月亮、云朵和摇篮曲，陪宝贝进入梦乡。"),
).associateBy { it.id }

val KID_CAT_ORDER: List<String> = listOf(
    "favorites", "habit", "emotion", "math", "language", "science", "art", "soothe",
)

fun kidCat(id: String): KidCat = KID_CATS[id] ?: KidCatFallback

/** 合集归属的宝宝端分类（取第一个命中的内容分类） */
fun kidCatOfCollection(cats: List<String>): KidCat {
    for (id in cats) {
        if (id != "favorites") KID_CATS[id]?.let { return it }
    }
    return KidCatFallback
}

/** 总时长文案：约 x 小时 y 分 / n 分钟 */
fun fmtLong(sec: Int): String {
    val s = sec.coerceAtLeast(0)
    if (s >= 3600) {
        val h = s / 3600
        val m = Math.round((s % 3600) / 60.0).toInt()
        return if (m > 0) "约 $h 小时 $m 分" else "约 $h 小时"
    }
    return "${(s / 60.0).let { Math.max(1, Math.round(it).toInt()) }} 分钟"
}

/** 节奏文案 */
fun paceLabel(pace: String): String = when (pace) {
    "极慢" -> "极慢节奏"
    "正常" -> "正常节奏"
    else -> "慢节奏"
}
