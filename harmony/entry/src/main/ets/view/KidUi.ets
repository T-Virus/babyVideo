import {
  CollectionItem, EpisodeItem, SettingsProfile,
  emptyCollection, emptySettings
} from '../common/Models';
import { CATEGORIES, CategoryItem } from '../common/Categories';
import { episodeRanges, EpisodeRange, visibleEpisode } from '../common/Core';
import { CoverTile } from './Adaptive';
import {
  COLOR_BG,
  COLOR_CARD,
  COLOR_DISABLED_BG,
  COLOR_FIELD,
  COLOR_HINT_BG,
  COLOR_INK,
  COLOR_LINE,
  COLOR_MINT_SOFT,
  COLOR_MUTED,
  COLOR_ON_PRIMARY,
  COLOR_PRIMARY,
  COLOR_PRIMARY_DEEP,
  COLOR_PRIMARY_SOFT,
  COLOR_SUB
} from '../common/Theme';

// ============================================================
// 宝宝端 V2 极简版通用组件（与 Web .v-* / .p-*、Android KidUi.kt 一一对应）
// 大圆角、柔和阴影、图像优先、低刺激；关键触控 ≥ 56vp
// ============================================================

export const SHEET_SCRIM: string = '#9926362E';

/** 分类大卡片底色（与 Web /app/categories、Android KidBrowse.catColor 一致） */
export function kidCatColor(id: string): string {
  if (id === 'habit') {
    return '#E3F0E2';
  }
  if (id === 'emotion') {
    return '#F8E3E7';
  }
  if (id === 'math') {
    return '#FFF0CC';
  }
  if (id === 'language') {
    return '#EEE8F8';
  }
  if (id === 'science') {
    return '#E0EFF4';
  }
  if (id === 'art') {
    return '#F8E8D8';
  }
  if (id === 'soothe') {
    return '#E6EAFA';
  }
  return COLOR_MINT_SOFT;
}

/** 合集首个分类名（无匹配返回空串） */
export function catNameOf(c: CollectionItem): string {
  for (let i: number = 0; i < c.cat.length; i++) {
    for (let j: number = 0; j < CATEGORIES.length; j++) {
      if (CATEGORIES[j].id === c.cat[i]) {
        return CATEGORIES[j].name;
      }
    }
  }
  return '';
}

/** 列表按列数切行（用于 2 列 / 3 列大卡片网格） */
export function chunkCollections(list: CollectionItem[], cols: number): CollectionItem[][] {
  const out: CollectionItem[][] = [];
  const n: number = cols > 0 ? cols : 1;
  for (let i: number = 0; i < list.length; i += n) {
    const row: CollectionItem[] = [];
    for (let j: number = i; j < i + n && j < list.length; j++) {
      row.push(list[j]);
    }
    out.push(row);
  }
  return out;
}

/** 行尾占位数量，保证最后一行卡片宽度与满行一致 */
export function rowFillers(len: number, cols: number): number[] {
  const out: number[] = [];
  const n: number = cols > len ? cols - len : 0;
  for (let i: number = 0; i < n; i++) {
    out.push(i);
  }
  return out;
}

/** 顶部返回按钮：56×56 白色圆角 20 */
@Component
export struct VBackButton {
  onTap: () => void = () => {};

  build() {
    Row() {
      Text('←').fontSize(22).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
    }
    .width(56).height(56).justifyContent(FlexAlign.Center)
    .backgroundColor(COLOR_CARD).borderRadius(20)
    .border({ width: 1, color: COLOR_LINE })
    .shadow({ radius: 8, color: '#0F434E41', offsetX: 0, offsetY: 3 })
    .onClick(() => {
      this.onTap();
    })
  }
}

/** 主按钮：橙底墨绿字，默认高 62、圆角 22 */
@Component
export struct VCtaButton {
  @Prop text: string = '';
  @Prop active: boolean = true;
  @Prop btnHeight: number = 62;
  @Prop bgColor: string = COLOR_PRIMARY;
  @Prop fgColor: string = COLOR_ON_PRIMARY;
  onTap: () => void = () => {};

  build() {
    Button(this.text)
      .type(ButtonType.Normal)
      .width('100%').height(this.btnHeight).borderRadius(22)
      .backgroundColor(this.active ? this.bgColor : COLOR_DISABLED_BG)
      .fontColor(this.active ? this.fgColor : COLOR_MUTED)
      .fontSize(20).fontWeight(FontWeight.Bold)
      .enabled(this.active)
      .shadow({
        radius: this.active ? 12 : 0,
        color: this.active ? '#55D9845F' : '#00000000',
        offsetX: 0,
        offsetY: this.active ? 6 : 0
      })
      .onClick(() => {
        if (this.active) {
          this.onTap();
        }
      })
  }
}

/** 信息胶囊：如「习惯」「共 59 集」 */
@Component
export struct VPill {
  @Prop text: string = '';
  @Prop bg: string = COLOR_HINT_BG;
  @Prop fg: string = COLOR_SUB;

  build() {
    Row() {
      Text(this.text)
        .fontSize(12).fontWeight(FontWeight.Bold).fontColor(this.fg)
        .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
    }
    .padding({ left: 12, right: 12, top: 7, bottom: 7 })
    .backgroundColor(this.bg).borderRadius(999)
  }
}

/** 浅色小按钮：48 高、圆角 16、浅珊瑚底深橙字 */
@Component
export struct VSmallButton {
  @Prop text: string = '';
  @Prop active: boolean = true;
  onTap: () => void = () => {};

  build() {
    Row() {
      Text(this.text)
        .fontSize(15).fontWeight(FontWeight.Bold)
        .fontColor(this.active ? COLOR_PRIMARY_DEEP : COLOR_MUTED)
        .maxLines(1)
    }
    .height(48).padding({ left: 16, right: 16 }).justifyContent(FlexAlign.Center)
    .backgroundColor(this.active ? COLOR_PRIMARY_SOFT : COLOR_DISABLED_BG)
    .borderRadius(16)
    .onClick(() => {
      if (this.active) {
        this.onTap();
      }
    })
  }
}

/** 次要按钮：整行、60 高、圆角 20、白底描边 */
@Component
export struct VOutlineButton {
  @Prop text: string = '';
  @Prop leading: string = '';
  onTap: () => void = () => {};

  build() {
    Row() {
      if (this.leading.length > 0) {
        Row() {
          Text(this.leading).fontSize(16).fontWeight(FontWeight.Bold).fontColor(COLOR_SUB)
        }
        .width(28).height(28).justifyContent(FlexAlign.Center)
        .backgroundColor(COLOR_MINT_SOFT).borderRadius(14)
        .margin({ right: 8 })
      }
      Text(this.text).fontSize(15).fontWeight(600).fontColor(COLOR_SUB)
    }
    .width('100%').height(60).justifyContent(FlexAlign.Center)
    .backgroundColor(COLOR_CARD).borderRadius(20)
    .border({ width: 1.5, color: COLOR_LINE })
    .onClick(() => {
      this.onTap();
    })
  }
}

/** 开关：72×56 触控区、64×36 轨道 + 30 圆点 */
@Component
export struct VSwitch {
  @Prop checked: boolean = false;
  @Prop active: boolean = true;
  onToggle: () => void = () => {};

  build() {
    Row() {
      Row() {
        Row() {
        }
        .width(30).height(30).borderRadius(15).backgroundColor(Color.White)
      }
      .width(64).height(36).borderRadius(18).padding(3)
      .backgroundColor(this.checked ? COLOR_PRIMARY : COLOR_DISABLED_BG)
      .justifyContent(this.checked ? FlexAlign.End : FlexAlign.Start)
      .alignItems(VerticalAlign.Center)
    }
    .width(72).height(56).justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center)
    .opacity(this.active ? 1 : 0.5)
    .onClick(() => {
      if (this.active) {
        this.onToggle();
      }
    })
  }
}

/** 选项胶囊：56 高、圆角 18、选中橙底墨绿字 */
@Component
export struct VChip {
  @Prop text: string = '';
  @Prop selected: boolean = false;
  @Prop active: boolean = true;
  onTap: () => void = () => {};

  build() {
    Row() {
      Text(this.text)
        .fontSize(15).fontWeight(FontWeight.Bold)
        .fontColor(this.selected ? COLOR_ON_PRIMARY : COLOR_SUB)
        .maxLines(1)
    }
    .height(56).padding({ left: 12, right: 12 }).justifyContent(FlexAlign.Center)
    .backgroundColor(this.selected ? COLOR_PRIMARY : COLOR_CARD)
    .borderRadius(18)
    .border({ width: this.selected ? 0 : 1, color: COLOR_LINE })
    .onClick(() => {
      if (this.active && !this.selected) {
        this.onTap();
      }
    })
  }
}

/** 空态：居中图标 + 标题 + 说明 + 可选主按钮 */
@Component
export struct VEmptyState {
  @Prop icon: string = '📭';
  @Prop title: string = '';
  @Prop desc: string = '';
  @Prop action: string = '';
  onAction: () => void = () => {};

  build() {
    Column() {
      Row() {
        Text(this.icon).fontSize(42)
      }
      .width(92).height(92).justifyContent(FlexAlign.Center)
      .backgroundColor(COLOR_MINT_SOFT).borderRadius(28)

      Text(this.title)
        .fontSize(19).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
        .textAlign(TextAlign.Center).margin({ top: 16 })
      Text(this.desc)
        .fontSize(14).fontWeight(600).fontColor(COLOR_SUB)
        .textAlign(TextAlign.Center).lineHeight(22).margin({ top: 8 })
      if (this.action.length > 0) {
        Button(this.action)
          .type(ButtonType.Normal)
          .width(220).height(56).borderRadius(22).margin({ top: 20 })
          .backgroundColor(COLOR_PRIMARY).fontColor(COLOR_ON_PRIMARY)
          .fontSize(18).fontWeight(FontWeight.Bold)
          .onClick(() => {
            this.onAction();
          })
      }
    }
    .width('100%').padding({ left: 20, right: 20, top: 32, bottom: 32 })
    .alignItems(HorizontalAlign.Center)
  }
}

/**
 * 大封面合集卡片：2 列网格用，圆角 24、封面优先、标题 + 故事数。
 * 锁定（每日额度用完）时封面底部叠加「🌙 今天看完啦」胶囊。
 */
@Component
export struct VCollectionCard {
  @Prop serverBase: string = '';
  @Prop collection: CollectionItem = emptyCollection();
  @Prop count: number = 0;
  @Prop locked: boolean = false;
  @Prop coverHeight: number = 172;
  onTap: () => void = () => {};

  build() {
    Column() {
      Stack({ alignContent: Alignment.Bottom }) {
        CoverTile({
          serverBase: this.serverBase,
          cover: this.collection.cover,
          emoji: this.collection.emoji,
          from: this.collection.from,
          to: this.collection.to,
          orientation: this.collection.orientation,
          emojiSize: 58,
          radius: 24,
          fixedHeight: this.coverHeight
        })
        if (this.locked) {
          Text('🌙 今天看完啦')
            .fontSize(12).fontWeight(FontWeight.Bold).fontColor(Color.White)
            .backgroundColor(SHEET_SCRIM).borderRadius(999)
            .padding({ left: 12, right: 12, top: 6, bottom: 6 })
            .margin({ bottom: 10 })
        }
      }
      .width('100%').height(this.coverHeight)

      Text(this.collection.title)
        .fontSize(15).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
        .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        .width('100%').margin({ top: 8 })
      Text(this.count > 0 ? this.count.toString() + ' 个故事' : '准备中')
        .fontSize(12).fontWeight(600).fontColor(COLOR_SUB)
        .maxLines(1).width('100%').margin({ top: 2 })
    }
    .width('100%').alignItems(HorizontalAlign.Start)
    .onClick(() => {
      this.onTap();
    })
  }
}

/**
 * 宝宝端选集抽屉（合集页 / 播放页共用）：
 * 拖动条 + 标题 + 每 10 集分段 Tab（高 56）+ 图像小卡网格（2 列）+ 关闭（高 56）。
 * 可播性沿用 visibleEpisode（分区 / 月龄 / 慢节奏 / 外链管控），不改任何业务规则。
 */
@Component
export struct VEpisodeSheet {
  @Prop serverBase: string = '';
  @Prop collection: CollectionItem = emptyCollection();
  @Prop allEpisodes: EpisodeItem[] = [];
  @Prop settings: SettingsProfile = emptySettings();
  @Prop currentEpisodeId: string = '';
  @Prop initialRange: number = 0;
  @State active: number = 0;
  onRangeChange: (idx: number) => void = () => {};
  onClose: () => void = () => {};
  onPick: (ep: EpisodeItem) => void = () => {};

  aboutToAppear(): void {
    this.active = Math.max(0, this.initialRange);
  }

  private episodes(): EpisodeItem[] {
    const out: EpisodeItem[] = [];
    for (let i: number = 0; i < this.allEpisodes.length; i++) {
      if (this.allEpisodes[i].collectionId === this.collection.id) {
        out.push(this.allEpisodes[i]);
      }
    }
    out.sort((a: EpisodeItem, b: EpisodeItem) => a.no - b.no);
    return out;
  }

  private ranges(): EpisodeRange<EpisodeItem>[] {
    return episodeRanges<EpisodeItem>(this.episodes(), (e: EpisodeItem) => e.no);
  }

  private labels(): string[] {
    const rs: EpisodeRange<EpisodeItem>[] = this.ranges();
    const out: string[] = ['全部'];
    for (let i: number = 0; i < rs.length; i++) {
      out.push(rs[i].label);
    }
    return out;
  }

  private safeActive(): number {
    const max: number = this.ranges().length;
    if (this.active < 0) {
      return 0;
    }
    return this.active > max ? max : this.active;
  }

  private items(): EpisodeItem[] {
    const idx: number = this.safeActive();
    if (idx === 0) {
      return this.episodes();
    }
    const rs: EpisodeRange<EpisodeItem>[] = this.ranges();
    if (rs.length === 0) {
      return this.episodes();
    }
    return rs[idx - 1].items;
  }

  private rows(): EpisodeItem[][] {
    const list: EpisodeItem[] = this.items();
    const out: EpisodeItem[][] = [];
    for (let i: number = 0; i < list.length; i += 2) {
      const row: EpisodeItem[] = [list[i]];
      if (i + 1 < list.length) {
        row.push(list[i + 1]);
      }
      out.push(row);
    }
    return out;
  }

  private rows2Key(row: EpisodeItem[], idx: number): string {
    return idx.toString() + '-' + row[0].id;
  }

  private canPlay(ep: EpisodeItem): boolean {
    return visibleEpisode(ep, this.collection, this.settings.age, this.settings.zone,
      this.settings.paceOnly, this.settings.blockExternalLinks === true);
  }

  @Builder
  EpisodeCard(ep: EpisodeItem) {
    Row() {
      Stack() {
        CoverTile({
          serverBase: this.serverBase,
          cover: ep.cover ?? '',
          fallbackCover: this.collection.cover,
          emoji: ep.emoji ?? this.collection.emoji,
          from: ep.from ?? this.collection.from,
          to: ep.to ?? this.collection.to,
          orientation: ep.orientation ?? this.collection.orientation,
          emojiSize: 22,
          radius: 12,
          fixedHeight: 48
        })
      }
      .width(60).height(48)

      Column() {
        Text(ep.title)
          .fontSize(12.5).fontWeight(FontWeight.Bold).fontColor('#472812')
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        Text('第 ' + ep.no.toString() + ' 集')
          .fontSize(10.5).fontWeight(600).fontColor('#A08A72').margin({ top: 2 })
      }
      .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 8 })
    }
    .width('100%').height(70).padding({ left: 8, right: 8 })
    .backgroundColor(ep.id === this.currentEpisodeId ? '#FFF0E2' : '#FFFDF8')
    .borderRadius(18)
    .border({
      width: ep.id === this.currentEpisodeId ? 2 : 0,
      color: 0xFFFF9166
    })
    .opacity(this.canPlay(ep) ? 1 : 0.55)
    .onClick(() => {
      if (this.canPlay(ep)) {
        this.onPick(ep);
      }
    })
  }

  build() {
    Stack({ alignContent: Alignment.Bottom }) {
      Column() {
        Row() {
        }
        .width(40).height(5).borderRadius(3).backgroundColor('#E7D6BE')
        .margin({ top: 10 })

        Row() {
          Text('挑一个小故事')
            .fontSize(20).fontWeight(FontWeight.Bold).fontColor('#472812')
            .layoutWeight(1)
          Text('共 ' + this.episodes().length.toString() + ' 集')
            .fontSize(11.5).fontWeight(FontWeight.Bold).fontColor('#7A5A3E')
            .padding({ left: 10, right: 10, top: 5, bottom: 5 })
            .backgroundColor('#FFF4E1').borderRadius(999)
        }
        .width('100%').alignItems(VerticalAlign.Center).margin({ top: 14 })

        Scroll() {
          Row({ space: 8 }) {
            ForEach(this.labels(), (label: string, idx: number) => {
              Row() {
                Text(label)
                  .fontSize(15).fontWeight(FontWeight.Bold)
                  .fontColor(idx === this.safeActive() ? '#FFFDF7' : '#7A5A3E')
              }
              .height(42).padding({ left: 16, right: 16 }).justifyContent(FlexAlign.Center)
              .backgroundColor(idx === this.safeActive() ? '#FF9166' : '#FFF6E8')
              .borderRadius(999)
              .border({ width: idx === this.safeActive() ? 0 : 1, color: '#E7D6BE' })
              .onClick(() => {
                this.active = idx;
                this.onRangeChange(idx);
              })
            }, (label: string, idx: number) => idx.toString() + '-' + label)
          }
        }
        .scrollable(ScrollDirection.Horizontal).scrollBar(BarState.Off)
        .width('100%').margin({ top: 12 })

        if (this.items().length === 0) {
          Text('这个合集还没有分集')
            .fontSize(14).fontWeight(600).fontColor('#7A5A3E')
            .width('100%').padding({ top: 24, bottom: 24 })
        } else {
          Scroll() {
            Column({ space: 10 }) {
              ForEach(this.rows(), (row: EpisodeItem[], idx: number) => {
                Row({ space: 10 }) {
                  ForEach(row, (ep: EpisodeItem) => {
                    Column() {
                      this.EpisodeCard(ep)
                    }
                    .layoutWeight(1)
                  }, (ep: EpisodeItem) => ep.id)
                  if (row.length < 2) {
                    Column() {
                    }
                    .layoutWeight(1)
                  }
                }
                .width('100%').alignItems(VerticalAlign.Top)
              }, (row: EpisodeItem[], idx: number) => this.rows2Key(row, idx))
            }
            .width('100%').padding({ bottom: 6 })
          }
          .layoutWeight(1).width('100%').scrollBar(BarState.Off).margin({ top: 12 })
        }

        Button('关　闭')
          .type(ButtonType.Normal)
          .width('100%').height(52).borderRadius(18).margin({ top: 10, bottom: 12 })
          .backgroundColor('#FFF3E2').fontColor('#472812')
          .fontSize(16).fontWeight(FontWeight.Bold)
          .onClick(() => {
            this.onClose();
          })
      }
      .width('100%').height('82%').padding({ left: 16, right: 16 })
      .backgroundColor('#FFFCF5')
      .borderRadius({ topLeft: 28, topRight: 28 })
      .onClick(() => {
      })
    }
    .width('100%').height('100%').backgroundColor(SHEET_SCRIM)
    .onClick(() => {
      this.onClose();
    })
  }
}
