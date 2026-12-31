import {
  CollectionItem,
  EpisodeItem,
  SettingsProfile,
  emptyCollection,
  emptySettings
} from '../common/Models';
import {
  EpisodeRange,
  episodeRanges,
  evaluate,
  visibleCollection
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
import { KidCat, fmtLong, kidCatOfCollection, paceLabel } from './KidV3';
import {
  KP_INK_MUTED,
  KP_INK_SOFT,
  KP_INK_STRONG,
  KP_PAPER
} from '../common/Theme';
import { KpCover, KpCta, KpIcon, KpRoot, KpSubSky, KpSubTop, kpFmtDur, kpToast } from './KpUi';

// ============================================================
// 合集详情（严格对齐 Web app/collection/[id]/page.tsx + app/kid-proto.css
// 与 Android ui/KidCollection.kt）：
// 左栏：大封面 + 角标 + 可折叠简介 + 信息胶囊 + 唯一 CTA（上次看到第 N 集 / 开始看）
// 右栏：范围下拉（全部 / 分集区间）+ 2 列分集卡滚动列表
// 业务仍走 visibleCollection / evaluate / collectionResume，不改规则。
// ============================================================

interface RangeOption {
  value: number;
  text: string;
}

@Component
export struct CollectionView {
  @StorageProp('winWidth') winWidth: number = 360;
  @StorageProp('winHeight') winHeight: number = 640;
  @Prop serverBase: string = '';
  @Prop @Watch('onCollectionChanged') collection: CollectionItem = emptyCollection();
  @Prop allEpisodes: EpisodeItem[] = [];
  @Prop settings: SettingsProfile = emptySettings();
  @Prop @Watch('onLockedChanged') dailyLocked: boolean = false;
  @Prop remainDailySec: number = 0;
  @Prop activeRange: number = 0;
  @Prop favorites: string[] = [];
  @Prop progressRevision: number = 0;
  @State menuOpen: boolean = false;
  @State descOpen: boolean = false;
  onBack: () => void = () => {};
  onPlay: (episodeId: string) => void = () => {};
  onEnd: (type: string) => void = () => {};
  onSelectRange: (idx: number) => void = () => {};
  onToggleFavorite: (cid: string) => void = () => {};
  onOpenParent: () => void = () => {};

  onCollectionChanged(): void {
    this.menuOpen = false;
    this.descOpen = false;
  }

  onLockedChanged(): void {
    if (this.dailyLocked) {
      this.onEnd('daily');
    }
  }

  // ---------- 基础数据 ----------

  private isCompact(): boolean {
    return this.winWidth < 600 && this.winHeight > this.winWidth;
  }

  private meta(): KidCat {
    return kidCatOfCollection(this.collection.cat);
  }

  private eps(): EpisodeItem[] {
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
    const eps: EpisodeItem[] = this.eps();
    let total: number = 0;
    for (let i: number = 0; i < eps.length; i++) {
      total += eps[i].duration;
    }
    return total;
  }

  private missing(): boolean {
    return this.collection.id.length === 0;
  }

  private visible(): boolean {
    if (this.missing()) {
      return false;
    }
    return visibleCollection(this.collection, this.settings.age, this.settings.zone, this.settings.paceOnly);
  }

  private isFavorite(): boolean {
    return this.favorites.indexOf(this.collection.id) >= 0;
  }

  private gateAllow(ep: EpisodeItem): boolean {
    return evaluate(
      ep, this.collection, this.settings.age, this.settings.zone, this.settings.paceOnly,
      this.settings.dailyUsedSec, this.settings.dailyLimitSec, 0, this.settings.onceLimitSec,
      this.dailyLocked, this.settings.blockExternalLinks === true
    ) !== 'NotVisible';
  }

  private candidates(): EpisodeItem[] {
    const eps: EpisodeItem[] = this.eps();
    const out: EpisodeItem[] = [];
    for (let i: number = 0; i < eps.length; i++) {
      if (this.gateAllow(eps[i])) {
        out.push(eps[i]);
      }
    }
    return out;
  }

  private resume(): ResumeTarget | null {
    const eps: EpisodeItem[] = this.eps();
    if (eps.length === 0) {
      return null;
    }
    const cand: EpisodeItem[] = this.candidates();
    return collectionResume(this.collection.id, cand.length > 0 ? cand : eps);
  }

  private resumeEp(): EpisodeItem | null {
    const r: ResumeTarget | null = this.resume();
    if (r === null) {
      return null;
    }
    const eps: EpisodeItem[] = this.eps();
    for (let i: number = 0; i < eps.length; i++) {
      const ep: EpisodeItem = eps[i];
      if (ep.id === r.episodeId && ep.file.length > 0 && ep.playable) {
        return ep;
      }
    }
    return null;
  }

  private canResume(): boolean {
    const r: ResumeTarget | null = this.resume();
    const re: EpisodeItem | null = this.resumeEp();
    return r !== null && r.posSec >= RESUME_MIN_SEC && re !== null && r.episodeId === re.id;
  }

  private lastPlayed(): LastPlayed | null {
    return lastPlayedEpisode(this.collection.id, this.eps());
  }

  private targetEp(): EpisodeItem | null {
    const re: EpisodeItem | null = this.resumeEp();
    if (re !== null) {
      return re;
    }
    const eps: EpisodeItem[] = this.eps();
    for (let i: number = 0; i < eps.length; i++) {
      if (eps[i].file.length > 0 && eps[i].playable) {
        return eps[i];
      }
    }
    return eps.length > 0 ? eps[0] : null;
  }

  private desc(): string {
    return this.collection.desc.length > 0 ? this.collection.desc : '适合宝宝的动画合集';
  }

  private ranges(): EpisodeRange<EpisodeItem>[] {
    return episodeRanges<EpisodeItem>(this.eps(), (e: EpisodeItem) => e.no);
  }

  private selRange(): number {
    const ranges: EpisodeRange<EpisodeItem>[] = this.ranges();
    const r: number = this.activeRange < 0 ? 0 : (this.activeRange > ranges.length ? ranges.length : this.activeRange);
    return r;
  }

  private listEps(): EpisodeItem[] {
    const sel: number = this.selRange();
    if (sel === 0) {
      return this.eps();
    }
    const ranges: EpisodeRange<EpisodeItem>[] = this.ranges();
    return ranges[sel - 1].items;
  }

  private rangeOptions(): RangeOption[] {
    const eps: EpisodeItem[] = this.eps();
    const ranges: EpisodeRange<EpisodeItem>[] = this.ranges();
    const out: RangeOption[] = [{ value: 0, text: '全部（共 ' + eps.length.toString() + ' 集）' }];
    for (let i: number = 0; i < ranges.length; i++) {
      out.push({ value: i + 1, text: '第 ' + ranges[i].label + ' 集' });
    }
    return out;
  }

  private currentRangeLabel(): string {
    const opts: RangeOption[] = this.rangeOptions();
    const sel: number = this.selRange();
    for (let i: number = 0; i < opts.length; i++) {
      if (opts[i].value === sel) {
        return opts[i].text;
      }
    }
    return opts[0].text;
  }

  private resumeNote(): string {
    const lp: LastPlayed | null = this.lastPlayed();
    if (lp !== null) {
      return '上次看到第 ' + lp.no.toString() + ' 集' +
        (lp.posSec > 0 ? ' · ' + kpFmtDur(lp.posSec) : '');
    }
    const n: number = this.eps().length;
    return n > 0 ? '共 ' + n.toString() + ' 集，点一下就开始' : '';
  }

  private ctaText(): string {
    if (this.targetEp() === null) {
      return '暂时不能看';
    }
    const note: string = this.resumeNote();
    if (note.length > 0) {
      return note;
    }
    return this.canResume() ? '继续看' : '开始看';
  }

  private canPlayEp(ep: EpisodeItem): boolean {
    return ep.file.length > 0 && ep.playable && this.gateAllow(ep);
  }

  private play(ep: EpisodeItem | null): void {
    if (ep === null) {
      return;
    }
    if (!this.canPlayEp(ep)) {
      kpToast('这一集暂时还不能看');
      return;
    }
    this.onSelectRange(this.selRange());
    if (this.dailyLocked || this.remainDailySec <= 0) {
      this.onEnd('daily');
    } else {
      this.onPlay(ep.id);
    }
  }

  private pickEp(ep: EpisodeItem): void {
    this.play(ep);
  }

  private flagOf(ep: EpisodeItem): string {
    const lp: LastPlayed | null = this.lastPlayed();
    if (lp !== null && lp.episodeId === ep.id) {
      return '上次看到';
    }
    if (isProgressCompleted(getWatchProgress(ep.id))) {
      return '已看完';
    }
    return '';
  }

  private quickRows(): EpisodeItem[][] {
    const list: EpisodeItem[] = this.listEps();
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

  private descOverflow(): boolean {
    const text: string = this.desc();
    if (this.isCompact()) {
      const w: number = this.winWidth - 36;
      const perLine: number = Math.max(4, Math.floor(w / 13.5));
      return text.length > perLine * 2;
    }
    return text.length > 52;
  }

  private descMaxW(compact: boolean): number {
    if (compact) {
      const inner: number = this.winWidth - 36;
      return this.descOverflow() ? inner - 40 : inner;
    }
    return this.descOverflow() ? 500 : 552;
  }

  private epCover(ep: EpisodeItem): string {
    const ec: string = ep.cover ?? '';
    return ec.length > 0 ? ec : this.collection.cover;
  }

  // ---------- 构建块 ----------

  @Builder
  Top(compact: boolean) {
    if (this.missing() || !this.visible()) {
      KpSubTop({
        compact: compact,
        eyebrow: '合集详情',
        title: this.missing() ? '找不到这个合集' : '这个合集暂时不能看',
        showParent: true,
        showStar: false,
        onBack: () => {
          this.onBack();
        },
        onOpenParent: () => {
          this.onOpenParent();
        }
      })
    } else {
      KpSubTop({
        compact: compact,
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
          const was: boolean = this.isFavorite();
          this.onToggleFavorite(this.collection.id);
          kpToast(was ? '已取消收藏' : '已收藏到「我的收藏」');
        }
      })
    }
  }

  @Builder
  Pill(text: string, compact: boolean) {
    Row() {
      Text(text)
        .fontSize(compact ? 11.5 : 18).fontWeight(800).fontColor('#556B52').maxLines(1)
    }
    .height(compact ? 28 : 42)
    .padding({ left: compact ? 10 : 18, right: compact ? 10 : 18 })
    .borderRadius(999).backgroundColor('#F2F6EC')
  }

  @Builder
  ColLeft(compact: boolean) {
    Column() {
      // 大封面 + 角标
      Stack({ alignContent: Alignment.TopStart }) {
        KpCover({
          serverBase: this.serverBase,
          cover: this.collection.cover,
          artKey: this.meta().art
        })
        Row() {
          Text('共 ' + this.eps().length.toString() + ' 集 · ' + paceLabel(this.collection.pace))
            .fontSize(compact ? 11.5 : 18).fontWeight(900).fontColor(KP_INK_STRONG).maxLines(1)
        }
        .height(compact ? 28 : 40)
        .padding({ left: compact ? 10 : 16, right: compact ? 10 : 16 })
        .borderRadius(999).backgroundColor('#EDFFFCF4')
        .position({ x: compact ? 12 : 22, y: compact ? 12 : 22 })
      }
      .width('100%').height(compact ? 186 : 340)
      .borderRadius(compact ? 26 : 40).clip(true)
      .backgroundColor(this.meta().soft)
      .shadow({
        radius: compact ? 5 : 10,
        color: '#1F785028',
        offsetX: 0,
        offsetY: compact ? 3 : 6
      })

      // 简介（两行截断 + 展开/收起）
      Column() {
        if (this.descOpen) {
          Column() {
            Text(this.desc())
              .width('100%')
              .fontSize(compact ? 13.5 : 21).fontWeight(700).fontColor(KP_INK_SOFT)
              .lineHeight(compact ? 20.9 : 32.55)
          }
          .width('100%')
          .padding({ left: compact ? 2 : 4, right: compact ? 2 : 4 })
          .alignItems(HorizontalAlign.Start)

          if (this.descOverflow()) {
            Row() {
              Text('收起')
                .fontSize(compact ? 12 : 19).fontWeight(900).fontColor('#DD6A45')
                .decoration({ type: TextDecorationType.Underline, color: '#DD6A45' })
                .onClick(() => {
                  this.descOpen = false;
                })
            }
            .padding({ left: compact ? 8 : 14, top: 2 })
          }
        } else {
          Row() {
            Text(this.desc())
              .fontSize(compact ? 13.5 : 21).fontWeight(700).fontColor(KP_INK_SOFT)
              .lineHeight(compact ? 20.9 : 32.55)
              .maxLines(2).textOverflow({ overflow: TextOverflow.Ellipsis })
              .constraintSize({ maxWidth: this.descMaxW(compact) })
            if (this.descOverflow()) {
              Text('展开')
                .fontSize(compact ? 12 : 19).fontWeight(900).fontColor('#DD6A45')
                .decoration({ type: TextDecorationType.Underline, color: '#DD6A45' })
                .margin({ left: compact ? 4 : 6 })
                .onClick(() => {
                  this.descOpen = true;
                })
            }
          }
          .width('100%')
          .padding({ left: compact ? 2 : 4, right: compact ? 2 : 4 })
          .alignItems(VerticalAlign.Bottom)
        }
      }
      .width('100%')
      .margin({ top: compact ? 10 : 18 })

      // 信息胶囊
      Row({ space: compact ? 6 : 10 }) {
        this.Pill(this.meta().name, compact)
        this.Pill('共 ' + this.eps().length.toString() + ' 集', compact)
        this.Pill(fmtLong(this.totalSec()), compact)
      }
      .width('100%')
      .padding({ left: compact ? 0 : 2, right: compact ? 0 : 2 })
      .margin({ top: compact ? 9 : 12 })
      .alignItems(VerticalAlign.Center)

      // 主 CTA
      Row() {
        KpCta({
          text: this.ctaText(),
          compact: compact,
          fontSize: compact ? 18 : 27,
          showPlay: true,
          fillWidth: true,
          ctaEnabled: this.targetEp() !== null,
          onTap: () => {
            this.play(this.targetEp());
          }
        })
      }
      .width('100%')
      .margin({ top: compact ? 12 : 18 })
    }
    .width('100%')
  }

  @Builder
  RangeHead(compact: boolean) {
    Row() {
      Text('也可以挑一个故事')
        .fontSize(compact ? 18 : 28).fontWeight(900).fontColor(KP_INK_STRONG)
        .letterSpacing(-0.2).maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        .layoutWeight(1)
      Row() {
        Text(this.currentRangeLabel())
          .fontSize(compact ? 12.5 : 18).fontWeight(900).fontColor(KP_INK_STRONG)
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
          .constraintSize({ maxWidth: compact ? 130 : 210 })
        Row() {
          KpIcon({ kind: 'arrowDown', iconColor: '#7B6A3F', iconSize: compact ? 10 : 14 })
        }
        .margin({ left: compact ? 6 : 10 })
      }
      .height(compact ? 34 : 46)
      .padding({ left: compact ? 13 : 20, right: compact ? 10 : 16 })
      .alignItems(VerticalAlign.Center)
      .borderRadius(999).clip(true)
      .backgroundColor(this.menuOpen ? '#FFFDF7' : '#FFF8EC')
      .shadow({ radius: compact ? 3 : 4, color: '#1A785028', offsetX: 0, offsetY: 2 })
      .margin({ left: 8 })
      .onClick(() => {
        this.menuOpen = !this.menuOpen;
      })
    }
    .width('100%')
    .padding({
      left: compact ? 2 : 6,
      right: compact ? 2 : 6,
      top: compact ? 2 : 4,
      bottom: compact ? 10 : 12
    })
    .alignItems(VerticalAlign.Center)
  }

  @Builder
  RangeMenu(compact: boolean) {
    Column({ space: compact ? 2 : 4 }) {
      ForEach(this.rangeOptions(), (opt: RangeOption) => {
        Row() {
          Text(opt.text)
            .fontSize(compact ? 12 : 17)
            .fontWeight(opt.value === this.selRange() ? 900 : 800)
            .fontColor(opt.value === this.selRange() ? '#6E3415' : KP_INK_SOFT)
            .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
            .layoutWeight(1)
          Stack({ alignContent: Alignment.Center }) {
            if (opt.value === this.selRange()) {
              KpIcon({ kind: 'check', iconColor: '#FFF9F0', iconSize: compact ? 9 : 12 })
            }
          }
          .width(compact ? 15 : 22).height(compact ? 15 : 22)
          .borderRadius(999)
          .backgroundColor(opt.value === this.selRange() ? '#FF9A6E' : '#00000000')
        }
        .width('100%')
        .constraintSize({ minHeight: compact ? 32 : 46 })
        .padding({ left: compact ? 10 : 16, right: compact ? 8 : 12 })
        .alignItems(VerticalAlign.Center)
        .borderRadius(compact ? 10 : 16).clip(true)
        .linearGradient({
          angle: 180,
          colors: opt.value === this.selRange()
            ? [['#FFE9D2', 0.0], ['#FFD7B4', 1.0]]
            : [['#00000000', 0.0], ['#00000000', 1.0]]
        })
        .onClick(() => {
          this.menuOpen = false;
          this.onSelectRange(opt.value);
        })
      }, (opt: RangeOption) => opt.value.toString() + '-' + this.selRange().toString())
    }
    .constraintSize({ minWidth: compact ? 170 : 240, maxWidth: compact ? 200 : 340 })
    .padding(compact ? 5 : 8)
    .borderRadius(compact ? 15 : 24).clip(true)
    .linearGradient({ angle: 180, colors: [['#FFFDF8', 0.0], ['#FFF7EA', 1.0]] })
    .shadow({ radius: 12, color: '#33785028', offsetX: 0, offsetY: 4 })
    .onClick(() => {
    })
  }

  @Builder
  QuickCard(ep: EpisodeItem, compact: boolean) {
    Column() {
      Stack({ alignContent: Alignment.TopStart }) {
        KpCover({
          serverBase: this.serverBase,
          cover: this.epCover(ep),
          artKey: this.meta().art
        })
        Row() {
          Text('第 ' + ep.no.toString() + ' 集')
            .fontSize(compact ? 10 : 15).fontWeight(900).fontColor(KP_INK_STRONG).maxLines(1)
        }
        .height(compact ? 22 : 30)
        .padding({ left: compact ? 7 : 11, right: compact ? 7 : 11 })
        .borderRadius(999).backgroundColor('#F0FFFCF4')
        .position({ x: compact ? 6 : 10, y: compact ? 6 : 10 })
        if (this.flagOf(ep).length > 0) {
          Stack({ alignContent: Alignment.TopEnd }) {
            Row() {
              Text(this.flagOf(ep))
                .fontSize(compact ? 10 : 14).fontWeight(800).fontColor('#FFF6E8').maxLines(1)
            }
            .height(compact ? 22 : 30)
            .padding({ left: compact ? 7 : 11, right: compact ? 7 : 11 })
            .borderRadius(999).backgroundColor('#CC4C3018')
            .margin({ top: compact ? 6 : 10, right: compact ? 6 : 10 })
          }
          .width('100%').height('100%')
        }
      }
      .width('100%').height(compact ? 94 : 142)
      .borderRadius(compact ? 14 : 20).clip(true)
      .backgroundColor(this.meta().soft)

      Text(ep.title)
        .fontSize(compact ? 13.5 : 20).fontWeight(900).fontColor(KP_INK_STRONG)
        .lineHeight(compact ? 17.5 : 26)
        .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        .padding({ left: compact ? 4 : 6, right: compact ? 4 : 6 })
        .margin({ top: compact ? 6 : 10 })

      Text(kpFmtDur(ep.duration))
        .fontSize(compact ? 11 : 15).fontWeight(700).fontColor(KP_INK_MUTED)
        .padding({ left: compact ? 4 : 6, right: compact ? 4 : 6 })
        .margin({ top: compact ? 3 : 4 })
    }
    .width('100%')
    .padding({ left: 8, right: 8, top: 8, bottom: 10 })
    .alignItems(HorizontalAlign.Start)
    .borderRadius(compact ? 20 : 28).clip(true)
    .backgroundColor('#FFFDF7')
    .shadow({ radius: 6, color: '#1F785028', offsetX: 0, offsetY: 3 })
    .onClick(() => {
      this.pickEp(ep);
    })
  }

  @Builder
  QuickGrid(compact: boolean) {
    Column({ space: compact ? 10 : 18 }) {
      ForEach(this.quickRows(), (row: EpisodeItem[], ridx: number) => {
        Row({ space: compact ? 10 : 18 }) {
          ForEach(row, (ep: EpisodeItem) => {
            Column() {
              this.QuickCard(ep, compact)
            }
            .layoutWeight(1)
          }, (ep: EpisodeItem) => ep.id + '-' + this.progressRevision.toString() + '-' + this.flagOf(ep))
          if (row.length < 2) {
            Column() {
            }
            .layoutWeight(1)
          }
        }
        .width('100%').alignItems(VerticalAlign.Top)
      }, (row: EpisodeItem[], ridx: number) => ridx.toString() + '-' + row[0].id + '-' + this.progressRevision.toString())
    }
    .width('100%')
  }

  @Builder
  EmptyBody(compact: boolean) {
    Stack({ alignContent: Alignment.Center }) {
      Column() {
        Stack({ alignContent: Alignment.Center }) {
          Image($r('app.media.kid_star'))
            .width(compact ? 86 : 132).height(compact ? 86 : 132)
            .objectFit(ImageFit.Cover)
            .borderRadius(compact ? 24 : 36).clip(true)
        }
        .width(compact ? 116 : 168).height(compact ? 116 : 168)
        .borderRadius(compact ? 36 : 54).backgroundColor('#FFF3D6')

        Text(this.missing() ? '这个合集不见了' : '现在还不能看哦')
          .fontSize(compact ? 22 : 36).fontWeight(900).fontColor(KP_INK_STRONG)
          .textAlign(TextAlign.Center).margin({ top: compact ? 14 : 22 })
        Text(this.missing()
          ? '可能已被删除或链接有误，回到首页挑一个别的故事吧。'
          : '请家长在设置里看看生日与慢节奏选项，或者回首页挑一个故事。')
          .fontSize(compact ? 13.5 : 21).fontWeight(700).fontColor(KP_INK_SOFT)
          .lineHeight(compact ? 21.6 : 31.5).textAlign(TextAlign.Center)
          .constraintSize({ maxWidth: compact ? 280 : 580 })
          .margin({ top: compact ? 8 : 10 })
        Row() {
          KpCta({
            text: '返回首页',
            compact: compact,
            onTap: () => {
              this.onBack();
            }
          })
        }
        .margin({ top: compact ? 18 : 24 })
      }
      .padding({
        left: compact ? 24 : 40,
        right: compact ? 24 : 40,
        top: compact ? 24 : 40,
        bottom: compact ? 24 : 40
      })
      .alignItems(HorizontalAlign.Center)
    }
    .width('100%').height('100%')
  }

  @Builder
  Panel(compact: boolean) {
    Stack({ alignContent: Alignment.TopStart }) {
      if (this.missing() || !this.visible()) {
        this.EmptyBody(compact)
      } else if (compact) {
        Column({ space: 12 }) {
          this.ColLeft(true)
          Stack({ alignContent: Alignment.TopStart }) {
            Column() {
              this.RangeHead(true)
              Scroll() {
                Column() {
                  this.QuickGrid(true)
                }
                .width('100%').padding({ bottom: 24 })
              }
              .width('100%').layoutWeight(1).scrollBar(BarState.Off)
            }
            .width('100%').height('100%')

            if (this.menuOpen) {
              Row()
                .width('100%').height('100%')
                .onClick(() => {
                  this.menuOpen = false;
                })
              Stack({ alignContent: Alignment.TopEnd }) {
                Column() {
                  this.RangeMenu(true)
                }
                .margin({ top: 42, right: 2 })
              }
              .width('100%').height('100%')
            }
          }
          .width('100%').layoutWeight(1)
        }
        .width('100%').height('100%')
        .padding({ left: 16, right: 16, top: 14, bottom: 12 })
      } else {
        Row({ space: 38 }) {
          Column() {
            this.ColLeft(false)
          }
          .width(560)

          Column() {
            this.RangeHead(false)
            Scroll() {
              Column() {
                this.QuickGrid(false)
              }
              .width('100%').padding({ bottom: 22 })
            }
            .width('100%').layoutWeight(1).scrollBar(BarState.Off)
          }
          .layoutWeight(1).height('100%')
        }
        .width('100%').height('100%')
        .padding({ left: 44, right: 44, top: 30, bottom: 34 })
        .alignItems(VerticalAlign.Top)

        if (this.menuOpen) {
          Row()
            .width('100%').height('100%')
            .onClick(() => {
              this.menuOpen = false;
            })
          Stack({ alignContent: Alignment.TopEnd }) {
            Column() {
              this.RangeMenu(false)
            }
            .margin({ top: 90, right: 50 })
          }
          .width('100%').height('100%')
        }
      }
    }
    .width('100%').layoutWeight(1)
    .borderRadius({ topLeft: compact ? 28 : 48, topRight: compact ? 28 : 48 }).clip(true)
    .linearGradient({ angle: 180, colors: [['#FFFCF5', 0.0], ['#FFF9F0', 1.0]] })
  }

  build() {
    if (this.dailyLocked) {
      Row()
        .width('100%').height('100%')
        .backgroundColor(KP_PAPER)
    } else {
      KpRoot() {
        if (this.isCompact()) {
          Stack({ alignContent: Alignment.TopStart }) {
            KpSubSky({ compact: true })
            Column() {
              this.Top(true)
              this.Panel(true)
            }
            .width('100%').height('100%')
          }
          .width('100%').height('100%')
        } else {
          Stack({ alignContent: Alignment.TopStart }) {
            KpSubSky({ compact: false })
            Column() {
              this.Top(false)
              this.Panel(false)
            }
            .width(1536).height(1024)
          }
          .width(1536).height(1024)
        }
      }
    }
  }
}
