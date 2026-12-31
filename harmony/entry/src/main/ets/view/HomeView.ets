import { CollectionItem, EpisodeItem, SettingsProfile, emptySettings } from '../common/Models';
import { ceilMinutes, evaluate, visibleCollection } from '../common/Core';
import {
  RecentProgressItem,
  isProgressCompleted,
  lastPlayedEpisode,
  playableEpisodes,
  recentProgress
} from '../common/WatchProgress';
import { kidArt, kidCat, kidCatOfCollection } from './KidV3';
import {
  KP_INK_MUTED,
  KP_INK_SOFT,
  KP_INK_STRONG,
  KP_SKY_LOW,
  KP_SKY_MID,
  KP_SKY_TOP
} from '../common/Theme';
import { KpBrand, KpCta, KpCover, KpHlParentButton, KpRoot, KpStateCard, kpToast } from './KpUi';

// ============================================================
// 宝宝首页（严格对齐 Web app/page.tsx + app/kid-proto.css 与 Android ui/KidHome.kt）：
// - 宽屏/横屏：1536×1024 原型舞台。第 1 页为参考图 + 精确热区；第 2/3 页为「接着看 / 我的收藏」面板
// - 窄屏竖屏：品牌栏 + 时长横幅 + 2×4 分类磁贴，底部固定分页圆点
// - loading / error / empty / daily（今日时间用完）与时间气泡均与 Web 文案、尺寸、配色一致
// 业务仍走 visibleCollection / evaluate / recentProgress，不改规则。
// ============================================================

const WATCH_MIN_SEC: number = 3; // 与 WatchProgress.RESUME_MIN_SEC 一致
const KP_PANEL_TOP: number = 282;
const KP_DOT_Y: number = 975;

interface HomeHot {
  cat: string;
  label: string;
  left: number;
  top: number;
  w: number;
  h: number;
}

const KP_TILES: HomeHot[] = [
  { cat: 'favorites', label: '我的收藏', left: 34, top: 300, w: 378, h: 312 },
  { cat: 'habit', label: '好习惯', left: 430, top: 300, w: 348, h: 312 },
  { cat: 'emotion', label: '心情故事', left: 790, top: 300, w: 348, h: 312 },
  { cat: 'math', label: '数字游戏', left: 1150, top: 300, w: 346, h: 312 },
  { cat: 'language', label: '听听故事', left: 34, top: 630, w: 378, h: 318 },
  { cat: 'science', label: '奇妙发现', left: 430, top: 630, w: 348, h: 318 },
  { cat: 'art', label: '唱唱画画', left: 790, top: 630, w: 348, h: 318 },
  { cat: 'soothe', label: '睡前放松', left: 1150, top: 630, w: 346, h: 318 }
];

// 宽屏分页圆点中心 x（相对舞台）与参考图内圆点中心 x（相对 172 宽遮罩）
const KP_DOT_X: number[] = [730, 771, 812];
const KP_DOT_REL: number[] = [44, 85, 126];
const KP_HOME_LABELS: string[] = [
  '我的收藏', '好习惯', '心情故事', '数字游戏', '听听故事', '奇妙发现', '唱唱画画', '睡前放松'
];

interface HomeAltTile {
  col: CollectionItem;
  badge: string;
  progress: number; // >0 显示进度条；-1 不显示
  cover: string;
}

@Component
export struct HomeView {
  @StorageProp('winWidth') winWidth: number = 360;
  @StorageProp('winHeight') winHeight: number = 640;
  @Prop serverBase: string = '';
  @Prop collections: CollectionItem[] = [];
  @Prop episodes: EpisodeItem[] = [];
  @Prop settings: SettingsProfile = emptySettings();
  @Prop dailyUsedSec: number = 0;
  @Prop @Watch('onDailyLockedChange') dailyLocked: boolean = false;
  @Prop @Watch('onRemainChange') remainDailySec: number = 0;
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

  // ---------- 状态 ----------

  onDailyLockedChange(): void {
    this.syncLock();
  }

  onRemainChange(): void {
    this.syncLock();
  }

  private syncLock(): void {
    if (this.lockedNow() && this.page !== 1) {
      this.page = 1;
      this.popOpen = false;
    }
  }

  private isCompact(): boolean {
    return this.winWidth < 600 && this.winHeight > this.winWidth;
  }

  private lockedNow(): boolean {
    return this.dailyLocked || this.remainDailySec <= 0;
  }

  private remainMin(): number {
    return this.remainDailySec > 0 ? ceilMinutes(this.remainDailySec) : 0;
  }

  private stateName(): string {
    if (this.collections.length === 0) {
      return 'empty';
    }
    if (this.visibleCollections().length === 0) {
      return 'empty';
    }
    if (this.lockedNow()) {
      return 'daily';
    }
    return 'normal';
  }

  private isNormal(): boolean {
    return this.stateName() === 'normal';
  }

  private altMode(): boolean {
    const st: string = this.stateName();
    return (st === 'normal' && this.page !== 1) || st === 'empty';
  }

  private canPop(): boolean {
    const st: string = this.stateName();
    return st === 'normal' || st === 'daily';
  }

  private bannerText(): string {
    const st: string = this.stateName();
    if (st === 'empty') {
      return '还没有可看的动画';
    }
    if (st === 'daily') {
      return '今天的动画时间用完啦';
    }
    return '今天还有 ' + this.remainMin().toString() + ' 分钟动画时间';
  }

  // ---------- 数据 ----------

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

  private favCount(): number {
    const vis: CollectionItem[] = this.visibleCollections();
    let n: number = 0;
    for (let i: number = 0; i < this.favorites.length; i++) {
      for (let j: number = 0; j < vis.length; j++) {
        if (vis[j].id === this.favorites[i]) {
          n++;
          break;
        }
      }
    }
    return n;
  }

  private catCount(cat: string): number {
    if (cat === 'favorites') {
      return this.favCount();
    }
    const vis: CollectionItem[] = this.visibleCollections();
    let n: number = 0;
    for (let i: number = 0; i < vis.length; i++) {
      if (vis[i].cat.indexOf(cat) >= 0) {
        n++;
      }
    }
    return n;
  }

  private epCover(ep: EpisodeItem, col: CollectionItem): string {
    const ec: string = ep.cover ?? '';
    return ec.length > 0 ? ec : col.cover;
  }

  private altTiles(): HomeAltTile[] {
    const out: HomeAltTile[] = [];
    if (this.page === 2) {
      const list: RecentProgressItem[] = this.continueList();
      for (let i: number = 0; i < list.length; i++) {
        const it: RecentProgressItem = list[i];
        const c: CollectionItem | null = this.collectionById(it.episode.collectionId);
        if (c === null) {
          continue;
        }
        const dur: number = it.entry.durationSec > 0 ? it.entry.durationSec : it.episode.duration;
        const raw: number = dur > 0 ? Math.round(it.entry.posSec * 100 / dur) : 0;
        const pct: number = raw < 1 ? 1 : (raw > 99 ? 99 : raw);
        const bar: number = raw < 2 ? 2 : (raw > 98 ? 98 : raw);
        out.push({
          col: c,
          badge: '第 ' + it.episode.no.toString() + ' 集 · ' + pct.toString() + '%',
          progress: bar,
          cover: this.epCover(it.episode, c)
        });
      }
    } else if (this.page === 3) {
      const favs: CollectionItem[] = this.favCollections();
      for (let i: number = 0; i < favs.length; i++) {
        out.push({ col: favs[i], badge: '★ 已收藏', progress: -1, cover: favs[i].cover });
      }
    }
    return out;
  }

  /** 网格单元（不足 8 个时末尾放一个「去挑一个故事 / 发现更多故事」磁贴，用 null 表示） */
  private altCells(): (HomeAltTile | null)[] {
    const tiles: HomeAltTile[] = this.altTiles();
    const cells: (HomeAltTile | null)[] = [];
    for (let i: number = 0; i < tiles.length && i < 8; i++) {
      cells.push(tiles[i]);
    }
    if (cells.length > 0 && cells.length < 8 && tiles.length < 8) {
      cells.push(null);
    }
    return cells;
  }

  private altRows(): (HomeAltTile | null)[][] {
    const cells: (HomeAltTile | null)[] = this.altCells();
    const out: (HomeAltTile | null)[][] = [];
    for (let i: number = 0; i < cells.length; i += 2) {
      const row: (HomeAltTile | null)[] = [cells[i]];
      if (i + 1 < cells.length) {
        row.push(cells[i + 1]);
      }
      out.push(row);
    }
    return out;
  }

  private catRows(): string[][] {
    const out: string[][] = [];
    for (let i: number = 0; i < KP_TILES.length; i += 2) {
      const row: string[] = [KP_TILES[i].cat];
      if (i + 1 < KP_TILES.length) {
        row.push(KP_TILES[i + 1].cat);
      }
      out.push(row);
    }
    return out;
  }

  private cellSig(cell: HomeAltTile | null): string {
    if (cell === null) {
      return 'add';
    }
    return cell.col.id + '|' + cell.badge + '|' + cell.progress.toString();
  }

  private altCellKey(cell: HomeAltTile | null, idx: number): string {
    return 'p' + this.page.toString() + '-' + idx.toString() + '-' + this.cellSig(cell);
  }

  private altRowKey(row: (HomeAltTile | null)[], idx: number): string {
    const a: string = row.length > 0 ? this.cellSig(row[0]) : '';
    const b: string = row.length > 1 ? this.cellSig(row[1]) : '';
    return 'p' + this.page.toString() + '-' + idx.toString() + '-' + a + '+' + b;
  }

  private catRowKey(row: string[], idx: number): string {
    return idx.toString() + '-' + row[0];
  }

  // ---------- 交互 ----------

  private goPage(p: number): void {
    this.page = p < 1 ? 1 : (p > 3 ? 3 : p);
    this.popOpen = false;
  }

  private onCatTap(cat: string): void {
    if (cat === 'favorites') {
      this.onOpenFavorites();
    } else {
      this.onOpenCategory(cat);
    }
  }

  private resumeEpisodeId(cid: string): string {
    const eps: EpisodeItem[] = [];
    for (let i: number = 0; i < this.episodes.length; i++) {
      if (this.episodes[i].collectionId === cid) {
        eps.push(this.episodes[i]);
      }
    }
    const last = lastPlayedEpisode(cid, eps);
    if (last !== null) {
      return last.episodeId;
    }
    const ordered: EpisodeItem[] = playableEpisodes(eps);
    return ordered.length > 0 ? ordered[0].id : '';
  }

  private onAltTileTap(item: HomeAltTile): void {
    if (this.page === 2) {
      const target: string = this.resumeEpisodeId(item.col.id);
      if (target.length > 0) {
        this.onOpenPlayer(target);
      }
    } else {
      this.onOpenCollection(item.col.id);
    }
  }

  // ---------- 时间气泡数据 ----------

  private totalSec(): number {
    return Math.max(1, this.settings.dailyLimitSec);
  }

  private remainSec(): number {
    return Math.max(0, this.remainDailySec);
  }

  private usedSec(): number {
    return Math.max(0, this.totalSec() - this.remainSec());
  }

  private usedPct(): number {
    const raw: number = Math.round(this.usedSec() * 100 / this.totalSec());
    return raw < 0 ? 0 : (raw > 100 ? 100 : raw);
  }

  private usedBarWidth(): string {
    const p: number = this.usedPct();
    return (p <= 0 ? 0.5 : p).toString() + '%';
  }

  private totalMin(): number {
    return Math.round(this.totalSec() / 60);
  }

  private onceMin(): number {
    return Math.round(this.settings.onceLimitSec / 60);
  }

  private ageText(): string {
    const y: number = this.settings.age.years;
    const m: number = this.settings.age.months;
    return m > 0 ? y.toString() + ' 岁 ' + m.toString() + ' 个月' : y.toString() + ' 岁';
  }

  private pctW(p: number): string {
    return p.toString() + '%';
  }

  private compactPopWidth(): number {
    const w: number = this.winWidth - 28;
    return w > 360 ? 360 : w;
  }

  private compactLockWidth(): number {
    const w: number = this.winWidth - 32;
    return w > 360 ? 360 : w;
  }

  // ============================================================
  // 紧凑（≤599 竖屏）
  // ============================================================

  @Builder
  HlBanner() {
    Row() {
      Image(this.lockedNow() ? $r('app.media.kid_moon') : $r('app.media.kid_star'))
        .width(32).height(32).objectFit(ImageFit.Cover).borderRadius(11).clip(true)
      Text(this.bannerText())
        .fontSize(14).fontWeight(900).fontColor('#5E7A3A')
        .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        .layoutWeight(1)
        .margin({ left: 9 })
      if (this.canPop()) {
        Text('›').fontSize(20).fontWeight(400).fontColor('#7B6A3F').lineHeight(20)
      }
    }
    .width('100%').height(44)
    .padding({ left: 8, right: 14 })
    .alignItems(VerticalAlign.Center)
    .borderRadius(999).clip(true)
    .linearGradient({ angle: 180, colors: [['#FFF6C8', 0.0], ['#FBE6A0', 1.0]] })
    .shadow({ radius: 5, color: '#2EC49A46', offsetX: 0, offsetY: 2 })
    .margin({ top: 10 })
    .onClick(() => {
      if (this.canPop()) {
        this.popOpen = !this.popOpen;
      }
    })
  }

  @Builder
  CompactCategoryGrid() {
    Column({ space: 10 }) {
      ForEach(this.catRows(), (row: string[], idx: number) => {
        Row({ space: 10 }) {
          ForEach(row, (cat: string) => {
            Column() {
              this.CompactCatTile(cat)
            }
            .layoutWeight(1)
          }, (cat: string) => cat)
        }
        .width('100%').alignItems(VerticalAlign.Top)
      }, (row: string[], idx: number) => this.catRowKey(row, idx))
    }
    .width('100%').padding({ top: 12 })
  }

  @Builder
  CompactCatTile(cat: string) {
    Stack({ alignContent: Alignment.Bottom }) {
      Image(kidArt(kidCat(cat).art))
        .width('100%').height('100%').objectFit(ImageFit.Cover)
      Row() {
        Text(kidCat(cat).name)
          .fontSize(16).fontWeight(900).fontColor(kidCat(cat).ink)
          .letterSpacing(0.3).maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
      }
      .height(36)
      .constraintSize({ minWidth: '66%', maxWidth: '82%' })
      .padding({ left: 14, right: 14 })
      .justifyContent(FlexAlign.Center)
      .borderRadius(999)
      .linearGradient({ angle: 180, colors: [['#FFFDF7', 0.0], ['#FFF3DE', 1.0]] })
      .shadow({ radius: 4, color: '#248C5F2D', offsetX: 0, offsetY: 2 })
      .margin({ bottom: 10 })
    }
    .width('100%').aspectRatio(1.24)
    .borderRadius(26).clip(true)
    .linearGradient({ angle: 180, colors: [[kidCat(cat).c1, 0.0], [kidCat(cat).c2, 1.0]] })
    .shadow({ radius: 6, color: '#33825A2D', offsetX: 0, offsetY: 3 })
    .onClick(() => {
      this.onCatTap(cat);
    })
  }

  @Builder
  CompactAltTile(item: HomeAltTile) {
    Stack({ alignContent: Alignment.Bottom }) {
      KpCover({
        serverBase: this.serverBase,
        cover: item.cover,
        artKey: kidCatOfCollection(item.col.cat).art
      })
      Column({ space: 2 }) {
        Row() {
          Text(item.col.title)
            .fontSize(16).fontWeight(900).fontColor(kidCatOfCollection(item.col.cat).ink)
            .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        }
        .height(36)
        .constraintSize({ minWidth: '66%', maxWidth: '82%' })
        .padding({ left: 14, right: 14 })
        .justifyContent(FlexAlign.Center)
        .borderRadius(999)
        .linearGradient({ angle: 180, colors: [['#FFFDF7', 0.0], ['#FFF3DE', 1.0]] })
        .shadow({ radius: 4, color: '#248C5F2D', offsetX: 0, offsetY: 2 })

        if (item.progress > 0) {
          Row() {
            Row()
              .width(this.pctW(item.progress)).height(4).borderRadius(99)
              .backgroundColor(kidCatOfCollection(item.col.cat).ink)
          }
          .width('80%').height(4).borderRadius(99).backgroundColor('#8CFFFFFF')
        }
      }
      .width('100%').alignItems(HorizontalAlign.Center)
      .padding({ bottom: item.progress > 0 ? 4 : 10 })
    }
    .width('100%').aspectRatio(1.24)
    .borderRadius(26).clip(true)
    .linearGradient({ angle: 180, colors: [[kidCatOfCollection(item.col.cat).c1, 0.0], [kidCatOfCollection(item.col.cat).c2, 1.0]] })
    .onClick(() => {
      this.onAltTileTap(item);
    })
  }

  @Builder
  CompactAddTile() {
    Column() {
      Stack({ alignContent: Alignment.Center }) {
        Text('＋').fontSize(28).fontWeight(700).fontColor('#C28F54')
      }
      .width(46).height(46).borderRadius(999).backgroundColor('#FFFDF7')
      Text(this.page === 3 ? '发现更多故事' : '去挑一个故事')
        .fontSize(15).fontWeight(900).fontColor(KP_INK_SOFT)
        .margin({ top: 6 })
    }
    .width('100%').aspectRatio(1.24)
    .justifyContent(FlexAlign.Center).alignItems(HorizontalAlign.Center)
    .borderRadius(26).clip(true)
    .linearGradient({ angle: 180, colors: [['#FFF8EA', 0.0], ['#FFEFD8', 1.0]] })
    .border({ width: 4, color: '#59D6B88C', radius: 26 })
    .onClick(() => {
      this.goPage(1);
    })
  }

  @Builder
  CompactAltPanel() {
    if (this.stateName() === 'empty') {
      Column() {
        KpStateCard({
          compact: true,
          artKind: 'empty',
          artKey: 'star',
          title: '还没有可看的动画',
          desc: '请家长进入管理后台，新建合集、添加分集并上传视频，添加后这里就会自动出现。',
          primaryLabel: '刷新看看',
          ghostLabel: '家长设置',
          onPrimary: () => {
            this.onRefresh();
          },
          onGhost: () => {
            this.onOpenParent();
          }
        })
      }
      .width('100%').padding({ top: 24 })
    } else if (this.altTiles().length === 0) {
      Column() {
        KpStateCard({
          compact: true,
          artKey: this.page === 3 ? 'star' : 'book',
          title: this.page === 3 ? '还没有喜欢的故事' : '还没有接着看的故事',
          desc: this.page === 3 ? '点开喜欢的动画，按一下星星就能收藏啦。' : '挑一个喜欢的故事，看一会儿就会出现在这里。',
          primaryLabel: '去挑一个故事',
          onPrimary: () => {
            this.goPage(1);
          }
        })
      }
      .width('100%').padding({ top: 24 })
    } else {
      Column({ space: 10 }) {
        ForEach(this.altRows(), (row: (HomeAltTile | null)[], ridx: number) => {
          Row({ space: 10 }) {
            ForEach(row, (cell: HomeAltTile | null, cidx: number) => {
              Column() {
                if (cell === null) {
                  this.CompactAddTile()
                } else {
                  this.CompactAltTile(cell)
                }
              }
              .layoutWeight(1)
            }, (cell: HomeAltTile | null, cidx: number) => this.altCellKey(cell, ridx * 2 + cidx))
            if (row.length < 2) {
              Column() {
              }
              .layoutWeight(1)
            }
          }
          .width('100%').alignItems(VerticalAlign.Top)
        }, (row: (HomeAltTile | null)[], idx: number) => this.altRowKey(row, idx))
      }
      .width('100%').padding({ left: 14, right: 14, top: 16, bottom: 64 })
    }
  }

  @Builder
  CompactDots() {
    Row({ space: 16 }) {
      ForEach([1, 2, 3], (p: number) => {
        Stack({ alignContent: Alignment.Center }) {
          Stack()
            .width(this.page === p ? 16 : 10)
            .height(this.page === p ? 16 : 10)
            .borderRadius(999)
            .backgroundColor(this.page === p ? '#FDBF3C' : '#E8D5C0')
        }
        .width(24).height(24)
        .onClick(() => {
          this.goPage(p);
        })
      }, (p: number) => p.toString())
    }
    .margin({ bottom: 14 })
  }

  @Builder
  CompactBody() {
    Stack({ alignContent: Alignment.Bottom }) {
      Column() {
        Row() {
          KpBrand({
            compact: true,
            onTap: () => {
              this.goPage(1);
            }
          })
          Blank()
          KpHlParentButton({
            onTap: () => {
              this.onOpenParent();
            }
          })
        }
        .width('100%').height(36).alignItems(VerticalAlign.Center)

        if (!this.altMode()) {
          Scroll() {
            Column() {
              this.HlBanner()
              this.CompactCategoryGrid()
            }
            .width('100%').padding({ bottom: 68 })
          }
          .width('100%').layoutWeight(1).scrollBar(BarState.Off)
        } else {
          this.HlBanner()
          Stack() {
            Scroll() {
              this.CompactAltPanel()
            }
            .width('100%').height('100%').scrollBar(BarState.Off)
          }
          .width('100%').layoutWeight(1)
          .margin({ top: 6 })
          .borderRadius({ topLeft: 28, topRight: 28 }).clip(true)
          .linearGradient({ angle: 180, colors: [['#FFFCF6', 0.0], ['#FFF9F1', 1.0]] })
        }
      }
      .width('100%').height('100%')
      .padding({ left: 12, right: 12, top: 12 })

      if (this.isNormal()) {
        this.CompactDots()
      }
      if (this.stateName() === 'daily') {
        this.CompactLockOverlay()
      }
      if (this.popOpen && this.canPop()) {
        this.CompactPopover()
      }
    }
    .width('100%').height('100%')
    .linearGradient({
      angle: 180,
      colors: [[KP_SKY_TOP, 0.0], [KP_SKY_MID, 0.52], [KP_SKY_LOW, 1.0]]
    })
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
  }

  @Builder
  CompactLockOverlay() {
    Stack({ alignContent: Alignment.Center }) {
      Row()
        .width('100%').height('100%')
        .backgroundColor('#A8FFF8EE')
        .onClick(() => {
        })
      Column() {
        Stack({ alignContent: Alignment.Center }) {
          Image($r('app.media.kid_moon'))
            .width(86).height(86).objectFit(ImageFit.Cover).borderRadius(26).clip(true)
        }
        .width(86).height(86).borderRadius(26).backgroundColor('#DDE7FF')

        Text('今天看完啦')
          .fontSize(24).fontWeight(900).fontColor(KP_INK_STRONG)
          .margin({ top: 10 })
        Text('今天的动画时间用完啦，明天再来一起玩吧。')
          .fontSize(14).fontWeight(700).fontColor(KP_INK_SOFT).lineHeight(21.7)
          .textAlign(TextAlign.Center)
          .margin({ top: 6 })
        Row() {
          KpCta({
            text: '知道啦',
            compact: true,
            btnHeight: 48,
            fontSize: 16,
            radius: 18,
            showPlay: false,
            minWidth: 160,
            onTap: () => {
              kpToast('明天再来一起看动画吧');
            }
          })
        }
        .margin({ top: 12 })
      }
      .width(this.compactLockWidth())
      .padding({ left: 18, right: 18, top: 22, bottom: 20 })
      .alignItems(HorizontalAlign.Center)
      .borderRadius(28).clip(true)
      .linearGradient({ angle: 180, colors: [['#FFFDF8', 0.0], ['#FFF5E6', 1.0]] })
      .shadow({ radius: 20, color: '#47462F19', offsetX: 0, offsetY: 8 })
      .onClick(() => {
      })
    }
    .width('100%').height('100%')
  }

  @Builder
  CompactPopover() {
    Stack({ alignContent: Alignment.Center }) {
      Row()
        .width('100%').height('100%')
        .backgroundColor('#33000000')
        .onClick(() => {
          this.popOpen = false;
        })
      Column() {
        this.PopoverContent(true)
      }
      .width(this.compactPopWidth())
      .padding(18)
      .borderRadius(26).clip(true)
      .linearGradient({ angle: 180, colors: [['#FFFDF8', 0.0], ['#FFF4E2', 1.0]] })
      .shadow({ radius: 22, color: '#47462F19', offsetX: 0, offsetY: 10 })
      .onClick(() => {
      })
    }
    .width('100%').height('100%')
  }

  // ============================================================
  // 宽屏（1536×1024 舞台）
  // ============================================================

  @Builder
  WideBanner() {
    Row() {
      Stack({ alignContent: Alignment.Center }) {
        Image($r('app.media.kid_star'))
          .width(64).height(64).objectFit(ImageFit.Cover).borderRadius(20).clip(true)
      }
      .width(64).height(64).borderRadius(20).backgroundColor('#FFF3D6')
      Text('今天的动画时间用完啦，明天再来吧')
        .fontSize(31).fontWeight(900).fontColor('#5E7A3A')
        .letterSpacing(0.3).lineHeight(38.75).maxLines(1)
        .margin({ left: 16 })
    }
    .width(704).height(112).padding({ left: 34, right: 34 })
    .alignItems(VerticalAlign.Center)
    .borderRadius(56).clip(true)
    .linearGradient({ angle: 180, colors: [['#FFF6C8', 0.0], ['#FBE6A0', 1.0]] })
    .position({ x: 116, y: 148 })
  }

  @Builder
  WideAltTile(item: HomeAltTile, r: HomeHot) {
    Stack({ alignContent: Alignment.TopStart }) {
      KpCover({
        serverBase: this.serverBase,
        cover: item.cover,
        artKey: kidCatOfCollection(item.col.cat).art
      })
      Row() {
        Text(item.badge)
          .fontSize(16).fontWeight(900).fontColor(KP_INK_STRONG).maxLines(1)
      }
      .height(36).padding({ left: 14, right: 14 })
      .borderRadius(999)
      .backgroundColor('#EBFFFCF4')
      .position({ x: 18, y: 18 })

      Stack({ alignContent: Alignment.Bottom }) {
        Column({ space: 4 }) {
          Row() {
            Text(item.col.title)
              .fontSize(30).fontWeight(900).fontColor(kidCatOfCollection(item.col.cat).ink)
              .letterSpacing(0.6).maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
          }
          .height(64)
          .constraintSize({ minWidth: r.w * 0.70, maxWidth: r.w * 0.88 })
          .padding({ left: 24, right: 24 })
          .justifyContent(FlexAlign.Center)
          .borderRadius(999)
          .linearGradient({ angle: 180, colors: [['#FFFEF8', 0.0], ['#FFF3DD', 1.0]] })

          if (item.progress > 0) {
            Row() {
              Row()
                .width(this.pctW(item.progress)).height(7).borderRadius(99)
                .backgroundColor(kidCatOfCollection(item.col.cat).ink)
            }
            .width('84%').height(7).borderRadius(99).backgroundColor('#8CFFFFFF')
          }
        }
        .width('100%').alignItems(HorizontalAlign.Center)
        .padding({ bottom: item.progress > 0 ? 9 : 20 })
      }
      .width('100%').height('100%')
    }
    .width(r.w).height(r.h)
    .borderRadius(40).clip(true)
    .linearGradient({ angle: 180, colors: [[kidCatOfCollection(item.col.cat).c1, 0.0], [kidCatOfCollection(item.col.cat).c2, 1.0]] })
    .shadow({ radius: 14, color: '#1F825A2D', offsetX: 0, offsetY: 8 })
    .position({ x: r.left, y: r.top - KP_PANEL_TOP })
    .onClick(() => {
      this.onAltTileTap(item);
    })
  }

  @Builder
  WideAddTile(r: HomeHot) {
    Column() {
      Stack({ alignContent: Alignment.Center }) {
        Text('＋').fontSize(50).fontWeight(700).fontColor('#C28F54')
      }
      .width(88).height(88).borderRadius(999).backgroundColor('#FFFDF7')
      Text(this.page === 3 ? '发现更多故事' : '去挑一个故事')
        .fontSize(26).fontWeight(900).fontColor(KP_INK_SOFT)
        .margin({ top: 14 })
      Text(this.page === 3 ? '看看别的分类' : '回到分类')
        .fontSize(17).fontWeight(700).fontColor(KP_INK_MUTED)
        .margin({ top: 4 })
    }
    .width(r.w).height(r.h)
    .justifyContent(FlexAlign.Center).alignItems(HorizontalAlign.Center)
    .borderRadius(40).clip(true)
    .linearGradient({ angle: 180, colors: [['#FFF8EA', 0.0], ['#FFEFD8', 1.0]] })
    .border({ width: 4, color: '#59D6B88C', radius: 40 })
    .position({ x: r.left, y: r.top - KP_PANEL_TOP })
    .onClick(() => {
      this.goPage(1);
    })
  }

  @Builder
  WideAltPanel() {
    if (this.stateName() === 'empty') {
      Stack({ alignContent: Alignment.Center }) {
        KpStateCard({
          compact: false,
          artKind: 'empty',
          artKey: 'star',
          title: '还没有可看的动画',
          desc: '请家长进入管理后台，新建合集、添加分集并上传视频，添加后这里就会自动出现。',
          primaryLabel: '刷新看看',
          ghostLabel: '家长设置',
          onPrimary: () => {
            this.onRefresh();
          },
          onGhost: () => {
            this.onOpenParent();
          }
        })
      }
      .width(1536).height(742)
    } else if (this.altTiles().length === 0) {
      Stack({ alignContent: Alignment.Center }) {
        KpStateCard({
          compact: false,
          artKey: this.page === 3 ? 'star' : 'book',
          title: this.page === 3 ? '还没有喜欢的故事' : '还没有接着看的故事',
          desc: this.page === 3 ? '点开喜欢的动画，按一下星星就能收藏啦。' : '挑一个喜欢的故事，看一会儿就会出现在这里。',
          primaryLabel: '去挑一个故事',
          onPrimary: () => {
            this.goPage(1);
          }
        })
      }
      .width(1536).height(742)
    } else {
      ForEach(this.altCells(), (cell: HomeAltTile | null, i: number) => {
        if (i < KP_TILES.length) {
          if (cell === null) {
            this.WideAddTile(KP_TILES[i])
          } else {
            this.WideAltTile(cell, KP_TILES[i])
          }
        }
      }, (cell: HomeAltTile | null, i: number) => this.altCellKey(cell, i))

      ForEach(KP_DOT_X, (x: number, i: number) => {
        Stack()
          .width(this.page === i + 1 ? 26 : 20)
          .height(this.page === i + 1 ? 26 : 20)
          .borderRadius(999)
          .backgroundColor(this.page === i + 1 ? '#FDBF3C' : '#F1DDCB')
          .position({
            x: x - (this.page === i + 1 ? 13 : 10),
            y: 693 - (this.page === i + 1 ? 13 : 10)
          })
      }, (x: number, i: number) => 'pd' + i.toString())
    }
  }

  @Builder
  WideLockOverlay() {
    Row()
      .width(1536).height(742)
      .borderRadius({ topLeft: 46, topRight: 46 })
      .backgroundColor('#A8FFF8EE')
      .position({ x: 0, y: KP_PANEL_TOP })
      .onClick(() => {
      })
    Column() {
      Stack({ alignContent: Alignment.Center }) {
        Image($r('app.media.kid_moon'))
          .width(132).height(132).objectFit(ImageFit.Cover).borderRadius(40).clip(true)
      }
      .width(132).height(132).borderRadius(40).backgroundColor('#DDE7FF')

      Text('今天看完啦')
        .fontSize(38).fontWeight(900).fontColor(KP_INK_STRONG)
        .margin({ top: 14 })
      Text('今天的动画时间用完啦，明天再来一起玩吧。')
        .fontSize(21).fontWeight(700).fontColor(KP_INK_SOFT).lineHeight(32.55)
        .textAlign(TextAlign.Center)
        .margin({ top: 8 })
      Row() {
        KpCta({
          text: '知道啦',
          compact: false,
          btnHeight: 70,
          fontSize: 24,
          radius: 24,
          showPlay: false,
          minWidth: 260,
          onTap: () => {
            kpToast('明天再来一起看动画吧');
          }
        })
      }
      .margin({ top: 18 })
    }
    .width(590)
    .padding({ left: 36, right: 36, top: 30, bottom: 30 })
    .alignItems(HorizontalAlign.Center)
    .borderRadius(44).clip(true)
    .linearGradient({ angle: 180, colors: [['#FFFDF8', 0.0], ['#FFF5E6', 1.0]] })
    .shadow({ radius: 24, color: '#47462F19', offsetX: 0, offsetY: 10 })
    .position({ x: 473, y: 422 })
    .onClick(() => {
    })
  }

  @Builder
  PopoverContent(compact: boolean) {
    Row() {
      Text('今天的动画时间')
        .fontSize(compact ? 17 : 26).fontWeight(900).fontColor(KP_INK_STRONG)
        .layoutWeight(1)
      Stack({ alignContent: Alignment.Center }) {
        Text('×')
          .fontSize(compact ? 20 : 24).fontColor(KP_INK_SOFT).lineHeight(compact ? 20 : 24)
      }
      .width(compact ? 30 : 40).height(compact ? 30 : 40)
      .borderRadius(999).backgroundColor('#F3E7D6')
      .onClick(() => {
        this.popOpen = false;
      })
    }
    .width('100%').alignItems(VerticalAlign.Center)

    Row() {
      Text(this.stateName() === 'daily' ? '今天用完啦' : '还剩 ' + this.remainMin().toString() + ' 分钟')
        .fontSize(compact ? 28 : 42).fontWeight(900).fontColor(KP_INK_STRONG)
        .lineHeight(compact ? 30.8 : 46.2)
      Text(this.stateName() === 'daily' ? '明天再来一起玩' : '/ 每天最多 ' + this.totalMin().toString() + ' 分钟')
        .fontSize(compact ? 13 : 22).fontWeight(800).fontColor(KP_INK_MUTED)
        .margin({ left: compact ? 6 : 10, bottom: compact ? 2 : 4 })
    }
    .width('100%').alignItems(VerticalAlign.Bottom)
    .margin({ top: compact ? 10 : 12 })

    Row() {
      Row()
        .width(this.usedBarWidth())
        .height(compact ? 10 : 16)
        .borderRadius(999)
        .linearGradient({ angle: 90, colors: [['#FFD47E', 0.0], ['#FF9366', 1.0]] })
    }
    .width('100%').height(compact ? 10 : 16)
    .borderRadius(999).backgroundColor('#F1E2CC')
    .margin({ top: compact ? 10 : 16 })

    Row() {
      Text('已经看了 ' + Math.round(this.usedSec() / 60).toString() + ' 分钟')
        .fontSize(compact ? 12 : 17).fontWeight(800).fontColor(KP_INK_SOFT)
      Blank()
      Text(this.stateName() === 'daily' ? '已休息' : '还能再看一会儿')
        .fontSize(compact ? 12 : 17).fontWeight(800).fontColor(KP_INK_SOFT)
    }
    .width('100%').margin({ top: compact ? 8 : 10 })

    Row({ space: compact ? 6 : 8 }) {
      Row() {
        Text('单次最多 ' + this.onceMin().toString() + ' 分钟')
          .fontSize(compact ? 11 : 16).fontWeight(800).fontColor('#4B644D')
      }
      .height(compact ? 30 : 42)
      .padding({ left: compact ? 10 : 16, right: compact ? 10 : 16 })
      .borderRadius(999).backgroundColor('#EEF5E8')

      Row() {
        Text(this.ageText() + ' · ' + this.settings.zone + '分区')
          .fontSize(compact ? 11 : 16).fontWeight(800).fontColor('#4B644D')
      }
      .height(compact ? 30 : 42)
      .padding({ left: compact ? 10 : 16, right: compact ? 10 : 16 })
      .borderRadius(999).backgroundColor('#EEF5E8')
    }
    .width('100%').margin({ top: compact ? 10 : 16 })

    Text(this.stateName() === 'daily'
      ? '今天的动画时间用完啦，好好休息，明天再来听新故事。'
      : '看完一集记得起来走一走、喝点水，保护小眼睛。')
      .fontSize(compact ? 12 : 16).fontWeight(700).fontColor(KP_INK_MUTED)
      .lineHeight(compact ? 18 : 24.8)
      .margin({ top: compact ? 10 : 14 })
  }

  @Builder
  WidePopover() {
    Column() {
      this.PopoverContent(false)
    }
    .width(560)
    .padding({ left: 28, right: 28, top: 24, bottom: 24 })
    .borderRadius(36).clip(true)
    .linearGradient({ angle: 180, colors: [['#FFFDF8', 0.0], ['#FFF4E2', 1.0]] })
    .shadow({ radius: 26, color: '#4D3C2814', offsetX: 0, offsetY: 10 })
    .position({ x: 118, y: 286 })
    .onClick(() => {
    })
  }

  @Builder
  WideBody() {
    Stack({ alignContent: Alignment.TopStart }) {
      // 首页参考图背景（所有状态均保留在最底层）
      Image($r('app.media.kp_home_reference'))
        .width(1536).height(1024).objectFit(ImageFit.Fill)

      if (!this.altMode()) {
        // 参考图 3 颗分页圆点
        Stack({ alignContent: Alignment.TopStart }) {
          ForEach(KP_DOT_REL, (x: number, i: number) => {
            Stack()
              .width(this.page === i + 1 ? 26 : 20)
              .height(this.page === i + 1 ? 26 : 20)
              .borderRadius(999)
              .backgroundColor(this.page === i + 1 ? '#FDBF3C' : '#F1DDCB')
              .position({
                x: x - (this.page === i + 1 ? 13 : 10),
                y: 25 - (this.page === i + 1 ? 13 : 10)
              })
          }, (x: number, i: number) => 'bd' + i.toString())
        }
        .width(172).height(50)
        .backgroundColor('#FEF5E9')
        .position({ x: 686, y: 950 })

        if (this.isNormal()) {
          // 分类卡精确热区
          ForEach(KP_TILES, (r: HomeHot) => {
            Row()
              .width(r.w).height(r.h)
              .borderRadius(40)
              .position({ x: r.left, y: r.top })
              .onClick(() => {
                this.onCatTap(r.cat);
              })
          }, (r: HomeHot) => r.cat)
        }
      }

      if (this.stateName() === 'daily') {
        this.WideBanner()
      }

      if (this.altMode()) {
        Stack({ alignContent: Alignment.TopStart }) {
          this.WideAltPanel()
        }
        .width(1536).height(742)
        .borderRadius({ topLeft: 46, topRight: 46 }).clip(true)
        .linearGradient({ angle: 180, colors: [['#FFFCF6', 0.0], ['#FFF9F1', 1.0]] })
        .position({ x: 0, y: KP_PANEL_TOP })
      }

      // 首页固定热区：品牌 / 家长 / 时长横幅
      Row()
        .width(322).height(94)
        .position({ x: 26, y: 18 })
        .onClick(() => {
          this.goPage(1);
        })
      Row()
        .width(176).height(94)
        .position({ x: 1334, y: 20 })
        .onClick(() => {
          this.onOpenParent();
        })
      if (this.isNormal()) {
        Row()
          .width(722).height(132)
          .position({ x: 106, y: 140 })
          .onClick(() => {
            this.popOpen = !this.popOpen;
          })
      }
      if (this.isNormal()) {
        ForEach(KP_DOT_X, (x: number, i: number) => {
          Row()
            .width(42).height(52)
            .position({ x: x - 21, y: KP_DOT_Y - 26 })
            .onClick(() => {
              this.goPage(i + 1);
            })
        }, (x: number, i: number) => 'hd' + i.toString())
      }

      if (this.stateName() === 'daily') {
        this.WideLockOverlay()
      }
      if (this.popOpen && this.canPop()) {
        Row()
          .width(1536).height(1024)
          .onClick(() => {
            this.popOpen = false;
          })
        this.WidePopover()
      }
    }
    .width(1536).height(1024)
    .gesture(
      PanGesture({ fingers: 1, direction: PanDirection.Horizontal, distance: 30 })
        .onActionEnd((event: GestureEvent) => {
          const dx: number = event.offsetX;
          if (dx < -48) {
            this.goPage(this.page + 1);
          } else if (dx > 48) {
            this.goPage(this.page - 1);
          }
        })
    )
  }

  build() {
    KpRoot() {
      if (this.isCompact()) {
        this.CompactBody()
      } else {
        this.WideBody()
      }
    }
  }
}
