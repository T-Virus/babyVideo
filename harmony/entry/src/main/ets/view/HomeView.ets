import { CollectionItem, EpisodeItem, SettingsProfile, emptySettings } from '../common/Models';
import { ceilMinutes, evaluate, visibleCollection } from '../common/Core';
import {
  RecentProgressItem,
  isProgressCompleted,
  recentProgress
} from '../common/WatchProgress';
import {
  VCollectionCard,
  VEmptyState,
  chunkCollections,
  rowFillers
} from './KidUi';
import { CoverTile } from './Adaptive';
import {
  COLOR_BG,
  COLOR_CARD,
  COLOR_HINT_BG,
  COLOR_INK,
  COLOR_MUTED,
  COLOR_PRIMARY,
  COLOR_SUB,
  COLOR_YELLOW_SOFT
} from '../common/Theme';

// ============================================================
// 宝宝首页（V2 极简版）：
// 问候 + 家长锁 · 一行时长提示 · 接着看大卡 · 4 张精选大封面卡 ·
// 我喜欢的故事入口 · 看看更多动画。
// 不出现搜索框、筛选标签、统计面板；数据仍走 visibleCollection / evaluate / recentProgress。
// ============================================================

const WATCH_MIN_SEC: number = 3; // 与 WatchProgress.RESUME_MIN_SEC 一致

@Component
export struct HomeView {
  @StorageProp('winWidth') winWidth: number = 360;
  @Prop serverBase: string = '';
  @Prop collections: CollectionItem[] = [];
  @Prop episodes: EpisodeItem[] = [];
  @Prop settings: SettingsProfile = emptySettings();
  @Prop dailyUsedSec: number = 0;
  @Prop dailyLocked: boolean = false;
  @Prop remainDailySec: number = 0;
  @Prop favorites: string[] = [];
  @Prop progressRevision: number = 0;
  onOpenSettings: () => void = () => {};
  onOpenCategories: () => void = () => {};
  onOpenFavorites: () => void = () => {};
  onOpenCollection: (id: string) => void = () => {};
  onOpenPlayer: (eid: string) => void = () => {};
  onEnd: (type: string) => void = () => {};
  onRefresh: () => void = () => {};

  private pad(): number {
    return this.winWidth >= 640 ? 24 : 16;
  }

  private visibleCollections(): CollectionItem[] {
    const out: CollectionItem[] = [];
    for (let i: number = 0; i < this.collections.length; i++) {
      const c: CollectionItem = this.collections[i];
      if (visibleCollection(c, this.settings.age, this.settings.zone, this.settings.paceOnly)) {
        out.push(c);
      }
    }
    return out;
  }

  private episodesOf(cid: string): EpisodeItem[] {
    const out: EpisodeItem[] = [];
    for (let i: number = 0; i < this.episodes.length; i++) {
      if (this.episodes[i].collectionId === cid) {
        out.push(this.episodes[i]);
      }
    }
    return out;
  }

  private playableCount(cid: string): number {
    const eps: EpisodeItem[] = this.episodesOf(cid);
    let n: number = 0;
    for (let i: number = 0; i < eps.length; i++) {
      if (eps[i].playable && eps[i].file.length > 0) {
        n++;
      }
    }
    return n;
  }

  private recent(): RecentProgressItem[] {
    const vis: CollectionItem[] = this.visibleCollections();
    return recentProgress(this.episodes, vis, 8);
  }

  private collectionById(id: string): CollectionItem | null {
    for (let i: number = 0; i < this.collections.length; i++) {
      if (this.collections[i].id === id) {
        return this.collections[i];
      }
    }
    return null;
  }

  /** 接着看：最近观看里第一条「合集可见 + 未被闸门判为不可见」的记录 */
  private resumeItem(): RecentProgressItem | null {
    const list: RecentProgressItem[] = this.recent();
    for (let i: number = 0; i < list.length; i++) {
      const item: RecentProgressItem = list[i];
      const c: CollectionItem | null = this.collectionById(item.episode.collectionId);
      if (c === null) {
        continue;
      }
      if (!visibleCollection(c, this.settings.age, this.settings.zone, this.settings.paceOnly)) {
        continue;
      }
      const res: string = evaluate(
        item.episode, c, this.settings.age, this.settings.zone, this.settings.paceOnly,
        this.dailyUsedSec, this.settings.dailyLimitSec, 0, this.settings.onceLimitSec,
        this.dailyLocked, this.settings.blockExternalLinks === true
      );
      if (res !== 'NotVisible') {
        return item;
      }
    }
    return null;
  }

  private resumeCollection(): CollectionItem | null {
    const r: RecentProgressItem | null = this.resumeItem();
    if (r === null) {
      return null;
    }
    return this.collectionById(r.episode.collectionId);
  }

  /** 精选：有可播分集（含 0 集）的合集优先，最多 4 张 */
  private featured(): CollectionItem[] {
    const vis: CollectionItem[] = this.visibleCollections();
    const sorted: CollectionItem[] = vis.slice();
    sorted.sort((a: CollectionItem, b: CollectionItem) => {
      return this.playableCount(b.id) - this.playableCount(a.id);
    });
    return sorted.slice(0, 4);
  }

  private featuredRows(): CollectionItem[][] {
    return chunkCollections(this.featured(), 2);
  }

  private resumePct(item: RecentProgressItem): number {
    if (item.entry.durationSec <= 0) {
      return 0;
    }
    const raw: number = Math.round(item.entry.posSec * 100 / item.entry.durationSec);
    if (raw < 0) {
      return 0;
    }
    return raw > 100 ? 100 : raw;
  }

  private resumeDetail(item: RecentProgressItem): string {
    if (isProgressCompleted(item.entry)) {
      return '已经看完啦';
    }
    if (item.entry.posSec < WATCH_MIN_SEC) {
      return '上次看到第 ' + item.episode.no.toString() + ' 集';
    }
    return '第 ' + item.episode.no.toString() + ' 集 · 看到 ' + this.resumePct(item).toString() + '% 啦';
  }

  private openCollection(cid: string): void {
    if (this.dailyLocked) {
      this.onEnd('daily');
    } else {
      this.onOpenCollection(cid);
    }
  }

  private openResumeEpisode(eid: string): void {
    if (this.dailyLocked) {
      this.onEnd('daily');
    } else {
      this.onOpenPlayer(eid);
    }
  }

  @Builder
  Header() {
    Row() {
      Row() {
        Text('🐣').fontSize(26)
      }
      .width(48).height(48).justifyContent(FlexAlign.Center)
      .backgroundColor(COLOR_YELLOW_SOFT).borderRadius(24)

      Column() {
        Text('今天也有新发现')
          .fontSize(12).fontWeight(600).fontColor(COLOR_SUB)
        Text('嗨，宝贝！')
          .fontSize(24).fontWeight(FontWeight.ExtraBold).fontColor(COLOR_INK)
          .margin({ top: 1 })
      }
      .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 10 })

      Column() {
        Text('🔒').fontSize(17)
        Text('家长').fontSize(10).fontWeight(FontWeight.Bold).fontColor(COLOR_SUB).margin({ top: 1 })
      }
      .width(56).height(56).justifyContent(FlexAlign.Center)
      .backgroundColor(COLOR_HINT_BG).borderRadius(20)
      .onClick(() => {
        this.onOpenSettings();
      })
    }
    .width('100%').alignItems(VerticalAlign.Center).margin({ top: 18 })
  }

  @Builder
  TimeHint() {
    Row() {
      Text(this.dailyLocked ? '🌙' : '☀️').fontSize(18)
      Text(this.dailyLocked
        ? '今天的动画时间用完啦，明天再来吧'
        : '今天还有 ' + ceilMinutes(this.remainDailySec).toString() + ' 分钟动画时间')
        .fontSize(15).fontWeight(FontWeight.Bold).fontColor(COLOR_SUB)
        .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        .layoutWeight(1).margin({ left: 8 })
    }
    .width('100%').constraintSize({ minHeight: 44 })
    .padding({ left: 14, right: 14, top: 8, bottom: 8 })
    .backgroundColor(COLOR_HINT_BG).borderRadius(16)
    .alignItems(VerticalAlign.Center).margin({ top: 12 })
  }

  @Builder
  ResumeCard(item: RecentProgressItem, col: CollectionItem) {
    Row() {
      Stack({ alignContent: Alignment.Center }) {
        CoverTile({
          serverBase: this.serverBase,
          cover: col.cover,
          emoji: col.emoji,
          from: col.from,
          to: col.to,
          orientation: col.orientation,
          emojiSize: 38,
          radius: 18,
          fixedHeight: 111
        })
        Row() {
          Text('▶').fontSize(16).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
        }
        .width(40).height(40).justifyContent(FlexAlign.Center)
        .backgroundColor('#E6FFFFFF').borderRadius(20)
      }
      .width(104).height(111)

      Column() {
        Text('继续上次的故事')
          .fontSize(12).fontWeight(FontWeight.Bold).fontColor(COLOR_SUB)
        Text(col.title)
          .fontSize(20).fontWeight(FontWeight.ExtraBold).fontColor(COLOR_INK)
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
          .margin({ top: 2 })
        Text(this.resumeDetail(item))
          .fontSize(13).fontWeight(FontWeight.Bold).fontColor(COLOR_SUB)
          .maxLines(1).margin({ top: 2 })
        if (!isProgressCompleted(item.entry) && this.resumePct(item) > 0) {
          Stack({ alignContent: Alignment.Start }) {
            Row() {
            }
            .width('100%').height(5).borderRadius(3).backgroundColor('#33FFFFFF')
            Row() {
            }
            .width(this.resumePct(item).toString() + '%').height(5).borderRadius(3)
            .backgroundColor(COLOR_PRIMARY)
          }
          .width('100%').margin({ top: 8 })
        }
        Row() {
          Text('▶').fontSize(11).fontWeight(FontWeight.Bold).fontColor('#B4714F')
          Text(isProgressCompleted(item.entry) ? '再看一遍' : '继续看')
            .fontSize(13).fontWeight(FontWeight.ExtraBold).fontColor(COLOR_INK)
            .margin({ left: 5 })
        }
        .height(36).padding({ left: 12, right: 12 })
        .backgroundColor('#CCFFFFFF').borderRadius(999)
        .alignItems(VerticalAlign.Center).margin({ top: 8 })
      }
      .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 12 })
    }
    .width('100%').constraintSize({ minHeight: 135 })
    .padding(12)
    .backgroundColor('#EEF4EA').borderRadius(24)
    .shadow({ radius: 10, color: '#14434E41', offsetX: 0, offsetY: 4 })
    .alignItems(VerticalAlign.Center)
    .onClick(() => {
      this.openResumeEpisode(item.episode.id);
    })
  }

  @Builder
  FeaturedGrid(rows: CollectionItem[][]) {
    Column({ space: 14 }) {
      ForEach(rows, (row: CollectionItem[], idx: number) => {
        Row({ space: 12 }) {
          ForEach(row, (c: CollectionItem) => {
            Column() {
              VCollectionCard({
                serverBase: this.serverBase,
                collection: c,
                count: this.playableCount(c.id),
                locked: this.dailyLocked,
                coverHeight: 168,
                onTap: () => {
                  this.openCollection(c.id);
                }
              })
            }
            .layoutWeight(1)
          }, (c: CollectionItem) => c.id)
          ForEach(rowFillers(row.length, 2), (s: number, i: number) => {
            Column() {
            }
            .layoutWeight(1)
          }, (s: number, i: number) => i.toString())
        }
        .width('100%').alignItems(VerticalAlign.Top)
      }, (row: CollectionItem[], idx: number) => this.rowKey(row, idx))
    }
    .width('100%')
  }

  private rowKey(row: CollectionItem[], idx: number): string {
    return idx.toString() + '-' + row[0].id;
  }

  build() {
    Column() {
      Scroll() {
        Column() {
          this.Header()
          this.TimeHint()

          if (this.collections.length === 0) {
            Column() {
              VEmptyState({
                icon: '📭',
                title: '还没有可看的动画',
                desc: '请前往管理后台新建合集、添加分集并上传视频，添加完成后这里会自动显示。',
                action: '↻ 刷新内容',
                onAction: () => {
                  this.onRefresh();
                }
              })
            }
            .margin({ top: 20 })
          } else if (this.featured().length === 0) {
            Column() {
              VEmptyState({
                icon: '☁️',
                title: '今天没有适合的动画',
                desc: '宝宝的年龄分区里暂时没有可播放的故事，晚点再来看看吧。',
                action: '↻ 刷新内容',
                onAction: () => {
                  this.onRefresh();
                }
              })
            }
            .margin({ top: 20 })
          } else {
            if (this.resumeItem() !== null && this.resumeCollection() !== null) {
              Column() {
                Row() {
                  Text('接着看吧')
                    .fontSize(19).fontWeight(FontWeight.ExtraBold).fontColor(COLOR_INK)
                    .layoutWeight(1)
                  Text('上次看到这里').fontSize(13).fontWeight(600).fontColor(COLOR_MUTED)
                }
                .width('100%').alignItems(VerticalAlign.Center)
                .margin({ top: 16, bottom: 8 })
                this.ResumeCard(this.resumeItem() as RecentProgressItem, this.resumeCollection() as CollectionItem)
              }
              .width('100%')
            }

            Row() {
              Text('挑一个喜欢的')
                .fontSize(19).fontWeight(FontWeight.ExtraBold).fontColor(COLOR_INK)
                .layoutWeight(1)
              Row() {
                Text('★').fontSize(15).fontColor('#B8862B')
                Text('我喜欢的故事')
                  .fontSize(14).fontWeight(FontWeight.ExtraBold).fontColor(COLOR_INK)
                  .margin({ left: 6 })
              }
              .height(56).padding({ left: 14, right: 14 })
              .backgroundColor('#FFF3D6').borderRadius(999)
              .alignItems(VerticalAlign.Center)
              .onClick(() => {
                this.onOpenFavorites();
              })
            }
            .width('100%').alignItems(VerticalAlign.Center).margin({ top: 18 })

            Column() {
              this.FeaturedGrid(this.featuredRows())
            }
            .width('100%').margin({ top: 10 })

            Column() {
              Button('看看更多动画')
                .type(ButtonType.Normal)
                .width('100%').height(60).borderRadius(20)
                .backgroundColor(COLOR_CARD).fontColor(COLOR_SUB)
                .border({ width: 1.5, color: '#EEE8DC' })
                .fontSize(15).fontWeight(600)
                .onClick(() => {
                  this.onOpenCategories();
                })
            }
            .width('100%').margin({ top: 18 })
          }
        }
        .width('100%').alignItems(HorizontalAlign.Start)
        .padding({ left: this.pad(), right: this.pad(), top: 22, bottom: 26 })
      }
      .width('100%').layoutWeight(1).scrollBar(BarState.Off)
    }
    .width('100%').height('100%').backgroundColor(COLOR_BG)
  }
}
