// 与服务端 lib/data.ts 的分类定义保持一致（顺序即首页展示顺序）

export interface CategoryItem {
  id: string;
  name: string;
  emoji: string;
  color: string;
}

export const CATEGORIES: CategoryItem[] = [
  { id: 'habit', name: '习惯', emoji: '🧸', color: '#9E4F2E' },
  { id: 'emotion', name: '情绪', emoji: '😊', color: '#5A4CA8' },
  { id: 'math', name: '数理', emoji: '🔢', color: '#9E4F2E' },
  { id: 'language', name: '语言', emoji: '🗣️', color: '#2F6B52' },
  { id: 'science', name: '科普', emoji: '🔬', color: '#9E4F2E' },
  { id: 'art', name: '艺术', emoji: '🎨', color: '#8F5518' },
  { id: 'soothe', name: '安抚', emoji: '🌙', color: '#5A4CA8' }
];
