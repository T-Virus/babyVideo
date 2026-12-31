import { CollectionItem, EpisodeItem, emptyCollection } from '../common/Models';
import { lastPlayedEpisode, LastPlayed } from '../common/WatchProgress';
import { CoverTile } from './Adaptive';
import {
  K3_CORAL,
  K3_CORAL_DEEP,
  K3_CORAL_LIGHT,
  K3_CREAM,
  K3_CREAM_LINE,
  K3_EDGE_SOFT,
  K3_EDGE_WARM,
  K3_INK,
  K3_INK_MUTED,
  K3_INK_SOFT,
  K3_INK_STRONG,
  K3_ON_CTA,
  K3_PAPER_CARD,
  K3_PAPER_TOP,
  K3_SKY_LOW,
  K3_SKY_MID,
  K3_SKY_TOP,
  K3_SUN
} from '../common/Theme';

// ============================================================
// 宝宝端 V3「黏土玩具」主题组件库（对齐 Web .kd-* 与 Android KidV3.kt）
// 天空渐变 + 深棕墨色 + 珊瑚橙厚边 CTA + 大圆角插画磁贴
// 仅宝宝端页面使用；家长中心 SettingsView 仍使用 KidUi.ets 的 V2 组件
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

export interface KidEndMeta {
  art: string;
  title: string;
  desc: string;
  btn: string;
  mini: string;
}

export function kidEndMeta(type: string): KidEndMeta {
  if (type === 'daily') {
    return {
      art: 'star', title: '今天看完啦',
      desc: '今天的动画时间用完啦，明天再来一起玩吧。',
      btn: '好呀，回到首页', mini: '今天已经好好休息啦，明天见'
    };
  }
  if (type === 'done') {
    return {
      art: 'palette', title: '这个故事看完啦',
      desc: '真棒！今天又认识了好多新朋友，明天再来听新故事吧。',
      btn: '回到首页', mini: ''
    };
  }
  return {
    art: 'moon', title: '眼睛休息时间到啦',
    desc: '看了好多有趣的故事啦！现在起来走一走、喝点水，等会儿再来玩吧。',
    btn: '好呀，回到首页', mini: '单次最多看一会儿，保护小眼睛'
  };
}

// ============================================================
// 天空背景 / 品牌 / 家长入口 / 圆按钮 / CTA / 胶囊
// ============================================================

/** 天空渐变 + 云朵装饰，放在页面根 Stack 的第一个子节点（铺满） */
@Component
export struct KidSkyBg {
  build() {
    Stack() {
      // 云朵点缀
      Row() {
      }
      .width(76).height(24).borderRadius(12).backgroundColor('#CCFFFFFF')
      .position({ x: '10%', y: 66 })

      Row() {
      }
      .width(54).height(18).borderRadius(9).backgroundColor('#B3FFFFFF')
      .position({ x: '74%', y: 34 })
    }
    .width('100%').height('100%')
    .linearGradient({ angle: 180, colors: [[K3_SKY_TOP, 0.0], [K3_SKY_MID, 0.34], [K3_SKY_LOW, 1.0]] })
  }
}

@Component
export struct KidBrand {
  onTap: () => void = () => {};

  build() {
    Row() {
      Stack() {
        Text('🙂').fontSize(20)
      }
      .width(40).height(40).borderRadius(14)
      .backgroundColor(K3_SUN)

      Text('BabyVideo')
        .fontSize(21).fontWeight(FontWeight.Bold).fontColor(K3_INK)
        .margin({ left: 8 })
    }
    .alignItems(VerticalAlign.Center)
    .onClick(() => {
      this.onTap();
    })
  }
}

@Component
export struct KidParentBtn {
  onTap: () => void = () => {};

  build() {
    Row() {
      Text('🔒').fontSize(12)
      Text('家长').fontSize(14).fontWeight(FontWeight.Bold).fontColor(K3_INK)
        .margin({ left: 4 })
    }
    .width(88).height(44).borderRadius(22)
    .justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center)
    .linearGradient({ angle: 180, colors: [['#FFFEF9', 0.0], ['#FFF3E0', 1.0]] })
    .shadow({ radius: 6, color: K3_EDGE_SOFT, offsetX: 0, offsetY: 3 })
    .onClick(() => {
      this.onTap();
    })
  }
}

@Component
export struct KidRoundBtn {
  @Prop glyph: string = '←';
  @Prop starOn: boolean = false;
  onTap: () => void = () => {};

  build() {
    Row() {
      Text(this.glyph)
        .fontSize(18).fontWeight(FontWeight.Bold)
        .fontColor(this.starOn ? '#8A5A14' : K3_INK)
    }
    .width(44).height(44).borderRadius(22)
    .justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center)
    .backgroundColor(this.starOn ? '#FFE48A' : '#FFFEF9')
    .shadow({ radius: 6, color: K3_EDGE_SOFT, offsetX: 0, offsetY: 3 })
    .onClick(() => {
      this.onTap();
    })
  }
}

/** 主 CTA：珊瑚橙渐变 + 底部厚边 + 白圈播放图标 */
@Component
export struct KidCta {
  @Prop text: string = '';
  @Prop active: boolean = true;
  @Prop btnHeight: number = 56;
  @Prop showPlay: boolean = true;
  onTap: () => void = () => {};

  build() {
    Stack({ alignContent: Alignment.Top }) {
      Row() {
      }
      .width('100%').height(this.btnHeight).borderRadius(20)
      .backgroundColor(this.active ? K3_CORAL_DEEP : '#228A6034')
      .translate({ y: 5 })

      Row() {
        if (this.showPlay) {
          Row() {
            Text('▶').fontSize(11).fontWeight(FontWeight.Bold).fontColor('#7A3B1E')
          }
          .width(26).height(26).borderRadius(13).backgroundColor('#D9FFFAF0')
          .justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center)
          .margin({ right: 9 })
        }
        Text(this.text)
          .fontSize(18).fontWeight(FontWeight.Bold)
          .fontColor(this.active ? K3_ON_CTA : '#9A7E69')
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
      }
      .width('100%').height(this.btnHeight).borderRadius(20)
      .justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center)
      .backgroundColor(this.active ? K3_CORAL : '#EFE3D3')
      .onClick(() => {
        if (this.active) {
          this.onTap();
        }
      })
    }
    .width('100%').height(this.btnHeight + 5)
  }
}

@Component
export struct KidPill {
  @Prop text: string = '';
  @Prop bg: string = '#F2F6EC';
  @Prop fg: string = '#556B52';

  build() {
    Text(this.text)
      .fontSize(11).fontWeight(FontWeight.Bold).fontColor(this.fg)
      .maxLines(1).padding({ left: 11, right: 11, top: 6, bottom: 6 })
      .backgroundColor(this.bg).borderRadius(999)
  }
}

@Component
export struct KidDots {
  @Prop page: number = 1;
  @Prop total: number = 3;
  onSelect: (p: number) => void = () => {};

  private pages(): number[] {
    const out: number[] = [];
    for (let i: number = 1; i <= this.total; i++) {
      out.push(i);
    }
    return out;
  }

  build() {
    Row({ space: 8 }) {
      ForEach(this.pages(), (p: number) => {
        Row() {
        }
        .width(this.page === p ? 20 : 8).height(8).borderRadius(4)
        .backgroundColor(this.page === p ? K3_SUN : '#ECD8C3')
        .onClick(() => {
          this.onSelect(p);
        })
      }, (p: number) => p.toString())
    }
    .width('100%').justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center)
    .padding({ top: 8, bottom: 10 })
  }
}

// ============================================================
// 插画磁贴 / 添加磁贴
// ============================================================

@Component
export struct KidTile {
  @Prop cat: KidCat = kidCat('habit');
  @Prop label: string = '';
  @Prop badge: string = '';
  @Prop progress: number = 0;
  onTap: () => void = () => {};

  private barPct(): string {
    const p: number = this.progress < 2 ? 2 : (this.progress > 98 ? 98 : this.progress);
    return p.toString() + '%';
  }

  build() {
    Stack({ alignContent: Alignment.Top }) {
      Row() {
      }
      .width('100%').height(140).borderRadius(26).backgroundColor('#2E825A2D')
      .translate({ y: 5 })

      Stack() {
        Image(kidArt(this.cat.art))
          .width('100%').height(135).objectFit(ImageFit.Cover).borderRadius(26)
        if (this.badge.length > 0) {
          Text(this.badge)
            .fontSize(10).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
            .height(24).padding({ left: 9, right: 9 })
            .backgroundColor('#F0FFFCF4').borderRadius(999)
            .position({ x: 10, y: 10 })
        }
        Column() {
          Text(this.label)
            .fontSize(15).fontWeight(FontWeight.Bold).fontColor(this.cat.ink)
            .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
            .textAlign(TextAlign.Center)
            .width('74%').height(36).padding({ left: 12, right: 12 })
            .backgroundColor('#FFFEF8').borderRadius(18)
          if (this.progress > 0) {
            Stack({ alignContent: Alignment.Start }) {
              Row() {
              }
              .width('100%').height(4).borderRadius(2).backgroundColor('#8CFFFFFF')
              Row() {
              }
              .width(this.barPct()).height(4).borderRadius(2).backgroundColor(this.cat.ink)
            }
            .width('70%').height(4).margin({ top: 4 })
          }
        }
        .width('100%').height(135).padding({ bottom: 7 })
        .justifyContent(FlexAlign.End).alignItems(HorizontalAlign.Center)
      }
      .width('100%').height(135).borderRadius(26)
      .offset({ y: 0 })
      .onClick(() => {
        this.onTap();
      })
      .position({ x: 0, y: 0 })
    }
    .width('100%').height(145)
  }
}

@Component
export struct KidAddTile {
  @Prop label: string = '';
  @Prop sub: string = '';
  onTap: () => void = () => {};

  build() {
    Stack({ alignContent: Alignment.Top }) {
      Row() {
      }
      .width('100%').height(140).borderRadius(26).backgroundColor('#22B8A084')
      .translate({ y: 4 })

      Column() {
        Row() {
          Text('＋').fontSize(26).fontWeight(FontWeight.Bold).fontColor('#C28F54')
        }
        .width(46).height(46).borderRadius(23).backgroundColor('#FFFDF7')
        .justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center)

        Text(this.label)
          .fontSize(15).fontWeight(FontWeight.Bold).fontColor(K3_INK_SOFT)
          .margin({ top: 7 })
        Text(this.sub)
          .fontSize(11).fontWeight(600).fontColor(K3_INK_MUTED)
          .margin({ top: 2 })
      }
      .width('100%').height(136)
      .justifyContent(FlexAlign.Center).alignItems(HorizontalAlign.Center)
      .linearGradient({ angle: 180, colors: [['#FFF8EA', 0.0], ['#FFEFD8', 1.0]] })
      .borderRadius(26)
      .onClick(() => {
        this.onTap();
      })
    }
    .width('100%').height(145)
  }
}

// ============================================================
// 状态卡 / 子页头部 / 分类头图 / 底部脚注
// ============================================================

@Component
export struct KidState {
  @Prop art: string = 'book';
  @Prop title: string = '';
  @Prop desc: string = '';
  @Prop actionLabel: string = '';
  @Prop ghostLabel: string = '';
  onAction: () => void = () => {};
  onGhost: () => void = () => {};

  build() {
    Column() {
      Stack() {
        Image(kidArt(this.art)).width('100%').height('100%').objectFit(ImageFit.Cover)
      }
      .width(96).height(96).borderRadius(30).backgroundColor('#FFF3D6')
      .clip(true)

      Text(this.title)
        .fontSize(20).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
        .textAlign(TextAlign.Center).margin({ top: 14 })
      Text(this.desc)
        .fontSize(12.5).fontWeight(600).fontColor(K3_INK_SOFT)
        .textAlign(TextAlign.Center).lineHeight(20).margin({ top: 7 })

      if (this.actionLabel.length > 0) {
        Text(this.actionLabel)
          .fontSize(14).fontWeight(FontWeight.Bold).fontColor(K3_ON_CTA)
          .height(46).padding({ left: 18, right: 18 })
          .backgroundColor(K3_CORAL).borderRadius(16)
          .margin({ top: 16 })
          .onClick(() => {
            this.onAction();
          })
      }
      if (this.ghostLabel.length > 0) {
        Text(this.ghostLabel)
          .fontSize(14).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
          .height(46).padding({ left: 18, right: 18 })
          .backgroundColor('#FFFDF7').borderRadius(16)
          .margin({ top: 10 })
          .onClick(() => {
            this.onGhost();
          })
      }
    }
    .width('100%').padding({ left: 14, right: 14, top: 26, bottom: 26 })
    .alignItems(HorizontalAlign.Center)
  }
}

/** 子页头部：圆返回 + 眉标/标题 + 可选星标 + 家长入口 */
@Component
export struct KidSubHeader {
  @Prop eyebrow: string = '';
  @Prop title: string = '';
  @Prop showParent: boolean = true;
  @Prop showStar: boolean = false;
  @Prop starOn: boolean = false;
  onBack: () => void = () => {};
  onOpenParent: () => void = () => {};
  onToggleStar: () => void = () => {};

  build() {
    Row() {
      KidRoundBtn({
        glyph: '←',
        onTap: () => {
          this.onBack();
        }
      })

      Column() {
        Text(this.eyebrow)
          .fontSize(11).fontWeight(FontWeight.Bold).fontColor('#8B6B50')
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        Text(this.title)
          .fontSize(21).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
          .margin({ top: 1 })
      }
      .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 10, right: 8 })

      if (this.showStar) {
        KidRoundBtn({
          glyph: this.starOn ? '★' : '☆',
          starOn: this.starOn,
          onTap: () => {
            this.onToggleStar();
          }
        })
      }
      if (this.showParent) {
        Column() {
        }
        .width(8)
        KidParentBtn({
          onTap: () => {
            this.onOpenParent();
          }
        })
      }
    }
    .width('100%').alignItems(VerticalAlign.Center)
    .padding({ top: 12, bottom: 8 })
  }
}

@Component
export struct KidCatHero {
  @Prop cat: KidCat = kidCat('habit');
  @Prop tagline: string = '';
  @Prop sub: string = '';
  @Prop chip: string = '';

  build() {
    Row() {
      Stack() {
        Image(kidArt(this.cat.art)).width('100%').height('100%').objectFit(ImageFit.Cover)
      }
      .width(56).height(56).borderRadius(18).backgroundColor(Color.White).clip(true)

      Column() {
        Text(this.tagline)
          .fontSize(14.5).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
          .maxLines(2).textOverflow({ overflow: TextOverflow.Ellipsis }).lineHeight(19)
        Text(this.sub)
          .fontSize(11).fontWeight(600).fontColor(K3_INK_SOFT)
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis }).margin({ top: 3 })
      }
      .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 12, right: 8 })

      Text(this.chip)
        .fontSize(11).fontWeight(FontWeight.Bold).fontColor(K3_INK_SOFT)
        .maxLines(1).padding({ left: 10, right: 10, top: 6, bottom: 6 })
        .backgroundColor('#D1FFFDF7').borderRadius(999)
    }
    .width('100%').padding({ left: 12, right: 12, top: 10, bottom: 10 })
    .backgroundColor(this.cat.soft).borderRadius(22)
    .alignItems(VerticalAlign.Center)
  }
}

@Component
export struct KidPanelFoot {
  @Prop cat: KidCat = kidCat('habit');
  @Prop title: string = '';
  @Prop sub: string = '';
  @Prop chip: string = '';

  build() {
    Row() {
      Stack() {
        Image(kidArt(this.cat.art)).width('100%').height('100%').objectFit(ImageFit.Cover)
      }
      .width(38).height(38).borderRadius(12).backgroundColor(Color.White).clip(true)

      Column() {
        Text(this.title)
          .fontSize(13).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        Text(this.sub)
          .fontSize(10.5).fontWeight(600).fontColor(K3_INK_SOFT)
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis }).margin({ top: 1 })
      }
      .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 10, right: 8 })

      Text(this.chip)
        .fontSize(10.5).fontWeight(FontWeight.Bold).fontColor('#4C654F')
        .maxLines(1).padding({ left: 9, right: 9, top: 5, bottom: 5 })
        .backgroundColor('#FFFDF7').borderRadius(999)
    }
    .width('100%').padding({ left: 12, right: 12, top: 10, bottom: 10 })
    .backgroundColor('#FFF5E6').borderRadius(20)
    .alignItems(VerticalAlign.Center)
  }
}

// ============================================================
// 合集卡片（分类 / 收藏的 2 列网格）
// ============================================================

@Component
export struct KidLibraryCard {
  @Prop serverBase: string = '';
  @Prop collection: CollectionItem = emptyCollection();
  @Prop episodes: EpisodeItem[] = [];
  @Prop progressRevision: number = 0;
  onTap: () => void = () => {};

  private meta(): KidCat {
    return kidCatOfCollection(this.collection.cat);
  }

  private eps(): EpisodeItem[] {
    const out: EpisodeItem[] = [];
    for (let i: number = 0; i < this.episodes.length; i++) {
      if (this.episodes[i].collectionId === this.collection.id) {
        out.push(this.episodes[i]);
      }
    }
    out.sort((a: EpisodeItem, b: EpisodeItem) => a.no - b.no);
    return out;
  }

  private last(): LastPlayed | null {
    return lastPlayedEpisode(this.collection.id, this.episodes);
  }

  private pct(): number {
    const lp: LastPlayed | null = this.last();
    if (lp === null || lp.durationSec <= 0) {
      return 0;
    }
    const raw: number = Math.round(lp.posSec * 100 / lp.durationSec);
    return raw < 0 ? 0 : (raw > 100 ? 100 : raw);
  }

  private watching(): boolean {
    const lp: LastPlayed | null = this.last();
    const p: number = this.pct();
    return lp !== null && lp.posSec >= 3 && p > 0 && p < 100;
  }

  private badge(): string {
    const lp: LastPlayed | null = this.last();
    if (this.watching() && lp !== null) {
      return '上次看到第 ' + lp.no.toString() + ' 集';
    }
    return '共 ' + this.eps().length.toString() + ' 集';
  }

  build() {
    Stack({ alignContent: Alignment.Top }) {
      Row() {
      }
      .width('100%').height(236).borderRadius(26).backgroundColor('#2E785028')
      .translate({ y: 5 })

      Column() {
        Stack() {
          Stack() {
            CoverTile({
              serverBase: this.serverBase,
              cover: this.collection.cover,
              emoji: this.collection.emoji,
              from: this.collection.from,
              to: this.collection.to,
              orientation: this.collection.orientation,
              emojiSize: 42,
              radius: 18,
              fixedHeight: 112
            })
          }
          .width('100%').height(112).borderRadius(18).clip(true)

          Text(this.badge())
            .fontSize(10).fontWeight(FontWeight.Bold).fontColor(this.meta().ink)
            .height(24).padding({ left: 8, right: 8 })
            .backgroundColor('#F0FFFCF4').borderRadius(999)
            .position({ x: 8, y: 8 })

          Text(this.collection.title)
            .fontSize(14.5).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
            .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
            .textAlign(TextAlign.Center)
            .width('86%').height(34).padding({ left: 10, right: 10 })
            .backgroundColor('#FFFDF7').borderRadius(17)
            .position({ x: '7%', y: 78 })
        }
        .width('100%').height(112)

        Text(this.collection.desc.length > 0 ? this.collection.desc : this.meta().tagline)
          .fontSize(11).fontWeight(600).fontColor(K3_INK_SOFT)
          .textAlign(TextAlign.Center).maxLines(2)
          .textOverflow({ overflow: TextOverflow.Ellipsis }).lineHeight(15)
          .width('100%').height(32).margin({ top: 7 })

        if (this.watching()) {
          Stack({ alignContent: Alignment.Start }) {
            Row() {
            }
            .width('100%').height(4).borderRadius(2).backgroundColor('#8CFFFFFF')
            Row() {
            }
            .width(this.pct().toString() + '%').height(4).borderRadius(2)
            .backgroundColor(this.meta().ink)
          }
          .width('92%').height(4).margin({ top: 5 })
        }

        Blank()

        Row() {
          Text('共 ' + this.eps().length.toString() + ' 集 · ' + paceLabel(this.collection.pace))
            .fontSize(10.5).fontWeight(FontWeight.Bold).fontColor(K3_INK_SOFT)
            .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
            .layoutWeight(1)
          Row() {
            Text('›').fontSize(14).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
          }
          .width(26).height(26).borderRadius(13).backgroundColor('#EBFFFCF4')
          .justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center)
        }
        .width('100%').alignItems(VerticalAlign.Center)
      }
      .width('100%').height(231).padding({ left: 10, right: 10, top: 10, bottom: 8 })
      .alignItems(HorizontalAlign.Start)
      .linearGradient({ angle: 160, colors: [[this.meta().c1, 0.0], [this.meta().c2, 1.0]] })
      .borderRadius(26)
      .onClick(() => {
        this.onTap();
      })
    }
    .width('100%').height(241)
  }
}
