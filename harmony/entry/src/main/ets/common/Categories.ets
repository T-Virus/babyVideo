// 与服务端 lib/data.ts 的分类定义保持一致（顺序即首页展示顺序）

export interface CategoryItem {
  id: string;
  name: string;
  emoji: string;
  color: string;
}

export const CATEGORIES: CategoryItem[] = [
  { id: 'habit', name: '习惯', emoji: '🧸', color: '#FF8A65' },
  { id: 'emotion', name: '情绪', emoji: '😊', color: '#8B7BFF' },
  { id: 'math', name: '数理', emoji: '🔢', color: '#4DA8FF' },
  { id: 'language', name: '语言', emoji: '🗣️', color: '#3FAE74' },
  { id: 'science', name: '科普', emoji: '🔬', color: '#2F80ED' },
  { id: 'art', name: '艺术', emoji: '🎨', color: '#E09A12' },
  { id: 'soothe', name: '安抚', emoji: '🌙', color: '#7B6CF0' }
];
