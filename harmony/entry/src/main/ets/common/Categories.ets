// 与服务端 lib/data.ts 的分类定义保持一致（顺序即首页展示顺序）

export interface CategoryItem {
  id: string;
  name: string;
  emoji: string;
  color: string;
}

export const CATEGORIES: CategoryItem[] = [
  { id: 'habit', name: '习惯', emoji: '🧸', color: '#ff9f43' },
  { id: 'emotion', name: '情绪', emoji: '😊', color: '#f368e0' },
  { id: 'math', name: '数理', emoji: '🔢', color: '#54a0ff' },
  { id: 'language', name: '语言', emoji: '🗣️', color: '#1dd1a1' },
  { id: 'science', name: '科普', emoji: '🔬', color: '#5f27cd' },
  { id: 'art', name: '艺术', emoji: '🎨', color: '#ff6b6b' },
  { id: 'soothe', name: '安抚', emoji: '🌙', color: '#341f97' }
];
