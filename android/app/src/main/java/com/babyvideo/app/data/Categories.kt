package com.babyvideo.app.data

// 与服务端 lib/data.ts 的分类定义保持一致（顺序即首页展示顺序）
data class Category(val id: String, val name: String, val emoji: String, val colorHex: String)

val CATEGORIES: List<Category> = listOf(
    Category("habit", "习惯", "🧸", "#B44824"),
    Category("emotion", "情绪", "😊", "#6654C7"),
    Category("math", "数理", "🔢", "#A85710"),
    Category("language", "语言", "🗣️", "#247A55"),
    Category("science", "科普", "🔬", "#A85710"),
    Category("art", "艺术", "🎨", "#946300"),
    Category("soothe", "安抚", "🌙", "#5B4BC4"),
)
