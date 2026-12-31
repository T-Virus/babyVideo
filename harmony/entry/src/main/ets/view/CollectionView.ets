import { CollectionItem, EpisodeItem, SettingsProfile, emptySettings } from '../common/Models';
import {
  EpisodeRange, episodeRangeIndex, episodeRanges, fmtDuration, visibleCollection, visibleEpisode
} from '../common/Core';
import {
  getWatchProgress,
  isProgressCompleted,
  collectionResume,
  lastPlayedEpisode,
  LastPlayed,
  RESUME_MIN_SEC,
  ResumeTarget
} from '../common/WatchProgress';
import { CoverTile, ScreenClass, screenClassOf } from './Adaptive';
import { VEpisodeSheet } from './KidUi';
import {
  KidCat,
  KidCta,
  KidPill,
  KidSkyBg,
  KidState,
  KidSubHeader,
  kidCatOfCollection,
  paceLabel
} from './KidV3';
import {
  K3_CORAL,
  K3_EDGE_SOFT,
  K3_INK_MUTED,
  K3_INK_SOFT,
  K3_INK_STRONG,
  K3_PAPER_BOTTOM,
  K3_PAPER_TOP,
  K3_SKY_MID
} from '../common/Theme';

// ============================================================
// 合集详情（V3 原型主题）：
// 天空头部（返回 + 标题 + 星标收藏 + 家长入口）+ 圆角纸面：
// 竖版大封面（「共 N 集 · 节奏」角标）· 简介 · 信息胶囊 · 唯一主 CTA ·
// 上次看到提示 · 2×2 快捷分集卡 · 「看更多故事」打开选集抽屉。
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
  @Prop progressRevision: number = 0;
  @State showSheet: boolean = false;
  onBack: () => void = () => {};
  onPlay: (episodeId: string) => void = () => {};
  onEnd: (type: string) => void = () => {};
  onSelectRange: (idx: number) => void = () => {};
  onToggleFavorite: (cid: string) => void = () => {};
  onOpenParent: () => void = () => {};

  private cls(): ScreenClass {
    return screenClassOf(this.winWidth);
  }

  private pad(): number {
    return this.cls() === ScreenClass.Compact ? 16 : 24;
  }

  private artHeight(): number {
    return this.cls() === ScreenClass.Compact ? 200 : 228;
  }

  private meta(): KidCat {
    return kidCatOfCollection(this.collection.cat);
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

  private resumeNote(): string {
    const lp: LastPlayed | null = this.lastPlayed();
    if (lp !== null) {
      return '上次看到第 ' + lp.no.toString() + ' 集' + (lp.posSec > 0 ? ' · ' + fmtDuration(lp.posSec) : '');
    }
    return '共 ' + this.episodes().length.toString() + ' 集，点一下就开始';
  }

  private quickEpisodes(): EpisodeItem[] {
    return this.episodes().slice(0, 4);
  }

  private quickRows(): EpisodeItem[][] {
    const list: EpisodeItem[] = this.quickEpisodes();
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

  private rowKey(row: EpisodeItem[], idx: number): string {
    return idx.toString() + '-' + row[0].id;
  }

  private epFlag(ep: EpisodeItem): string {
    const lp: LastPlayed | null = this.lastPlayed();
    if (lp !== null && lp.episodeId === ep.id) {
      return '上次看到';
    }
    if (isProgressCompleted(getWatchProgress(ep.id))) {
      return '已看完';
    }
    return '';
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
    return this.canResume() ? '继续看' : '开始看';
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

  private pickEp(ep: EpisodeItem): void {
    if (!this.episodePlayable(ep)) {
      return;
    }
    if (this.dailyLocked || this.remainDailySec <= 0) {
      this.onEnd('daily');
    } else {
      this.onPlay(ep.id);
    }
  }

  @Builder
  QuickEpisodeCard(ep: EpisodeItem) {
    Stack({ alignContent: Alignment.Top }) {
      Row() {
      }
      .width('100%').height(150).borderRadius(20).backgroundColor(K3_EDGE_SOFT).translate({ y: 4 })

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
            emojiSize: 30,
            radius: 14,
            fixedHeight: 74
          })
          Text('第 ' + ep.no.toString() + ' 集')
            .fontSize(9.5).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
            .padding({ left: 6, right: 6, top: 2, bottom: 2 })
            .backgroundColor('#F0FFFCF4').borderRadius(999)
            .position({ x: 4, y: 4 })
          if (this.epFlag(ep).length > 0) {
            Text(this.epFlag(ep))
              .fontSize(9).fontWeight(FontWeight.Bold).fontColor('#FFFDF7')
              .padding({ left: 6, right: 6, top: 2, bottom: 2 })
              .backgroundColor(K3_CORAL).borderRadius(999)
              .position({ x: '58%', y: 54 })
          }
        }
        .width('100%').height(74)

        Text(ep.title)
          .fontSize(12.5).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
          .textAlign(TextAlign.Center).width('100%').margin({ top: 6 })
        Text(fmtDuration(ep.duration))
          .fontSize(10.5).fontWeight(600).fontColor(K3_INK_MUTED).margin({ top: 2 })
      }
      .width('100%').height(148).padding({ left: 8, right: 8, top: 8, bottom: 6 })
      .alignItems(HorizontalAlign.Center)
      .linearGradient({ angle: 180, colors: [['#FFFDF8', 0.0], ['#FFF1DC', 1.0]] })
      .borderRadius(20)
      .onClick(() => {
        this.pickEp(ep);
      })
    }
    .width('100%').height(154)
    .opacity(this.episodePlayable(ep) ? 1 : 0.6)
  }

  @Builder
  DetailBody() {
    Column() {
      // 大封面 + 角标
      Stack({ alignContent: Alignment.BottomEnd }) {
        CoverTile({
          serverBase: this.serverBase,
          cover: this.collection.cover,
          emoji: this.collection.emoji,
          from: this.collection.from,
          to: this.collection.to,
          orientation: this.collection.orientation,
          emojiSize: 64,
          radius: 28,
          fixedHeight: this.artHeight()
        })
        Text('共 ' + this.episodes().length.toString() + ' 集 · ' + paceLabel(this.collection.pace))
          .fontSize(11).fontWeight(FontWeight.Bold).fontColor(K3_INK_SOFT)
          .height(26).padding({ left: 10, right: 10 })
          .backgroundColor('#E6FFFDF7').borderRadius(13)
          .margin({ right: 10, bottom: 10 })
      }
      .width('100%').height(this.artHeight())

      Text(this.collection.desc.length > 0 ? this.collection.desc : '陪宝宝一起看这个合集吧。')
        .fontSize(13.5).fontWeight(FontWeight.Medium).fontColor(K3_INK_SOFT)
        .textAlign(TextAlign.Center).maxLines(2).lineHeight(20)
        .textOverflow({ overflow: TextOverflow.Ellipsis })
        .width('100%').margin({ top: 12 })

      Row({ space: 8 }) {
        KidPill({ text: this.meta().name, bg: this.meta().soft, fg: this.meta().ink })
        KidPill({ text: '共 ' + this.episodes().length.toString() + ' 集' })
        if (this.totalSec() > 0) {
          KidPill({ text: fmtDuration(this.totalSec()) })
        }
      }
      .width('100%').justifyContent(FlexAlign.Center).margin({ top: 10 })

      Column() {
        KidCta({
          text: this.ctaText(),
          active: this.resumeEpisode() !== null,
          btnHeight: 56,
          showPlay: true,
          onTap: () => {
            this.onCta();
          }
        })
      }
      .width('100%').margin({ top: 16 })

      Text(this.resumeNote())
        .fontSize(12).fontWeight(FontWeight.Bold).fontColor(K3_INK_MUTED)
        .textAlign(TextAlign.Center).width('100%').margin({ top: 6 })

      if (this.episodes().length === 0) {
        KidState({
          art: 'book',
          title: '还没有分集',
          desc: '请前往管理后台添加分集并绑定视频。'
        })
      } else {
        Row() {
          Text('也可以挑一个故事')
            .fontSize(17).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
            .layoutWeight(1)
          Text('点图片就能看').fontSize(12).fontWeight(600).fontColor(K3_INK_MUTED)
        }
        .width('100%').alignItems(VerticalAlign.Bottom).margin({ top: 18, bottom: 10 })

        Column({ space: 10 }) {
          ForEach(this.quickRows(), (row: EpisodeItem[], idx: number) => {
            Row({ space: 10 }) {
              ForEach(row, (ep: EpisodeItem) => {
                Column() {
                  this.QuickEpisodeCard(ep)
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
          }, (row: EpisodeItem[], idx: number) => this.rowKey(row, idx))
        }
        .width('100%')

        Column() {
          Stack({ alignContent: Alignment.Top }) {
            Row() {
            }
            .width('100%').height(52).borderRadius(18).backgroundColor(K3_EDGE_SOFT).translate({ y: 4 })
            Row() {
              Text('看更多故事（共 ' + this.episodes().length.toString() + ' 集）')
                .fontSize(15).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
              Row() {
                Text('↓').fontSize(12).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
              }
              .width(26).height(26).borderRadius(13).backgroundColor('#FFF3DD')
              .justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center)
              .margin({ left: 8 })
            }
            .width('100%').height(52).borderRadius(18)
            .linearGradient({ angle: 180, colors: [['#FFFEF9', 0.0], ['#FFF2DD', 1.0]] })
            .justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center)
            .onClick(() => {
              this.showSheet = true;
            })
          }
          .width('100%').height(56)
        }
        .width('100%').margin({ top: 6 })

        Text('每个故事都按宝宝的年龄和节奏挑选过')
          .fontSize(11).fontWeight(600).fontColor(K3_INK_MUTED)
          .textAlign(TextAlign.Center).width('100%').margin({ top: 12 })
      }
    }
    .width('100%').alignItems(HorizontalAlign.Center)
  }

  build() {
    Stack({ alignContent: Alignment.Top }) {
      KidSkyBg()

      Column() {
        KidSubHeader({
          eyebrow: this.meta().name + ' · 故事时间',
          title: this.collection.title,
          showParent: true,
          showStar: true,
          starOn: this.isFavorite(),
          onBack: () => {
            this.onBack();
          },
          onOpenParent: () => {
            this.onOpenParent();
          },
          onToggleStar: () => {
            this.onToggleFavorite(this.collection.id);
          }
        })

        Scroll() {
          Column() {
            if (!this.visible()) {
              KidState({
                art: 'moon',
                title: '这个合集暂时不能看',
                desc: '换个适合宝宝的动画吧。',
                actionLabel: '返回首页',
                onAction: () => {
                  this.onBack();
                },
                ghostLabel: '家长设置',
                onGhost: () => {
                  this.onOpenParent();
                }
              })
            } else {
              this.DetailBody()
            }
          }
          .width('100%').padding({ left: 14, right: 14, top: 14, bottom: 18 })
          .alignItems(HorizontalAlign.Center)
        }
        .width('100%').layoutWeight(1).scrollBar(BarState.Off)
        .borderRadius({ topLeft: 28, topRight: 28 })
        .linearGradient({ angle: 180, colors: [[K3_PAPER_TOP, 0.0], [K3_PAPER_BOTTOM, 1.0]] })
      }
      .width('100%').height('100%').padding({ left: this.pad(), right: this.pad(), top: 8 })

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
    .width('100%').height('100%').backgroundColor(K3_SKY_MID)
  }
}
