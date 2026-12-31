import { CollectionItem, EpisodeItem, SettingsProfile, emptySettings } from '../common/Models';
import { ceilMinutes, evaluate, visibleCollection } from '../common/Core';
import {
  RecentProgressItem,
  isProgressCompleted,
  recentProgress
} from '../common/WatchProgress';
import {
  KID_CATS,
  KID_CAT_ORDER,
  KidAddTile,
  KidBrand,
  KidCat,
  KidCta,
  KidDots,
  KidParentBtn,
  KidPill,
  KidSkyBg,
  KidState,
  KidTile,
  kidCat,
  kidCatOfCollection
} from './KidV3';
import {
  K3_CORAL,
  K3_CORAL_DEEP,
  K3_CORAL_LIGHT,
  K3_CREAM,
  K3_INK,
  K3_INK_MUTED,
  K3_INK_SOFT,
  K3_INK_STRONG,
  K3_PAPER_BOTTOM,
  K3_PAPER_TOP,
  K3_SKY_MID,
  K3_SUN
} from '../common/Theme';

// ============================================================
// 宝宝首页（V3 原型主题）：
// 天空背景 + 品牌/家长入口 + 问候 + 时长横幅 → 三页分页：
// ① 分类磁贴（2×4：我的收藏 + 7 大内容分类） ② 接着看 ③ 我的收藏；底部圆点 + 左右滑动切换。
// 数据仍走 visibleCollection / evaluate / recentProgress，不改业务规则。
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
  @State page: number = 1;
  @State popOpen: boolean = false;
  onOpenParent: () => void = () => {};
  onOpenCategories: () => void = () => {};
  onOpenCategory: (id: string) => void = () => {};
  onOpenFavorites: () => void = () => {};
  onOpenCollection: (id: string) => void = () => {};
  onOpenPlayer: (eid: string) => void = () => {};
  onEnd: (type: string) => void = () => {};
  onRefresh: () => void = () => {};

  private pad(): number {
    return this.winWidth >= 640 ? 24 : 16;
  }

  private lockedNow(): boolean {
    return this.dailyLocked || this.remainDailySec <= 0;
  }

  private remainMin(): number {
    return this.remainDailySec > 0 ? ceilMinutes(this.remainDailySec) : 0;
  }

  private loadingEmpty(): boolean {
    return this.collections.length === 0;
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

  private collectionById(id: string): CollectionItem | null {
    for (let i: number = 0; i < this.collections.length; i++) {
      if (this.collections[i].id === id) {
        return this.collections[i];
      }
    }
    return null;
  }

  /** 接着看：最近观看里未看完、走到 3 秒以上且未被闸门判为不可见的记录 */
  private continueList(): RecentProgressItem[] {
    const vis: CollectionItem[] = this.visibleCollections();
    const recent: RecentProgressItem[] = recentProgress(this.episodes, vis, 8);
    const out: RecentProgressItem[] = [];
    for (let i: number = 0; i < recent.length; i++) {
      const item: RecentProgressItem = recent[i];
      if (isProgressCompleted(item.entry)) {
        continue;
      }
      if (item.entry.posSec < WATCH_MIN_SEC) {
        continue;
      }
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
        out.push(item);
      }
    }
    return out;
  }

  private favCollections(): CollectionItem[] {
    const vis: CollectionItem[] = this.visibleCollections();
    const out: CollectionItem[] = [];
    for (let i: number = 0; i < this.favorites.length && out.length < 8; i++) {
      for (let j: number = 0; j < vis.length; j++) {
        if (vis[j].id === this.favorites[i]) {
          out.push(vis[j]);
          break;
        }
      }
    }
    return out;
  }

  private pctOf(item: RecentProgressItem): number {
    if (item.entry.durationSec <= 0) {
      return 0;
    }
    const raw: number = Math.round(item.entry.posSec * 100 / item.entry.durationSec);
    return raw < 0 ? 0 : (raw > 100 ? 100 : raw);
  }

  private goPage(p: number): void {
    this.page = p < 1 ? 1 : (p > 3 ? 3 : p);
  }

  // ---------- 行分组 ----------

  private catRows(): string[][] {
    const out: string[][] = [];
    for (let i: number = 0; i < KID_CAT_ORDER.length; i += 2) {
      const row: string[] = [KID_CAT_ORDER[i]];
      if (i + 1 < KID_CAT_ORDER.length) {
        row.push(KID_CAT_ORDER[i + 1]);
      }
      out.push(row);
    }
    return out;
  }

  private catRowKey(row: string[], idx: number): string {
    return idx.toString() + '-' + row[0];
  }

  /** 接着看分页：2 列；不足 8 个时末尾放「去挑一个故事」磁贴（用 null 表示） */
  private continueRows(): (RecentProgressItem | null)[][] {
    const list: RecentProgressItem[] = this.continueList();
    const cells: (RecentProgressItem | null)[] = [];
    for (let i: number = 0; i < list.length; i++) {
      cells.push(list[i]);
    }
    if (cells.length > 0 && cells.length < 8) {
      cells.push(null);
    }
    const out: (RecentProgressItem | null)[][] = [];
    for (let i: number = 0; i < cells.length; i += 2) {
      const row: (RecentProgressItem | null)[] = [cells[i]];
      if (i + 1 < cells.length) {
        row.push(cells[i + 1]);
      }
      out.push(row);
    }
    return out;
  }

  private continueRowKey(row: (RecentProgressItem | null)[], idx: number): string {
    return idx.toString() + '-' + (row[0] === null ? 'add' : row[0].episode.id);
  }

  private favRows(): (CollectionItem | null)[][] {
    const list: CollectionItem[] = this.favCollections();
    const cells: (CollectionItem | null)[] = [];
    for (let i: number = 0; i < list.length; i++) {
      cells.push(list[i]);
    }
    if (cells.length > 0) {
      cells.push(null);
    }
    const out: (CollectionItem | null)[][] = [];
    for (let i: number = 0; i < cells.length; i += 2) {
      const row: (CollectionItem | null)[] = [cells[i]];
      if (i + 1 < cells.length) {
        row.push(cells[i + 1]);
      }
      out.push(row);
    }
    return out;
  }

  private favRowKey(row: (CollectionItem | null)[], idx: number): string {
    return idx.toString() + '-' + (row[0] === null ? 'add' : row[0].id);
  }

  private catOfItem(item: RecentProgressItem): KidCat {
    const col: CollectionItem | null = this.collectionById(item.episode.collectionId);
    if (col === null) {
      return kidCat('habit');
    }
    return kidCatOfCollection(col.cat);
  }

  private colTitle(item: RecentProgressItem): string {
    const col: CollectionItem | null = this.collectionById(item.episode.collectionId);
    return col === null ? item.episode.title : col.title;
  }

  // ---------- 构建块 ----------

  @Builder
  TopBar() {
    Row() {
      KidBrand({
        onTap: () => {
          this.goPage(1);
        }
      })
      Blank()
      KidParentBtn({
        onTap: () => {
          this.onOpenParent();
        }
      })
    }
    .width('100%').alignItems(VerticalAlign.Center)
  }

  @Builder
  Greeting() {
    Row() {
      Column() {
        Text('嗨，宝贝！')
          .fontSize(26).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
        Text('今天也有新发现')
          .fontSize(12).fontWeight(600).fontColor(K3_INK_SOFT).margin({ top: 2 })
      }
      .alignItems(HorizontalAlign.Start).layoutWeight(1)

      Stack() {
        Image($r('app.media.kid_bunny')).width('100%').height('100%').objectFit(ImageFit.Cover)
      }
      .width(64).height(64).borderRadius(20).clip(true)
    }
    .width('100%').alignItems(VerticalAlign.Center).margin({ top: 6 })
  }

  @Builder
  TimeBanner() {
    Row() {
      Stack() {
        Image(this.lockedNow() ? $r('app.media.kid_moon') : $r('app.media.kid_star'))
          .width('100%').height('100%').objectFit(ImageFit.Cover)
      }
      .width(26).height(26).borderRadius(8).clip(true)

      Text(this.bannerText())
        .fontSize(14).fontWeight(FontWeight.Bold)
        .fontColor(this.lockedNow() ? '#3C4C9E' : K3_INK)
        .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        .layoutWeight(1).margin({ left: 8, right: 8 })

      if (!this.loadingEmpty()) {
        Text('›').fontSize(18).fontWeight(FontWeight.Bold).fontColor(K3_INK_MUTED)
      }
    }
    .width('100%').height(48).padding({ left: 14, right: 14 })
    .backgroundColor(this.lockedNow() ? '#EEF1FF' : '#FFFEF9')
    .borderRadius(24).alignItems(VerticalAlign.Center)
    .shadow({ radius: 6, color: '#1F8A6034', offsetX: 0, offsetY: 3 })
    .onClick(() => {
      if (!this.loadingEmpty()) {
        this.popOpen = true;
      }
    })
  }

  private bannerText(): string {
    if (this.loadingEmpty()) {
      return '正在准备今天的故事…';
    }
    if (this.lockedNow()) {
      return '今天的动画时间用完啦，明天再来吧';
    }
    return '今天还有 ' + this.remainMin().toString() + ' 分钟动画时间';
  }

  @Builder
  CategoriesPage() {
    Column() {
      Row() {
        Text('想看哪一种？')
          .fontSize(17).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
          .layoutWeight(1)
        Text('挑一个喜欢的吧').fontSize(12).fontWeight(600).fontColor(K3_INK_MUTED)
      }
      .width('100%').alignItems(VerticalAlign.Bottom).margin({ bottom: 10 })

      ForEach(this.catRows(), (row: string[], idx: number) => {
        Row({ space: 12 }) {
          ForEach(row, (id: string) => {
            Column() {
              KidTile({
                cat: kidCat(id),
                label: kidCat(id).name,
                onTap: () => {
                  if (id === 'favorites') {
                    this.onOpenFavorites();
                  } else {
                    this.onOpenCategory(id);
                  }
                }
              })
            }
            .layoutWeight(1)
          }, (id: string) => id)
          if (row.length < 2) {
            Column() {
            }
            .layoutWeight(1)
          }
        }
        .width('100%').alignItems(VerticalAlign.Top).margin({ bottom: 2 })
      }, (row: string[], idx: number) => this.catRowKey(row, idx))
    }
    .width('100%').alignItems(HorizontalAlign.Start)
  }

  @Builder
  ContinuePage() {
    Column() {
      Row() {
        Text('接着看')
          .fontSize(17).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
          .layoutWeight(1)
        Text(this.continueList().length === 0 ? '还没有记录' : '上次看到这里')
          .fontSize(12).fontWeight(600).fontColor(K3_INK_MUTED)
      }
      .width('100%').alignItems(VerticalAlign.Bottom).margin({ bottom: 10 })

      if (this.continueList().length === 0) {
        KidState({
          art: 'book',
          title: '还没有接着看的故事',
          desc: '挑一个喜欢的故事，看一会儿就会出现在这里啦。',
          actionLabel: '去挑一个故事',
          onAction: () => {
            this.goPage(1);
          }
        })
      } else {
        ForEach(this.continueRows(), (row: (RecentProgressItem | null)[], idx: number) => {
          Row({ space: 12 }) {
            ForEach(row, (cell: RecentProgressItem | null) => {
              Column() {
                if (cell === null) {
                  KidAddTile({
                    label: '去挑一个故事',
                    sub: '回到分类',
                    onTap: () => {
                      this.goPage(1);
                    }
                  })
                } else {
                  KidTile({
                    cat: this.catOfItem(cell),
                    label: this.colTitle(cell),
                    badge: '第 ' + cell.episode.no.toString() + ' 集 · ' + this.pctOf(cell).toString() + '%',
                    progress: this.pctOf(cell),
                    onTap: () => {
                      if (this.lockedNow()) {
                        this.onEnd('daily');
                      } else {
                        this.onOpenPlayer(cell.episode.id);
                      }
                    }
                  })
                }
              }
              .layoutWeight(1)
            }, (cell: RecentProgressItem | null, i: number) => (cell === null ? 'add-' + i.toString() : cell.episode.id))
            if (row.length < 2) {
              Column() {
              }
              .layoutWeight(1)
            }
          }
          .width('100%').alignItems(VerticalAlign.Top).margin({ bottom: 2 })
        }, (row: (RecentProgressItem | null)[], idx: number) => this.continueRowKey(row, idx))
      }
    }
    .width('100%').alignItems(HorizontalAlign.Start)
  }

  @Builder
  FavoritesPage() {
    Column() {
      Row() {
        Text('我的收藏')
          .fontSize(17).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
          .layoutWeight(1)
        Text(this.favCollections().length === 0 ? '还没有收藏' : '喜欢的故事都在这里')
          .fontSize(12).fontWeight(600).fontColor(K3_INK_MUTED)
      }
      .width('100%').alignItems(VerticalAlign.Bottom).margin({ bottom: 10 })

      if (this.favCollections().length === 0) {
        KidState({
          art: 'star',
          title: '还没有喜欢的故事',
          desc: '点开喜欢的动画，按一下星星就能收藏啦。',
          actionLabel: '去挑一个故事',
          onAction: () => {
            this.goPage(1);
          }
        })
      } else {
        ForEach(this.favRows(), (row: (CollectionItem | null)[], idx: number) => {
          Row({ space: 12 }) {
            ForEach(row, (cell: CollectionItem | null) => {
              Column() {
                if (cell === null) {
                  KidAddTile({
                    label: '发现更多故事',
                    sub: '看看别的分类',
                    onTap: () => {
                      this.goPage(1);
                    }
                  })
                } else {
                  KidTile({
                    cat: kidCatOfCollection(cell.cat),
                    label: cell.title,
                    badge: '★ 已收藏',
                    onTap: () => {
                      if (this.lockedNow()) {
                        this.onEnd('daily');
                      } else {
                        this.onOpenCollection(cell.id);
                      }
                    }
                  })
                }
              }
              .layoutWeight(1)
            }, (cell: CollectionItem | null, i: number) => (cell === null ? 'add-' + i.toString() : cell.id))
            if (row.length < 2) {
              Column() {
              }
              .layoutWeight(1)
            }
          }
          .width('100%').alignItems(VerticalAlign.Top).margin({ bottom: 2 })
        }, (row: (CollectionItem | null)[], idx: number) => this.favRowKey(row, idx))
      }
    }
    .width('100%').alignItems(HorizontalAlign.Start)
  }

  @Builder
  TimePopover() {
    Stack({ alignContent: Alignment.Center }) {
      Row() {
      }
      .width('100%').height('100%').backgroundColor('#66000000')
      .onClick(() => {
        this.popOpen = false;
      })

      Column() {
        Row() {
          Text('今日动画时间')
            .fontSize(17).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
            .layoutWeight(1)
          Row() {
            Text('✕').fontSize(13).fontWeight(FontWeight.Bold).fontColor(K3_INK_SOFT)
          }
          .width(34).height(34).borderRadius(17).backgroundColor('#FFF4E1')
          .justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center)
          .onClick(() => {
            this.popOpen = false;
          })
        }
        .width('100%').alignItems(VerticalAlign.Center)

        Row() {
          Text(this.remainMin() > 0 ? '还剩 ' + this.remainMin().toString() + ' 分钟' : '今天看完啦')
            .fontSize(22).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
            .layoutWeight(1)
          Text('每天最多 ' + Math.max(1, Math.floor(this.settings.dailyLimitSec / 60)).toString() + ' 分钟')
            .fontSize(11).fontWeight(FontWeight.Bold).fontColor(K3_INK_MUTED)
        }
        .width('100%').alignItems(VerticalAlign.Bottom).margin({ top: 8 })

        Stack({ alignContent: Alignment.Start }) {
          Row() {
          }
          .width('100%').height(10).borderRadius(5).backgroundColor('#EFE3D3')
          Row() {
          }
          .width(this.usedPct()).height(10).borderRadius(5).backgroundColor(K3_CORAL)
        }
        .width('100%').height(10).margin({ top: 10 })

        Text('已看 ' + Math.floor(this.dailyUsedSec / 60).toString() + ' 分钟')
          .fontSize(11.5).fontWeight(FontWeight.Bold).fontColor(K3_INK_SOFT)
          .width('100%').margin({ top: 6 })

        Row({ space: 8 }) {
          KidPill({ text: '单次最多 ' + Math.max(1, Math.floor(this.settings.onceLimitSec / 60)).toString() + ' 分钟' })
          KidPill({
            text: this.settings.age.years.toString() + ' 岁 · ' + this.settings.zone + '分区',
            bg: '#FFF0DC',
            fg: '#9A6A2E'
          })
        }
        .width('100%').margin({ top: 10 })

        Text('时间到了会提醒休息，保护小眼睛。')
          .fontSize(11).fontWeight(600).fontColor(K3_INK_MUTED)
          .width('100%').margin({ top: 8 })
      }
      .width('88%').constraintSize({ maxWidth: 360 })
      .padding(18).alignItems(HorizontalAlign.Start)
      .linearGradient({ angle: 180, colors: [[K3_PAPER_TOP, 0.0], [K3_PAPER_BOTTOM, 1.0]] })
      .borderRadius(28)
    }
    .width('100%').height('100%')
  }

  private usedPct(): string {
    if (this.settings.dailyLimitSec <= 0) {
      return '3%';
    }
    const raw: number = Math.round(this.dailyUsedSec * 100 / this.settings.dailyLimitSec);
    const p: number = raw < 3 ? 3 : (raw > 100 ? 100 : raw);
    return p.toString() + '%';
  }

  build() {
    Stack({ alignContent: Alignment.Top }) {
      KidSkyBg()

      Column() {
        Scroll() {
          Column() {
            this.TopBar()
            this.Greeting()
            Column() {
              this.TimeBanner()
            }
            .width('100%').margin({ top: 10 })

            if (this.loadingEmpty()) {
              Column() {
                KidState({
                  art: 'book',
                  title: '还没有可看的动画',
                  desc: '请前往管理后台新建合集、添加分集并上传视频，添加完成后这里会自动显示。',
                  actionLabel: '↻ 刷新内容',
                  onAction: () => {
                    this.onRefresh();
                  }
                })
              }
              .width('100%').margin({ top: 8 })
            } else if (this.visibleCollections().length === 0) {
              Column() {
                KidState({
                  art: 'moon',
                  title: '今天没有适合的动画',
                  desc: '宝宝的年龄分区里暂时没有可播放的故事，晚点再来看看吧。',
                  actionLabel: '↻ 刷新内容',
                  onAction: () => {
                    this.onRefresh();
                  }
                })
              }
              .width('100%').margin({ top: 8 })
            } else {
              Column() {
                if (this.page === 1) {
                  this.CategoriesPage()
                } else if (this.page === 2) {
                  this.ContinuePage()
                } else {
                  this.FavoritesPage()
                }
              }
              .width('100%').margin({ top: 12 })
              .gesture(
                PanGesture({ fingers: 1, direction: PanDirection.Horizontal, distance: 24 })
                  .onActionEnd((event: GestureEvent) => {
                    const dx: number = event.offsetX;
                    if (dx < -40) {
                      this.goPage(this.page + 1);
                    } else if (dx > 40) {
                      this.goPage(this.page - 1);
                    }
                  })
              )

              KidDots({
                page: this.page,
                total: 3,
                onSelect: (p: number) => {
                  this.goPage(p);
                }
              })
            }
          }
          .width('100%').alignItems(HorizontalAlign.Start)
          .padding({ left: this.pad(), right: this.pad(), top: 8, bottom: 20 })
        }
        .width('100%').layoutWeight(1).scrollBar(BarState.Off)
      }
      .width('100%').height('100%')

      if (this.popOpen) {
        this.TimePopover()
      }
    }
    .width('100%').height('100%')
    .backgroundColor(K3_SKY_MID)
  }
}
