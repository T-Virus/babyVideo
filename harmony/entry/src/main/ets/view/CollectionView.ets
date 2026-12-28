import { CollectionItem, EpisodeItem, SettingsProfile, emptySettings } from '../common/Models';
import { fmtClock, fmtDuration, visibleCollection, visibleEpisode, zoneColor } from '../common/Core';
import { CATEGORIES, CategoryItem } from '../common/Categories';
import {
  collectionResume,
  getWatchProgress,
  isProgressCompleted,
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
// 合集详情：紧凑合集信息 + 本机「继续观看」入口 + 内部滚动的紧凑选集列表
// 与 Web / Android 端保持一致，合集信息占比小，宝宝一眼找到上次看到哪里
// ============================================================

@Component
export struct CollectionView {
  @StorageProp('winWidth') winWidth: number = 360;
  @Prop serverBase: string = '';
  @Prop collection: CollectionItem = {
    id: '', title: '', desc: '', cat: [], zones: [], minAge: 0, maxAge: 0, pace: '慢',
    orientation: 'landscape', cover: '', emoji: '🎬', from: '#FFF3E4', to: '#D9EBFF', source: '', playable: false
  };
  @Prop allEpisodes: EpisodeItem[] = [];
  @Prop settings: SettingsProfile = emptySettings();
  @Prop dailyLocked: boolean = false;
  @Prop remainDailySec: number = 0;
  onBack: () => void = () => {};
  onPlay: (episodeId: string) => void = () => {};
  onEnd: (type: string) => void = () => {};

  private cls(): ScreenClass {
    return screenClassOf(this.winWidth);
  }

  private episodes(): EpisodeItem[] {
    const out: EpisodeItem[] = [];
    for (let i = 0; i < this.allEpisodes.length; i++) {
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
    for (let i = 0; i < eps.length; i++) {
      total += eps[i].duration;
    }
    return total;
  }

  private visible(): boolean {
    return visibleCollection(this.collection, this.settings.age, this.settings.zone, this.settings.paceOnly);
  }

  private episodePlayable(ep: EpisodeItem): boolean {
    return visibleEpisode(ep, this.collection, this.settings.age, this.settings.zone, this.settings.paceOnly);
  }

  /** 当前年龄 / 分区 / 节奏过滤后仍可看的分集（续播候选只从这里挑） */
  private visibleEpisodes(): EpisodeItem[] {
    const eps: EpisodeItem[] = this.episodes();
    const out: EpisodeItem[] = [];
    for (let i = 0; i < eps.length; i++) {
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
    for (let i = 0; i < eps.length; i++) {
      if (eps[i].id === r.episodeId) {
        return eps[i];
      }
    }
    return null;
  }

  private resumeLabel(): string {
    const r: ResumeTarget | null = this.resumeTarget();
    if (r === null) {
      return '开始观看';
    }
    if (r.reason === 'continue') {
      return '继续观看';
    }
    if (r.reason === 'next') {
      return '接着看下一集';
    }
    if (r.reason === 'rewatch') {
      return '再看一遍';
    }
    return '开始观看';
  }

  private resumeSub(): string {
    const r: ResumeTarget | null = this.resumeTarget();
    if (r === null) {
      return '从第一集开始看吧';
    }
    if (r.reason === 'continue' && r.posSec > 0) {
      return '上次看到 ' + fmtClock(r.posSec);
    }
    if (r.reason === 'continue') {
      return '从头开始看这一集';
    }
    if (r.reason === 'next') {
      return '上一集已看完，从这一集开始';
    }
    if (r.reason === 'rewatch') {
      return '这个合集已全部看完啦';
    }
    return '从第一集开始看吧';
  }

  private resumePct(): number {
    const r: ResumeTarget | null = this.resumeTarget();
    if (r === null) {
      return 0;
    }
    const saved = getWatchProgress(r.episodeId);
    if (saved === null || saved.durationSec <= 0) {
      return 0;
    }
    return Math.round(saved.posSec * 100 / saved.durationSec);
  }

  private catNames(): string[] {
    const names: string[] = [];
    for (let i = 0; i < this.collection.cat.length; i++) {
      const cid: string = this.collection.cat[i];
      for (let j = 0; j < CATEGORIES.length; j++) {
        const cat: CategoryItem = CATEGORIES[j];
        if (cat.id === cid) {
          names.push(cat.name);
        }
      }
    }
    return names;
  }

  private soft(color: string): string {
    if (color.length === 7 && color.startsWith('#')) {
      return '#24' + color.substring(1);
    }
    return COLOR_FIELD;
  }

  private epOrientation(ep: EpisodeItem): string {
    return ep.orientation !== undefined && ep.orientation.length > 0 ? ep.orientation : this.collection.orientation;
  }

  private epCoverWidth(ep: EpisodeItem): number {
    return this.epOrientation(ep) === 'portrait' ? 46 : 78;
  }

  @Builder
  TagChip(text: string, color: string) {
    Text(text)
      .fontSize(12).fontWeight(600).fontColor(color)
      .backgroundColor(this.soft(color)).borderRadius(10)
      .padding({ left: 8, right: 8, top: 3, bottom: 3 })
  }

  @Builder
  CompactInfo() {
    Row() {
      Stack({ alignContent: Alignment.Center }) {
        CoverTile({
          serverBase: this.serverBase,
          cover: this.collection.cover,
          emoji: this.collection.emoji,
          from: this.collection.from,
          to: this.collection.to,
          orientation: this.collection.orientation,
          emojiSize: 28,
          radius: 14
        })
      }
      .width(this.collection.orientation === 'portrait' ? 54 : 104)

      Column() {
        Text(this.collection.title)
          .fontSize(20).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis }).width('100%')
        Text(this.collection.desc.length > 0 ? this.collection.desc : '适合宝宝的动画合集')
          .fontSize(14).fontColor(COLOR_SUB).lineHeight(20)
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
          .width('100%').margin({ top: 3 })
        Scroll() {
          Row({ space: 6 }) {
            ForEach(this.catNames(), (name: string) => {
              this.TagChip(name, COLOR_PRIMARY_DEEP)
            }, (name: string) => name)
            ForEach(this.collection.zones, (z: string) => {
              this.TagChip(z + '档', zoneColor(z))
            }, (z: string) => z)
            if (this.collection.pace !== '正常') {
              this.TagChip(this.collection.pace + '节奏', '#8A5A00')
            }
            this.TagChip(
              '共 ' + this.episodes().length.toString() + ' 集' +
                (this.totalSec() > 0 ? ' · ' + fmtDuration(this.totalSec()) : ''),
              COLOR_SUB
            )
          }
        }
        .scrollable(ScrollDirection.Horizontal)
        .scrollBar(BarState.Off)
        .width('100%').margin({ top: 6 })
      }
      .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 12 })
    }
    .width('100%').padding(10)
    .backgroundColor(COLOR_CARD).borderRadius(22)
    .alignItems(VerticalAlign.Center)
    .shadow({ radius: 12, color: '#0F263238', offsetX: 0, offsetY: 4 })
  }

  @Builder
  ResumeCard() {
    Row() {
      Stack({ alignContent: Alignment.Center }) {
        CoverTile({
          serverBase: this.serverBase,
          cover: this.resumeEpisode()!.cover !== undefined && this.resumeEpisode()!.cover!.length > 0
            ? this.resumeEpisode()!.cover! : this.collection.cover,
          emoji: this.resumeEpisode()!.emoji !== undefined && this.resumeEpisode()!.emoji!.length > 0
            ? this.resumeEpisode()!.emoji! : this.collection.emoji,
          from: this.resumeEpisode()!.from !== undefined ? this.resumeEpisode()!.from! : this.collection.from,
          to: this.resumeEpisode()!.to !== undefined ? this.resumeEpisode()!.to! : this.collection.to,
          orientation: this.epOrientation(this.resumeEpisode()!),
          emojiSize: 22,
          radius: 12
        })
      }
      .width(this.epOrientation(this.resumeEpisode()!) === 'portrait' ? 44 : 82)

      Column() {
        Text('⏱ ' + this.resumeLabel())
          .fontSize(12).fontWeight(FontWeight.Bold).fontColor(COLOR_PRIMARY_DEEP)
        Text('第 ' + this.resumeEpisode()!.no.toString() + ' 集 · ' + this.resumeEpisode()!.title)
          .fontSize(16).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis }).width('100%')
        Text(this.resumeSub())
          .fontSize(13).fontWeight(600).fontColor(COLOR_SUB)
        if (this.resumePct() > 0) {
          Row() {
            Row()
              .width(this.resumePct() + '%').height(6)
              .backgroundColor(COLOR_PRIMARY).borderRadius(3)
          }
          .width('100%').height(6).backgroundColor(COLOR_CARD).borderRadius(3)
          .margin({ top: 5 })
        }
      }
      .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 12 })

      Row() {
        Text('▶').fontSize(20).fontWeight(FontWeight.Bold).fontColor(Color.White)
      }
      .width(46).height(46).justifyContent(FlexAlign.Center)
      .backgroundColor(COLOR_PRIMARY).borderRadius(23).margin({ left: 10 })
    }
    .width('100%').padding(10).borderRadius(22)
    .backgroundColor(COLOR_PRIMARY_SOFT)
    .border({ width: 2, color: COLOR_PRIMARY })
    .alignItems(VerticalAlign.Center)
    .margin({ top: 10 })
    .onClick(() => {
      if (this.dailyLocked || this.remainDailySec <= 0) {
        this.onEnd('daily');
      } else {
        const r: ResumeTarget | null = this.resumeTarget();
        if (r !== null) {
          this.onPlay(r.episodeId);
        }
      }
    })
  }

  private isDone(ep: EpisodeItem): boolean {
    return isProgressCompleted(getWatchProgress(ep.id));
  }

  private isInProgress(ep: EpisodeItem): boolean {
    const saved = getWatchProgress(ep.id);
    return saved !== null && !isProgressCompleted(saved) && saved.posSec >= RESUME_MIN_SEC;
  }

  private progressPct(ep: EpisodeItem): number {
    const saved = getWatchProgress(ep.id);
    if (saved === null || saved.durationSec <= 0) {
      return 0;
    }
    return Math.round(saved.posSec * 100 / saved.durationSec);
  }

  private progressText(ep: EpisodeItem): string {
    const saved = getWatchProgress(ep.id);
    if (saved !== null && this.isInProgress(ep)) {
      return '第 ' + ep.no.toString() + ' 集 · ' +
        (this.episodePlayable(ep) ? fmtDuration(ep.duration) : '还没有内容') +
        '  ·  上次看到 ' + fmtClock(saved.posSec);
    }
    return '第 ' + ep.no.toString() + ' 集 · ' +
      (this.episodePlayable(ep) ? fmtDuration(ep.duration) : '还没有内容') +
      (this.isDone(ep) ? '  ✓ 已看完' : '');
  }

  @Builder
  EpisodeRow(ep: EpisodeItem) {
    Row() {
      Stack({ alignContent: Alignment.BottomEnd }) {
        CoverTile({
          serverBase: this.serverBase,
          cover: ep.cover !== undefined && ep.cover.length > 0 ? ep.cover : this.collection.cover,
          emoji: ep.emoji !== undefined && ep.emoji.length > 0 ? ep.emoji : this.collection.emoji,
          from: ep.from !== undefined ? ep.from : this.collection.from,
          to: ep.to !== undefined ? ep.to : this.collection.to,
          orientation: this.epOrientation(ep),
          emojiSize: 22,
          radius: 12
        })
      }
      .width(this.epCoverWidth(ep))

      Column() {
        Text(ep.title)
          .fontSize(16).fontWeight(600).fontColor(COLOR_INK)
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        Text(this.progressText(ep))
          .fontSize(12).fontWeight(600)
          .fontColor(this.isInProgress(ep) ? COLOR_PRIMARY_DEEP : COLOR_SUB)
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis }).margin({ top: 3 })
        if (this.isInProgress(ep)) {
          Row() {
            Row()
              .width(this.progressPct(ep).toString() + '%').height(5)
              .backgroundColor(COLOR_PRIMARY).borderRadius(3)
          }
          .width('100%').height(5).backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(3)
          .margin({ top: 4 })
        }
      }
      .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 10 })

      Row() {
        Text(this.episodePlayable(ep) ? '▶' : '🔒')
          .fontSize(this.episodePlayable(ep) ? 18 : 16).fontWeight(FontWeight.Bold)
          .fontColor(this.episodePlayable(ep) ? Color.White : COLOR_MUTED)
      }
      .width(44).height(44).justifyContent(FlexAlign.Center)
      .backgroundColor(this.episodePlayable(ep) ? COLOR_PRIMARY : COLOR_FIELD).borderRadius(22)
    }
    .width('100%').padding(8).backgroundColor(COLOR_CARD).borderRadius(18)
    .border({ width: 2, color: COLOR_LINE })
    .opacity(this.episodePlayable(ep) ? 1 : 0.6)
    .alignItems(VerticalAlign.Center)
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
          // 顶部栏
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

            Column() {
              Text('合集详情').fontSize(13).fontWeight(600).fontColor(COLOR_MUTED)
              Text(this.collection.title.length > 0 ? this.collection.title : '合集')
                .fontSize(20).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
                .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
            }
            .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 12 })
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
              this.CompactInfo()

              if (this.resumeEpisode() !== null) {
                this.ResumeCard()
              }

              Row() {
                Text('选一集').fontSize(18).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
                Text('共 ' + this.episodes().length.toString() + ' 集 · 可拖动进度 / 自动下一集')
                  .fontSize(12).fontWeight(600).fontColor(COLOR_SUB)
              }
              .width('100%').alignItems(VerticalAlign.Bottom).margin({ top: 12, bottom: 8 })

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
                Scroll() {
                  Column({ space: 8 }) {
                    ForEach(this.episodes(), (ep: EpisodeItem) => {
                      this.EpisodeRow(ep)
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
