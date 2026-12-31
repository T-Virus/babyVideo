import { CollectionItem, EpisodeItem, SettingsProfile, emptySettings } from '../common/Models';
import {
  fmtDuration, visibleCollection, visibleEpisode,
  episodeRanges, EpisodeRange
} from '../common/Core';
import { CATEGORIES, CategoryItem } from '../common/Categories';
import {
  collectionResume,
  getWatchProgress,
  isProgressCompleted,
  lastPlayedEpisode,
  LastPlayed,
  RESUME_MIN_SEC,
  ResumeTarget
} from '../common/WatchProgress';
import { CoverTile, EmptyStateCard, ScreenClass, screenClassOf } from './Adaptive';
import {
  COLOR_BG,
  COLOR_CARD,
  COLOR_FIELD,
  COLOR_INK,
  COLOR_LINE,
  COLOR_MUTED,
  COLOR_PRIMARY,
  COLOR_PRIMARY_DEEP,
  COLOR_PRIMARY_SOFT,
  COLOR_SUB
} from '../common/Theme';

// ============================================================
// 合集详情：仅上半部分封面触发播放的合集信息卡 + 全部（默认）/ 1~10 / 11~20 分段选集
// 与 Web / Android 端保持一致
// ============================================================

@Component
export struct CollectionView {
  @StorageProp('winWidth') winWidth: number = 360;
  @Prop serverBase: string = '';
  @Watch('onCollectionChanged') @Prop collection: CollectionItem = {
    id: '', title: '', desc: '', cat: [], zones: [], minAge: 0, maxAge: 0, pace: '慢',
    orientation: 'landscape', cover: '', emoji: '🎬', from: '#FFF4D6', to: '#D3E8FF', source: '', playable: false
  };
  @Prop allEpisodes: EpisodeItem[] = [];
  @Prop settings: SettingsProfile = emptySettings();
  @Prop dailyLocked: boolean = false;
  @Prop remainDailySec: number = 0;
  @State descExpanded: boolean = false;
  @State descCut: number = -1;
  @State descWidth: number = 0;
  @Prop activeRange: number = 0;
  @Prop favorites: string[] = [];
  onBack: () => void = () => {};
  onPlay: (episodeId: string) => void = () => {};
  onEnd: (type: string) => void = () => {};
  onSelectRange: (idx: number) => void = () => {};
  onToggleFavorite: (cid: string) => void = () => {};

  private onCollectionChanged(): void {
    this.descExpanded = false;
    this.descCut = -1;
    if (this.descWidth > 0) {
      this.measureDescCut();
    }
  }

  aboutToAppear(): void {
    // 先按可用宽度估算一次，避免 onAreaChange 未及时回调时缺少「展开」入口
    this.descWidth = Math.max(240, this.winWidth - 64);
    this.measureDescCut();
  }

  private cls(): ScreenClass {
    return screenClassOf(this.winWidth);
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

  private tabLabels(): string[] {
    const rs: EpisodeRange<EpisodeItem>[] = this.ranges();
    const out: string[] = ['全部'];
    for (let i: number = 0; i < rs.length; i++) {
      out.push(rs[i].label);
    }
    return out;
  }

  private safeRange(): number {
    const rs: EpisodeRange<EpisodeItem>[] = this.ranges();
    return Math.min(Math.max(0, this.activeRange), rs.length);
  }

  private currentItems(): EpisodeItem[] {
    const idx: number = this.safeRange();
    return idx === 0 ? this.episodes() : this.ranges()[idx - 1].items;
  }

  private totalSec(): number {
    const eps: EpisodeItem[] = this.episodes();
    let total: number = 0;
    for (let i: number = 0; i < eps.length; i++) {
      total += eps[i].duration;
    }
    return total;
  }

  private visible(): boolean {
    return visibleCollection(this.collection, this.settings.age, this.settings.zone, this.settings.paceOnly);
  }

  private episodePlayable(ep: EpisodeItem): boolean {
    return visibleEpisode(ep, this.collection, this.settings.age, this.settings.zone,
      this.settings.paceOnly, this.settings.blockExternalLinks === true);
  }

  private isFavorite(): boolean {
    return this.favorites.indexOf(this.collection.id) >= 0;
  }

  /** 当前年龄 / 分区 / 节奏过滤后仍可看的分集（续播候选只从这里挑） */
  private visibleEpisodes(): EpisodeItem[] {
    const eps: EpisodeItem[] = this.episodes();
    const out: EpisodeItem[] = [];
    for (let i: number = 0; i < eps.length; i++) {
      if (this.episodePlayable(eps[i])) {
        out.push(eps[i]);
      }
    }
    return out;
  }

  private resumeTarget(): ResumeTarget | null {
    return collectionResume(this.collection.id, this.visibleEpisodes());
  }

  private resumeEpisode(): EpisodeItem | null {
    const r: ResumeTarget | null = this.resumeTarget();
    if (r === null) {
      return null;
    }
    const eps: EpisodeItem[] = this.visibleEpisodes();
    for (let i: number = 0; i < eps.length; i++) {
      if (eps[i].id === r.episodeId) {
        return eps[i];
      }
    }
    return null;
  }

  private lastPlayed(): LastPlayed | null {
    return lastPlayedEpisode(this.collection.id, this.allEpisodes);
  }

  private lastPct(): number {
    const lp: LastPlayed | null = this.lastPlayed();
    if (lp === null || lp.durationSec <= 0) {
      return 0;
    }
    return Math.round(lp.posSec * 100 / lp.durationSec);
  }

  private descText(): string {
    return this.collection.desc.length > 0 ? this.collection.desc : '适合宝宝的动画合集';
  }

  private charWidth(ch: string, fontSize: number): number {
    const code: number = ch.charCodeAt(0);
    if (code > 0x2E80) {
      return fontSize;
    }
    if (ch === ' ') {
      return fontSize * 0.3;
    }
    return fontSize * 0.56;
  }

  /** 按实际宽度估算 2 行可容纳字符数；只有真正放不下时才显示内联「…展开」 */
  private measureDescCut(): void {
    const desc: string = this.descText();
    const w: number = this.descWidth;
    if (w <= 0) {
      return;
    }
    const fontSize: number = this.cls() === ScreenClass.Compact ? 14 : 15;
    const suffixW: number = fontSize * 3.2;
    let line: number = 0;
    let used: number = 0;
    let cut: number = 0;
    for (let i: number = 0; i < desc.length; i++) {
      const ch: string = desc[i];
      if (ch === '\n') {
        line += 1;
        used = 0;
        if (line >= 2) {
          break;
        }
        cut = i + 1;
        continue;
      }
      const cw: number = this.charWidth(ch, fontSize);
      const limit: number = line === 1 ? w - suffixW : w;
      if (used + cw > limit) {
        if (line === 1) {
          break;
        }
        line += 1;
        used = cw;
        if (used > w - suffixW) {
          break;
        }
      } else {
        used += cw;
      }
      cut = i + 1;
    }
    this.descCut = cut < desc.length ? cut : desc.length;
  }

  @Builder
  StatChip(text: string) {
    Text(text)
      .fontSize(14)
      .fontWeight(600).fontColor(COLOR_SUB)
      .backgroundColor(COLOR_FIELD).borderRadius(12)
      .border({ width: 1, color: COLOR_LINE })
      .padding({ left: 10, right: 10, top: 4, bottom: 4 })
      .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
  }

  @Builder
  LastPlayedPill(lp: LastPlayed) {
    Row() {
      Text('上次播放 第 ' + lp.no.toString() + ' 集' +
        (lp.posSec > 0 ? ' · ' + fmtDuration(lp.posSec) : ''))
        .fontSize(12).fontWeight(600).fontColor(Color.White)
        .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
    }
    .padding({ left: 10, right: 10, top: 4, bottom: 4 })
    .backgroundColor('#A6263238').borderRadius(12)
    .align(Alignment.BottomStart).margin({ left: 12, bottom: 16 })
  }

  @Builder
  InfoCard() {
    Column() {
      Stack({ alignContent: Alignment.BottomEnd }) {
        CoverTile({
          serverBase: this.serverBase,
          cover: this.collection.cover,
          emoji: this.collection.emoji,
          from: this.collection.from,
          to: this.collection.to,
          orientation: this.collection.orientation,
          emojiSize: 48,
          radius: 0,
          fixedHeight: this.cls() === ScreenClass.Compact ? 132 : 200
        })

        if (this.lastPlayed() !== null) {
          this.LastPlayedPill(this.lastPlayed() as LastPlayed)
        }

        if (this.resumeEpisode() !== null) {
          Row() {
            Text('▶').fontSize(22).fontWeight(FontWeight.Bold).fontColor(Color.White)
          }
          .width(56).height(56).borderRadius(28)
          .justifyContent(FlexAlign.Center)
          .backgroundColor(COLOR_PRIMARY)
          .border({ width: 3, color: Color.White })
          .margin({ right: 12, bottom: 16 })
          .shadow({ radius: 10, color: '#4D1F6CC9', offsetX: 0, offsetY: 3 })
        }

        if (this.lastPct() > 0) {
          Row() {
            Row()
              .width(this.lastPct() + '%').height(3)
              .backgroundColor(COLOR_PRIMARY)
          }
          .width('100%').height(3).backgroundColor('#73FFFFFF')
          .align(Alignment.Bottom)
        }
      }
      .width('100%')
      .height(this.cls() === ScreenClass.Compact ? 132 : 200)
      .onClick((event) => {
        if (this.dailyLocked || this.remainDailySec <= 0) {
          this.onEnd('daily');
        } else {
          const r: ResumeTarget | null = this.resumeTarget();
          if (r !== null) {
            this.onPlay(r.episodeId);
          }
        }
      })

      Column() {
        Row({ space: 8 }) {
          this.StatChip('📺 共 ' + this.episodes().length.toString() + ' 集')
          if (this.totalSec() > 0) {
            this.StatChip('⏱ ' + fmtDuration(this.totalSec()))
          }
        }

        Text() {
          Span(this.descExpanded || this.descCut < 0
            ? this.descText()
            : this.descText().slice(0, this.descCut).trimEnd())
            .fontSize(this.cls() === ScreenClass.Compact ? 14 : 15)
            .fontColor('#52606D')
          if (!this.descExpanded && this.descCut >= 0 && this.descCut < this.descText().length) {
            Span('…')
              .fontSize(this.cls() === ScreenClass.Compact ? 14 : 15)
              .fontColor(COLOR_SUB)
            Span('展开')
              .fontSize(this.cls() === ScreenClass.Compact ? 14 : 15)
              .fontWeight(600).fontColor(COLOR_PRIMARY_DEEP)
              .onClick(() => {
                this.descExpanded = true;
              })
          } else if (this.descExpanded && this.descCut >= 0 && this.descCut < this.descText().length) {
            Span(' 收起')
              .fontSize(this.cls() === ScreenClass.Compact ? 14 : 15)
              .fontWeight(600).fontColor(COLOR_PRIMARY_DEEP)
              .onClick(() => {
                this.descExpanded = false;
              })
          }
        }
        .fontSize(this.cls() === ScreenClass.Compact ? 14 : 15)
        .fontColor('#52606D')
        .maxLines(this.descExpanded ? 200 : 2)
        .textOverflow({ overflow: TextOverflow.Ellipsis })
        .width('100%').margin({ top: 8 })
        .onAreaChange((_oldValue: Area, newValue: Area) => {
          // ArkUI 的 Area.width 可能是 '328px' 这类带单位字符串，parseFloat 兼容 number 与 string
          const w: number = parseFloat(String(newValue.width));
          if (w > 0 && Math.abs(w - this.descWidth) > 1) {
            this.descWidth = w;
            this.measureDescCut();
          }
        })
      }
      .alignItems(HorizontalAlign.Start)
      .width('100%').padding({ left: 16, right: 16, top: 14, bottom: 14 })
    }
    .width('100%')
  }

  @Builder
  RangeTabs() {
    Scroll() {
      Row({ space: 8 }) {
        ForEach(this.tabLabels(), (label: string, idx: number) => {
          Row() {
            Text(label)
              .fontSize(16).fontWeight(800)
              .fontColor(idx === this.safeRange() ? Color.White : COLOR_PRIMARY_DEEP)
          }
          .height(48).padding({ left: 18, right: 18 })
          .justifyContent(FlexAlign.Center)
          .backgroundColor(idx === this.safeRange() ? COLOR_PRIMARY : COLOR_CARD)
          .borderRadius(16)
          .border({
            width: 2,
            color: idx === this.safeRange() ? COLOR_PRIMARY : '#D3E8FF'
          })
          .onClick(() => {
            this.onSelectRange(idx);
          })
        }, (label: string) => label)
      }
    }
    .scrollable(ScrollDirection.Horizontal)
    .scrollBar(BarState.Off)
    .width('100%')
    .margin({ bottom: 12 })
  }

  private isDone(ep: EpisodeItem): boolean {
    return isProgressCompleted(getWatchProgress(ep.id));
  }

  private isInProgress(ep: EpisodeItem): boolean {
    const saved = getWatchProgress(ep.id);
    return saved !== null && !isProgressCompleted(saved) && saved.posSec >= RESUME_MIN_SEC;
  }

  private isResumeCurrent(ep: EpisodeItem): boolean {
    const r = this.resumeEpisode();
    return r !== null && r.id === ep.id;
  }

  @Builder
  EpisodeCell(ep: EpisodeItem) {
    Stack({ alignContent: Alignment.Center }) {
      Text(ep.no < 10 ? '0' + ep.no.toString() : ep.no.toString())
        .fontSize(26).fontWeight(800)
        .fontColor(this.isResumeCurrent(ep) ? Color.White :
          (this.episodePlayable(ep) || this.isInProgress(ep) ? COLOR_PRIMARY_DEEP : COLOR_MUTED))

      if (this.isInProgress(ep)) {
        Row() {}
          .width(6).height(6).borderRadius(3)
          .backgroundColor(this.isResumeCurrent(ep) ? Color.White : COLOR_PRIMARY)
          .align(Alignment.Bottom).margin({ bottom: 6 })
      }
      if (this.isDone(ep)) {
        Text('✓').fontSize(10).fontColor('#247A55')
          .align(Alignment.TopEnd).margin({ top: 4, right: 4 })
      }
      if (!this.episodePlayable(ep)) {
        Text('🔒').fontSize(10).align(Alignment.TopEnd).margin({ top: 4, right: 4 })
      }
    }
    .width(78).height(78).borderRadius(20)
    .backgroundColor(this.isResumeCurrent(ep) ? COLOR_PRIMARY :
      (this.isInProgress(ep) ? COLOR_PRIMARY_SOFT : (this.episodePlayable(ep) ? COLOR_PRIMARY_SOFT : COLOR_FIELD)))
    .border({
      width: 2,
      color: this.isResumeCurrent(ep) ? COLOR_PRIMARY_DEEP :
        (this.isInProgress(ep) ? COLOR_PRIMARY : (this.episodePlayable(ep) ? '#D3E8FF' : COLOR_LINE))
    })
    .opacity(this.episodePlayable(ep) || this.isResumeCurrent(ep) ? 1 : 0.6)
    .margin({ right: 12, bottom: 12 })
    .onClick(() => {
      if (!this.episodePlayable(ep)) {
        return;
      }
      if (this.dailyLocked || this.remainDailySec <= 0) {
        this.onEnd('daily');
      } else {
        this.onPlay(ep.id);
      }
    })
  }

  build() {
    Column() {
      Row() {
        Column() {
          // 顶栏：返回 + 左对齐合集标题
          Row() {
            Row() {
              Text('←').fontSize(20).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
            }
            .width(48).height(48).justifyContent(FlexAlign.Center)
            .backgroundColor(COLOR_CARD).borderRadius(16)
            .border({ width: 1, color: COLOR_LINE })
            .shadow({ radius: 10, color: '#0F263238', offsetX: 0, offsetY: 4 })
            .onClick(() => {
              this.onBack();
            })

            Text(this.collection.title.length > 0 ? this.collection.title : '合集')
              .fontSize(18).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
              .textAlign(TextAlign.End)
              .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
              .layoutWeight(1).margin({ left: 12 })

            Row() {
              Text(this.isFavorite() ? '★' : '☆')
                .fontSize(24).fontWeight(FontWeight.Bold)
                .fontColor(this.isFavorite() ? '#F5A623' : COLOR_SUB)
            }
            .width(48).height(48).justifyContent(FlexAlign.Center)
            .backgroundColor(COLOR_CARD).borderRadius(16)
            .border({ width: 1, color: COLOR_LINE })
            .onClick(() => {
              this.onToggleFavorite(this.collection.id);
            })
          }
          .width('100%').padding({ left: 16, right: 16, top: 12, bottom: 10 })
          .alignItems(VerticalAlign.Center)

          if (!this.visible()) {
            Column() {
              Text('🔒').fontSize(40).textAlign(TextAlign.Center)
                .width(88).height(88).backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(44)
              Text('这个合集现在看不了哦')
                .fontSize(22).fontWeight(FontWeight.Bold).fontColor(COLOR_INK).margin({ top: 16 })
              Text('换个适合宝宝的动画吧')
                .fontSize(16).fontColor(COLOR_SUB).margin({ top: 8 })
              Button('返回首页')
                .width(200).height(56).borderRadius(20)
                .backgroundColor(COLOR_PRIMARY).fontColor(Color.White)
                .fontSize(18).fontWeight(600).margin({ top: 24 })
                .onClick(() => {
                  this.onBack();
                })
            }
            .width('100%').layoutWeight(1).padding(20).justifyContent(FlexAlign.Center)
          } else {
            Column() {
              Column() {
                this.InfoCard()
              }
              .width('100%')
              .backgroundColor(COLOR_CARD).borderRadius(22).clip(true)
              .shadow({ radius: 12, color: '#0F263238', offsetX: 0, offsetY: 4 })
              .margin({ top: 10 })

              Row() {
                Text('选集').fontSize(18).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
                Blank()
                Text(this.safeRange() > 0
                  ? '第 ' + this.ranges()[this.safeRange() - 1].label + ' 集 · 共 ' + this.episodes().length.toString() + ' 集'
                  : '共 ' + this.episodes().length.toString() + ' 集')
                  .fontSize(14).fontWeight(600).fontColor(COLOR_SUB)
              }
              .width('100%').alignItems(VerticalAlign.Bottom).margin({ top: 16, bottom: 10 })

              if (this.episodes().length === 0) {
                Row() {
                  EmptyStateCard({
                    icon: '📼',
                    title: '还没有分集',
                    desc: '请前往管理后台添加分集并绑定本地视频'
                  })
                }
                .width('100%').justifyContent(FlexAlign.Center)
              } else {
                this.RangeTabs()
                Scroll() {
                  Flex({ direction: FlexDirection.Row, wrap: FlexWrap.Wrap, alignItems: ItemAlign.Start }) {
                    ForEach(this.currentItems(), (ep: EpisodeItem) => {
                      this.EpisodeCell(ep)
                    }, (ep: EpisodeItem) => ep.id)
                  }
                  .width('100%').padding({ bottom: 16 })
                }
                .width('100%').layoutWeight(1).scrollBar(BarState.Off)
              }
            }
            .width('100%').layoutWeight(1)
            .padding({
              left: this.cls() === ScreenClass.Compact ? 16 : 24,
              right: this.cls() === ScreenClass.Compact ? 16 : 24,
              bottom: 8
            })
          }
        }
        .width('100%').height('100%')
      }
      .width('100%').height('100%').justifyContent(FlexAlign.Center)
    }
    .width('100%').height('100%').backgroundColor(COLOR_BG)
  }
}
