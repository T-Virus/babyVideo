package com.babyvideo.app.data

// 与服务端 lib/data.ts 的分类定义保持一致（顺序即首页展示顺序）
data class Category(val id: String, val name: String, val emoji: String, val colorHex: String)

val CATEGORIES: List<Category> = listOf(
    Category("habit", "习惯", "🧸", "#ff9f43"),
    Category("emotion", "情绪", "😊", "#f368e0"),
    Category("math", "数理", "🔢", "#54a0ff"),
    Category("language", "语言", "🗣️", "#1dd1a1"),
    Category("science", "科普", "🔬", "#5f27cd"),
    Category("art", "艺术", "🎨", "#ff6b6b"),
    Category("soothe", "安抚", "🌙", "#341f97"),
)
