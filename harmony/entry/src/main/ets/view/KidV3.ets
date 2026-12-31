// ============================================================
// 宝宝端分类元数据（对齐 Web lib/kid-theme.ts、Android ui/KidV3.kt）
// 名称 / 插画 / 渐变底色 / 墨色 / 文案，供首页、分类列表、合集页等共用
// ============================================================

export interface KidCat {
  id: string;
  name: string;
  art: string;
  c1: string;
  c2: string;
  ink: string;
  soft: string;
  tagline: string;
  sub: string;
}

export const KID_CAT_ORDER: string[] = [
  'favorites', 'habit', 'emotion', 'math', 'language', 'science', 'art', 'soothe'
];

export const KID_CATS: KidCat[] = [
  {
    id: 'favorites', name: '我的收藏', art: 'star',
    c1: '#FFE9A8', c2: '#FFD35F', ink: '#7A4B12', soft: '#FFF3CF',
    tagline: '喜欢的故事，都收在这里。', sub: '点一下星星，就能把喜欢的故事放进来。'
  },
  {
    id: 'habit', name: '好习惯', art: 'bunny',
    c1: '#DFF3D2', c2: '#C1E7AB', ink: '#2F6B2F', soft: '#EAF6E1',
    tagline: '慢慢来，好习惯会像小树一样长大。', sub: '自己刷牙、穿衣、吃饭，每一件小事都算数。'
  },
  {
    id: 'emotion', name: '心情故事', art: 'girl',
    c1: '#FFE2EA', c2: '#FFC7D7', ink: '#9A3F5D', soft: '#FFEDF2',
    tagline: '每一种心情，都值得被听见。', sub: '开心、难过、生气、想念，都可以说出来。'
  },
  {
    id: 'math', name: '数字游戏', art: 'blocks',
    c1: '#D9EFFF', c2: '#BEE1FF', ink: '#1F5E9E', soft: '#E8F4FF',
    tagline: '数一数、比一比，数字真有趣。', sub: '把数字变成积木，一边玩一边认识它。'
  },
  {
    id: 'language', name: '听听故事', art: 'book',
    c1: '#E9DFFF', c2: '#D4C4FF', ink: '#57409B', soft: '#F0EAFF',
    tagline: '听一个好故事，让想象飞起来。', sub: '城堡、森林、音乐会，故事里什么都有。'
  },
  {
    id: 'science', name: '奇妙发现', art: 'dino',
    c1: '#D5F2EA', c2: '#B7E8DE', ink: '#1E6B66', soft: '#E6F7F3',
    tagline: '世界那么大，一起去发现。', sub: '小恐龙、雨滴、种子，都有小秘密。'
  },
  {
    id: 'art', name: '唱唱画画', art: 'palette',
    c1: '#FFE9CF', c2: '#FFD2A4', ink: '#9A5018', soft: '#FFF1E0',
    tagline: '唱一唱、画一画，把想象变成颜色。', sub: '拍拍手、涂涂色，每个宝贝都是小艺术家。'
  },
  {
    id: 'soothe', name: '睡前放松', art: 'moon',
    c1: '#DEE7FF', c2: '#C4D3FF', ink: '#3C4C9E', soft: '#EBF0FF',
    tagline: '轻轻的，慢慢安静下来。', sub: '月亮、云朵和摇篮曲，陪宝贝进入梦乡。'
  }
];

export function kidArt(key: string): Resource {
  if (key === 'bunny') {
    return $r('app.media.kid_bunny');
  }
  if (key === 'girl') {
    return $r('app.media.kid_girl');
  }
  if (key === 'blocks') {
    return $r('app.media.kid_blocks');
  }
  if (key === 'book') {
    return $r('app.media.kid_book');
  }
  if (key === 'dino') {
    return $r('app.media.kid_dino');
  }
  if (key === 'palette') {
    return $r('app.media.kid_palette');
  }
  if (key === 'moon') {
    return $r('app.media.kid_moon');
  }
  return $r('app.media.kid_star');
}

export function kidCat(id: string): KidCat {
  for (let i: number = 0; i < KID_CATS.length; i++) {
    if (KID_CATS[i].id === id) {
      return KID_CATS[i];
    }
  }
  return KID_CATS[1];
}

/** 合集归属的宝宝端分类（取第一个命中的内容分类） */
export function kidCatOfCollection(cats: string[]): KidCat {
  for (let i: number = 0; i < cats.length; i++) {
    if (cats[i] === 'favorites') {
      continue;
    }
    for (let j: number = 0; j < KID_CATS.length; j++) {
      if (KID_CATS[j].id === cats[i]) {
        return KID_CATS[j];
      }
    }
  }
  return KID_CATS[1];
}

/** 总时长文案：约 x 小时 y 分 / n 分钟 */
export function fmtLong(sec: number): string {
  const s: number = sec > 0 ? sec : 0;
  if (s >= 3600) {
    const h: number = Math.floor(s / 3600);
    const m: number = Math.round((s % 3600) / 60);
    return m > 0 ? '约 ' + h.toString() + ' 小时 ' + m.toString() + ' 分' : '约 ' + h.toString() + ' 小时';
  }
  const mins: number = Math.round(s / 60);
  return Math.max(1, mins).toString() + ' 分钟';
}

export function paceLabel(pace: string): string {
  if (pace === '极慢') {
    return '极慢节奏';
  }
  if (pace === '正常') {
    return '正常节奏';
  }
  return '慢节奏';
}
