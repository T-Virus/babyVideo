import { CollectionItem, EpisodeItem, SettingsProfile, emptySettings } from '../common/Models';
import {
  fmtDuration, visibleCollection, visibleEpisode,
  episodeRanges, episodeRangeIndex, EpisodeRange
} from '../common/Core';
import {
  collectionResume,
  lastPlayedEpisode,
  LastPlayed,
  RESUME_MIN_SEC,
  ResumeTarget
} from '../common/WatchProgress';
import { CoverTile, ScreenClass, screenClassOf } from './Adaptive';
import { VBackButton, VCtaButton, VEmptyState, VEpisodeSheet, VOutlineButton, VPill, catNameOf } from './KidUi';
import {
  COLOR_BG,
  COLOR_CARD,
  COLOR_INK,
  COLOR_LINE,
  COLOR_MUTED,
  COLOR_SUB,
  COLOR_YELLOW_SOFT
} from '../common/Theme';

// ============================================================
// 合集详情（V2 极简版）：
// 返回 + 星形收藏 · 竖版大封面 · 标题/简介 · 信息胶囊 · 唯一主 CTA（开始看/继续看）·
// 近期 3 集图像小卡 · 「看更多故事」打开选集抽屉。
// 可播性与续播仍沿用 visibleCollection / visibleEpisode / collectionResume，不改业务规则。
// ============================================================

@Component
export struct CollectionView {
  @StorageProp('winWidth') winWidth: number = 360;
  @Prop serverBase: string = '';
  @Prop collection: CollectionItem = {
    id: '', title: '', desc: '', cat: [], zones: [], minAge: 0, maxAge: 0, pace: '慢',
    orientation: 'landscape', cover: '', emoji: '🎬', from: '#FFEFB9', to: '#F6CFBB', source: '', playable: false
  };
  @Prop allEpisodes: EpisodeItem[] = [];
  @Prop settings: SettingsProfile = emptySettings();
  @Prop dailyLocked: boolean = false;
  @Prop remainDailySec: number = 0;
  @Prop activeRange: number = 0;
  @Prop favorites: string[] = [];
  @State showSheet: boolean = false;
  onBack: () => void = () => {};
  onPlay: (episodeId: string) => void = () => {};
  onEnd: (type: string) => void = () => {};
  onSelectRange: (idx: number) => void = () => {};
  onToggleFavorite: (cid: string) => void = () => {};

  private cls(): ScreenClass {
    return screenClassOf(this.winWidth);
  }

  private pad(): number {
    return this.cls() === ScreenClass.Compact ? 16 : 24;
  }

  private artHeight(): number {
    return this.cls() === ScreenClass.Compact ? 208 : 236;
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

  private canResume(): boolean {
    const r: ResumeTarget | null = this.resumeTarget();
    return r !== null && r.posSec >= RESUME_MIN_SEC;
  }

  private lastPlayed(): LastPlayed | null {
    return lastPlayedEpisode(this.collection.id, this.allEpisodes);
  }

  private lastPlayedText(): string {
    const lp: LastPlayed | null = this.lastPlayed();
    if (lp === null) {
      return '';
    }
    return '上次看到第 ' + lp.no.toString() + ' 集' + (lp.posSec > 0 ? ' · ' + fmtDuration(lp.posSec) : '');
  }

  private quickEpisodes(): EpisodeItem[] {
    return this.episodes().slice(0, 3);
  }

  private rowKey(row: EpisodeItem[], idx: number): string {
    return idx.toString() + '-' + row[0].id;
  }

  private pillTexts(): string[] {
    const out: string[] = [];
    const name: string = catNameOf(this.collection);
    if (name.length > 0) {
      out.push(name);
    }
    out.push('共 ' + this.episodes().length.toString() + ' 集');
    if (this.totalSec() > 0) {
      out.push(fmtDuration(this.totalSec()));
    }
    return out;
  }

  private sheetInitialRange(): number {
    if (this.activeRange > 0) {
      return this.activeRange;
    }
    const eps: EpisodeItem[] = this.episodes();
    const ranges: EpisodeRange<EpisodeItem>[] = episodeRanges<EpisodeItem>(eps, (e: EpisodeItem) => e.no);
    const re: EpisodeItem | null = this.resumeEpisode();
    if (re === null || ranges.length === 0) {
      return 0;
    }
    const idx: number = episodeRangeIndex(ranges, re.no);
    return idx >= 0 ? idx + 1 : 0;
  }

  private ctaText(): string {
    if (this.resumeEpisode() === null) {
      return '暂时不能看';
    }
    return this.canResume() ? '▶  继续看' : '▶  开始看';
  }

  private onCta(): void {
    if (this.dailyLocked || this.remainDailySec <= 0) {
      this.onEnd('daily');
      return;
    }
    const target: EpisodeItem | null = this.resumeEpisode();
    if (target !== null) {
      this.onPlay(target.id);
    }
  }

  @Builder
  QuickEpisodeCard(ep: EpisodeItem) {
    Column() {
      Stack() {
        CoverTile({
          serverBase: this.serverBase,
          cover: ep.cover ?? '',
          fallbackCover: this.collection.cover,
          emoji: ep.emoji ?? this.collection.emoji,
          from: ep.from ?? this.collection.from,
          to: ep.to ?? this.collection.to,
          orientation: ep.orientation ?? this.collection.orientation,
          emojiSize: 32,
          radius: 13,
          fixedHeight: 68
        })
      }
      .width('100%').height(68)

      Text(ep.title)
        .fontSize(12).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
        .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        .textAlign(TextAlign.Center).margin({ top: 7 })
      Text('第 ' + ep.no.toString() + ' 集')
        .fontSize(11).fontWeight(600).fontColor(COLOR_MUTED).margin({ top: 2 })
    }
    .width('100%').padding({ left: 7, right: 7, top: 8, bottom: 10 })
    .backgroundColor(COLOR_CARD).borderRadius(18)
    .opacity(this.episodePlayable(ep) ? 1 : 0.6)
    .alignItems(HorizontalAlign.Center)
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

  @Builder
  DetailBody() {
    Column() {
      Stack({ alignContent: Alignment.Center }) {
        CoverTile({
          serverBase: this.serverBase,
          cover: this.collection.cover,
          emoji: this.collection.emoji,
          from: this.collection.from,
          to: this.collection.to,
          orientation: this.collection.orientation,
          emojiSize: 64,
          radius: 26,
          fixedHeight: this.artHeight()
        })
      }
      .width('100%').height(this.artHeight())

      Text(this.collection.title)
        .fontSize(24).fontWeight(FontWeight.ExtraBold).fontColor(COLOR_INK)
        .textAlign(TextAlign.Center).maxLines(2)
        .textOverflow({ overflow: TextOverflow.Ellipsis })
        .width('100%').margin({ top: 14 })

      Text(this.collection.desc.length > 0 ? this.collection.desc : '陪宝宝一起看这个合集吧。')
        .fontSize(14).fontWeight(FontWeight.Medium).fontColor(COLOR_SUB)
        .textAlign(TextAlign.Center).maxLines(1)
        .textOverflow({ overflow: TextOverflow.Ellipsis })
        .width('100%').margin({ top: 4 })

      Row({ space: 8 }) {
        ForEach(this.pillTexts(), (t: string) => {
          VPill({ text: t })
        }, (t: string) => t)
      }
      .width('100%').justifyContent(FlexAlign.Center).margin({ top: 10 })

      Column() {
        VCtaButton({
          text: this.ctaText(),
          enabled: this.resumeEpisode() !== null,
          onTap: () => {
            this.onCta();
          }
        })
      }
      .width('100%').margin({ top: 16 })

      if (this.lastPlayed() !== null) {
        Text(this.lastPlayedText())
          .fontSize(13).fontWeight(FontWeight.Bold).fontColor(COLOR_SUB)
          .textAlign(TextAlign.Center).width('100%').margin({ top: 10 })
      }

      if (this.episodes().length === 0) {
        VEmptyState({
          icon: '📼',
          title: '还没有分集',
          desc: '请前往管理后台添加分集并绑定视频。'
        })
      } else {
        Row() {
          Text('也可以挑一个故事')
            .fontSize(17).fontWeight(FontWeight.ExtraBold).fontColor(COLOR_INK)
            .layoutWeight(1)
          Text('点图片播放').fontSize(12).fontWeight(600).fontColor(COLOR_MUTED)
        }
        .width('100%').alignItems(VerticalAlign.Center).margin({ top: 20, bottom: 10 })

        Row({ space: 9 }) {
          ForEach(this.quickEpisodes(), (ep: EpisodeItem) => {
            Column() {
              this.QuickEpisodeCard(ep)
            }
            .layoutWeight(1)
          }, (ep: EpisodeItem) => ep.id)
          ForEach(this.fillers(3 - this.quickEpisodes().length), (s: number, i: number) => {
            Column() {
            }
            .layoutWeight(1)
          }, (s: number, i: number) => i.toString())
        }
        .width('100%').alignItems(VerticalAlign.Top)

        Column() {
          VOutlineButton({
            text: '看更多故事（共 ' + this.episodes().length.toString() + ' 集） ↓',
            onTap: () => {
              this.showSheet = true;
            }
          })
        }
        .width('100%').margin({ top: 12 })
      }
    }
    .width('100%').alignItems(HorizontalAlign.Center)
  }

  private fillers(n: number): number[] {
    const out: number[] = [];
    for (let i: number = 0; i < n; i++) {
      out.push(i);
    }
    return out;
  }

  build() {
    Stack() {
      Column() {
        Scroll() {
          Column() {
            Row() {
              VBackButton({
                onTap: () => {
                  this.onBack();
                }
              })
              Blank()
              Row() {
                Text(this.isFavorite() ? '★' : '☆')
                  .fontSize(26).fontWeight(FontWeight.Bold)
                  .fontColor(this.isFavorite() ? '#B8862B' : COLOR_MUTED)
              }
              .width(56).height(56).justifyContent(FlexAlign.Center)
              .backgroundColor(this.isFavorite() ? COLOR_YELLOW_SOFT : COLOR_CARD)
              .borderRadius(20)
              .border({ width: this.isFavorite() ? 0 : 1, color: COLOR_LINE })
              .onClick(() => {
                this.onToggleFavorite(this.collection.id);
              })
            }
            .width('100%').alignItems(VerticalAlign.Center)

            if (!this.visible()) {
              VEmptyState({
                icon: '🔒',
                title: '这个合集现在看不了哦',
                desc: '换个适合宝宝的动画吧'
              })
            } else {
              this.DetailBody()
            }
          }
          .width('100%').alignItems(HorizontalAlign.Center)
          .padding({ left: this.pad(), right: this.pad(), top: 12, bottom: 26 })
        }
        .width('100%').layoutWeight(1).scrollBar(BarState.Off)
      }
      .width('100%').height('100%')

      if (this.showSheet) {
        VEpisodeSheet({
          serverBase: this.serverBase,
          collection: this.collection,
          allEpisodes: this.allEpisodes,
          settings: this.settings,
          currentEpisodeId: this.resumeEpisode() === null ? '' : (this.resumeEpisode() as EpisodeItem).id,
          initialRange: this.sheetInitialRange(),
          onRangeChange: (idx: number): void => {
            this.onSelectRange(idx);
          },
          onClose: (): void => {
            this.showSheet = false;
          },
          onPick: (ep: EpisodeItem): void => {
            this.showSheet = false;
            if (this.dailyLocked || this.remainDailySec <= 0) {
              this.onEnd('daily');
            } else {
              this.onPlay(ep.id);
            }
          }
        })
      }
    }
    .width('100%').height('100%').backgroundColor(COLOR_BG)
  }
}
