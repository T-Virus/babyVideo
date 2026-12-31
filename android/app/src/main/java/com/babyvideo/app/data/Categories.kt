package com.babyvideo.app.data

// 与服务端 lib/data.ts 的分类定义保持一致（顺序即首页展示顺序）
data class Category(val id: String, val name: String, val emoji: String, val colorHex: String)

val CATEGORIES: List<Category> = listOf(
    Category("habit", "习惯", "🧸", "#9E4F2E"),
    Category("emotion", "情绪", "😊", "#5A4CA8"),
    Category("math", "数理", "🔢", "#9E4F2E"),
    Category("language", "语言", "🗣️", "#2F6B52"),
    Category("science", "科普", "🔬", "#A85710"),
    Category("art", "艺术", "🎨", "#8F5518"),
    Category("soothe", "安抚", "🌙", "#5A4CA8"),
)
