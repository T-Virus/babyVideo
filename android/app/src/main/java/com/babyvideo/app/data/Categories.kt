package com.babyvideo.app.data

// 与服务端 lib/data.ts 的分类定义保持一致（顺序即首页展示顺序）
data class Category(val id: String, val name: String, val emoji: String, val colorHex: String)

val CATEGORIES: List<Category> = listOf(
    Category("habit", "习惯", "🧸", "#FF8A65"),
    Category("emotion", "情绪", "😊", "#8B7BFF"),
    Category("math", "数理", "🔢", "#4DA8FF"),
    Category("language", "语言", "🗣️", "#3FAE74"),
    Category("science", "科普", "🔬", "#2F80ED"),
    Category("art", "艺术", "🎨", "#E09A12"),
    Category("soothe", "安抚", "🌙", "#7B6CF0"),
)
