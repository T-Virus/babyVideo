import { CATEGORIES, CategoryItem } from '../common/Categories';
import { CollectionItem, EpisodeItem, SettingsProfile, emptyCollection, emptySettings } from '../common/Models';
import { ceilMinutes, fmtDuration, visibleCollection, zoneColor } from '../common/Core';
import { RecentProgressItem, recentProgress } from '../common/WatchProgress';
import { CoverTile, EmptyStateCard, ScreenClass, screenClassOf, gridColumnsOf } from './Adaptive';
import {
  COLOR_BG,
  COLOR_CARD,
  COLOR_INK,
  COLOR_MUTED,
  COLOR_PRIMARY,
  COLOR_PRIMARY_DEEP,
  COLOR_PRIMARY_SOFT,
  COLOR_SUB,
  COLOR_TAG_BG,
  COLOR_YELLOW
} from '../common/Theme';

// 儿童端首页：大圆角卡片、蓝色主色、图标优先、空数据统一引导
// 与 Web app/page.tsx、Android HomeScreen 保持一致的布局与交互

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
  onOpenSettings: () => void = () => {};
  onOpenCollection: (id: string) => void = () => {};
  onEnd: (type: string) => void = () => {};
  onRefresh: () => void = () => {};
  @Prop activeCat: string = 'habit';
  @Prop favorites: string[] = [];
  @Prop progressRevision: number = 0;
  @State query: string = '';
  onSelectCat: (id: string) => void = () => {};
  onOpenPlayer: (eid: string) => void = () => {};

  private cls(): ScreenClass {
    return screenClassOf(this.winWidth);
  }

  private columns(): number {
    return gridColumnsOf(this.winWidth);
  }

  private visibleCollections(): CollectionItem[] {
    const out: CollectionItem[] = [];
    for (let i = 0; i < this.collections.length; i++) {
      const c: CollectionItem = this.collections[i];
      if (visibleCollection(c, this.settings.age, this.settings.zone, this.settings.paceOnly)) {
        out.push(c);
      }
    }
    return out;
  }

  private visibleCats(): CategoryItem[] {
    const vis: CollectionItem[] = this.visibleCollections();
    const out: CategoryItem[] = [];
    for (let i = 0; i < CATEGORIES.length; i++) {
      const cat: CategoryItem = CATEGORIES[i];
      let has: boolean = false;
      for (let j = 0; j < vis.length; j++) {
        if (vis[j].cat.indexOf(cat.id) >= 0) {
          has = true;
          break;
        }
      }
      if (has) {
        out.push(cat);
      }
    }
    return out;
  }

  private catCount(id: string): number {
    const vis: CollectionItem[] = this.visibleCollections();
    let n: number = 0;
    for (let i = 0; i < vis.length; i++) {
      if (vis[i].cat.indexOf(id) >= 0) {
        n++;
      }
    }
    return n;
  }

  private currentCat(): string {
    const cats: CategoryItem[] = this.visibleCats();
    for (let i = 0; i < cats.length; i++) {
      if (cats[i].id === this.activeCat) {
        return this.activeCat;
      }
    }
    return cats.length > 0 ? cats[0].id : '';
  }

  private shown(): CollectionItem[] {
    const cur: string = this.currentCat();
    const vis: CollectionItem[] = this.visibleCollections();
    const out: CollectionItem[] = [];
    if (cur.length === 0) {
      return out;
    }
    for (let i = 0; i < vis.length; i++) {
      if (vis[i].cat.indexOf(cur) >= 0) {
        out.push(vis[i]);
      }
    }
    return out;
  }

  private trimmedQuery(): string {
    return this.query.trim().toLowerCase();
  }

  private searchResults(): CollectionItem[] {
    const q: string = this.trimmedQuery();
    if (q.length === 0) {
      return [];
    }
    const vis: CollectionItem[] = this.visibleCollections();
    const out: CollectionItem[] = [];
    for (let i = 0; i < vis.length; i++) {
      if (vis[i].title.toLowerCase().indexOf(q) >= 0) {
        out.push(vis[i]);
      }
    }
    return out;
  }

  private recentCards(): RecentProgressItem[] {
    return recentProgress(this.episodes, this.visibleCollections(), 8);
  }

  private favoriteCards(): CollectionItem[] {
    const vis: CollectionItem[] = this.visibleCollections();
    const out: CollectionItem[] = [];
    for (let i = 0; i < vis.length; i++) {
      if (this.favorites.indexOf(vis[i].id) >= 0) {
        out.push(vis[i]);
      }
    }
    return out;
  }

  private collectionById(id: string): CollectionItem {
    for (let i = 0; i < this.collections.length; i++) {
      if (this.collections[i].id === id) {
        return this.collections[i];
      }
    }
    return emptyCollection();
  }

  private rowsOf(list: CollectionItem[]): CollectionItem[][] {
    const cols: number = this.columns();
    const out: CollectionItem[][] = [];
    for (let i = 0; i < list.length; i += cols) {
      const row: CollectionItem[] = [];
      for (let j = i; j < i + cols && j < list.length; j++) {
        row.push(list[j]);
      }
      out.push(row);
    }
    return out;
  }

  private rows(): CollectionItem[][] {
    return this.rowsOf(this.shown());
  }

  private spacers(n: number): number[] {
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      out.push(i);
    }
    return out;
  }

  private episodesOf(cid: string): EpisodeItem[] {
    const out: EpisodeItem[] = [];
    for (let i = 0; i < this.episodes.length; i++) {
      if (this.episodes[i].collectionId === cid) {
        out.push(this.episodes[i]);
      }
    }
    return out;
  }

  private totalDurationOf(cid: string): number {
    const eps: EpisodeItem[] = this.episodesOf(cid);
    let total: number = 0;
    for (let i = 0; i < eps.length; i++) {
      total += eps[i].duration;
    }
    return total;
  }

  private catNameOf(c: CollectionItem): string {
    for (let i = 0; i < c.cat.length; i++) {
      for (let j = 0; j < CATEGORIES.length; j++) {
        if (CATEGORIES[j].id === c.cat[i]) {
          return CATEGORIES[j].name;
        }
      }
    }
    return '';
  }

  @Builder
  Header() {
    Column() {
      Row({ space: 12 }) {
        Row() {
          Text('👶').fontSize(28)
        }
        .width(48).height(48).justifyContent(FlexAlign.Center)
        .backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(24)

        Column() {
          Text('宝宝 · ' + this.settings.age.years.toString() + '岁' + this.settings.age.months.toString() + '个月')
            .fontSize(20).fontWeight(600).fontColor(COLOR_INK)
            .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
          Row({ space: 8 }) {
            Text(this.settings.zone + '档')
              .fontSize(14).fontWeight(600).fontColor(Color.White)
              .backgroundColor(zoneColor(this.settings.zone)).borderRadius(12)
              .padding({ left: 10, right: 10, top: 4, bottom: 4 })
            Text('今天已看 ' + Math.floor(this.dailyUsedSec / 60).toString() + ' 分钟')
              .fontSize(14).fontWeight(600).fontColor(COLOR_SUB)
              .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
          }
          .alignItems(VerticalAlign.Center).margin({ top: 6 })
        }
        .alignItems(HorizontalAlign.Start).layoutWeight(1)

        Row() {
          Text('🔒').fontSize(18)
        }
        .width(48).height(48).justifyContent(FlexAlign.Center)
        .backgroundColor('#FFF4E5').borderRadius(24)
        .onClick(() => {
          this.onOpenSettings();
        })
      }
      .width('100%').alignItems(VerticalAlign.Center)

      Row() {
        Text('今日观看进度').fontSize(15).fontWeight(600).fontColor(COLOR_SUB)
        Blank()
        Text(this.dailyLocked ? '今天看完啦' : ('还能看 ' + ceilMinutes(this.remainDailySec).toString() + ' 分钟'))
          .fontSize(15).fontWeight(600).fontColor(this.dailyLocked ? COLOR_SUB : COLOR_PRIMARY_DEEP)
      }
      .width('100%').margin({ top: 14 }).alignItems(VerticalAlign.Center)

      Progress({
        value: this.dailyUsedSec,
        total: this.settings.dailyLimitSec > 0 ? this.settings.dailyLimitSec : 1,
        type: ProgressType.Linear
      })
        .width('100%').height(12).color(COLOR_YELLOW).backgroundColor('#E9E2D6').margin({ top: 8 })
    }
    .width('100%').padding(16).backgroundColor(COLOR_CARD).borderRadius(24)
    .shadow({ radius: 16, color: '#14263238', offsetX: 0, offsetY: 6 })
  }

  @Builder
  DailyBanner() {
    if (this.dailyLocked) {
      Row({ space: 8 }) {
        Text('🌙').fontSize(20)
        Text('今天的动画时间用完啦，明天再来吧')
          .fontSize(15).fontWeight(600).fontColor('#2E7D55')
      }
      .width('100%').padding({ left: 16, right: 16, top: 12, bottom: 12 })
      .backgroundColor('#E8F7EE').borderRadius(20).margin({ top: 12 })
      .alignItems(VerticalAlign.Center)
    }
  }

  @Builder
  CatChips() {
    Scroll() {
      Row({ space: 8 }) {
        ForEach(this.visibleCats(), (cat: CategoryItem) => {
          Row({ space: 6 }) {
            Text(cat.emoji).fontSize(20)
            Text(cat.name)
              .fontSize(16).fontWeight(600)
              .fontColor(cat.id === this.currentCat() ? COLOR_PRIMARY_DEEP : COLOR_SUB)
            Text(this.catCount(cat.id).toString())
              .fontSize(13).fontWeight(600)
              .fontColor(cat.id === this.currentCat() ? COLOR_PRIMARY_DEEP : COLOR_MUTED)
          }
          .height(48).padding({ left: 14, right: 14 })
          .backgroundColor(cat.id === this.currentCat() ? COLOR_PRIMARY_SOFT : COLOR_CARD)
          .borderRadius(16)
          .border({ width: 2, color: cat.id === this.currentCat() ? COLOR_PRIMARY : Color.Transparent })
          .onClick(() => {
            this.onSelectCat(cat.id);
          })
        }, (cat: CategoryItem) => cat.id)
      }
    }
    .scrollable(ScrollDirection.Horizontal)
    .scrollBar(BarState.Off)
    .width('100%')
    .margin({ top: 16 })
  }

  @Builder
  SearchBar() {
    Row({ space: 8 }) {
      Text('🔍').fontSize(20)
      TextInput({ text: this.query, placeholder: '搜索动画片' })
        .placeholderColor(COLOR_MUTED)
        .fontColor(COLOR_INK)
        .fontSize(16)
        .backgroundColor(Color.Transparent)
        .layoutWeight(1)
        .height(40)
        .onChange((v: string) => {
          this.query = v;
        })
      if (this.query.length > 0) {
        Row() {
          Text('✕').fontSize(16).fontWeight(FontWeight.Bold).fontColor(COLOR_PRIMARY_DEEP)
        }
        .width(36).height(36).justifyContent(FlexAlign.Center)
        .backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(18)
        .onClick(() => {
          this.query = '';
        })
      }
    }
    .width('100%').padding({ left: 12, right: 12, top: 6, bottom: 6 })
    .backgroundColor(COLOR_CARD).borderRadius(20)
    .alignItems(VerticalAlign.Center)
    .margin({ top: 12 })
  }

  @Builder
  RecentRail() {
    Column() {
      Text('🕒 最近播放')
        .fontSize(17).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
        .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        .width('100%').margin({ bottom: 8 })
      Scroll() {
        Row({ space: 12 }) {
          ForEach(this.recentCards(), (item: RecentProgressItem) => {
            Column() {
              CoverTile({
                serverBase: this.serverBase,
                cover: item.episode.cover ?? '',
                fallbackCover: this.collectionById(item.entry.collectionId).cover,
                emoji: item.episode.emoji ?? this.collectionById(item.entry.collectionId).emoji,
                from: this.collectionById(item.entry.collectionId).from,
                to: this.collectionById(item.entry.collectionId).to,
                orientation: this.collectionById(item.entry.collectionId).orientation,
                badge: '第 ' + item.episode.no.toString() + ' 集',
                emojiSize: 30,
                radius: 0,
                fixedHeight: 84
              })
              Column() {
                Text(this.collectionById(item.entry.collectionId).title)
                  .fontSize(14).fontWeight(600).fontColor(COLOR_INK)
                  .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
                  .width('100%')
                Stack({ alignContent: Alignment.Start }) {
                  Row()
                    .width('100%').height(6).borderRadius(3).backgroundColor('#E6F2FF')
                  Row()
                    .width((item.entry.durationSec > 0
                      ? Math.min(100, Math.round(item.entry.posSec * 100 / item.entry.durationSec)) : 0) + '%')
                    .height(6).borderRadius(3).backgroundColor(COLOR_PRIMARY)
                }
                .width('100%').margin({ top: 6 })
              }
              .width('100%').padding({ left: 10, right: 10, top: 8, bottom: 8 })
            }
            .width(152).height(140).backgroundColor(COLOR_CARD)
            .borderRadius(20).clip(true)
            .shadow({ radius: 12, color: '#14263238', offsetX: 0, offsetY: 4 })
            .onClick(() => {
              if (this.dailyLocked) {
                this.onEnd('daily');
              } else {
                this.onOpenPlayer(item.episodeId);
              }
            })
          }, (item: RecentProgressItem) => item.episodeId)
        }
      }
      .scrollable(ScrollDirection.Horizontal)
      .scrollBar(BarState.Off)
      .width('100%')
    }
    .width('100%').margin({ bottom: 14 })
  }

  @Builder
  FavoriteRail() {
    Column() {
      Text('⭐ 我的收藏')
        .fontSize(17).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
        .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        .width('100%').margin({ bottom: 8 })
      Scroll() {
        Row({ space: 12 }) {
          ForEach(this.favoriteCards(), (c: CollectionItem) => {
            Column() {
              CoverTile({
                serverBase: this.serverBase,
                cover: c.cover,
                emoji: c.emoji,
                from: c.from,
                to: c.to,
                orientation: c.orientation,
                emojiSize: 30,
                radius: 0,
                fixedHeight: 84
              })
              Text(c.title)
                .fontSize(14).fontWeight(600).fontColor(COLOR_INK)
                .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
                .width('100%').padding({ left: 10, right: 10, top: 8, bottom: 8 })
            }
            .width(152).height(126).backgroundColor(COLOR_CARD)
            .borderRadius(20).clip(true)
            .shadow({ radius: 12, color: '#14263238', offsetX: 0, offsetY: 4 })
            .onClick(() => {
              if (this.dailyLocked) {
                this.onEnd('daily');
              } else {
                this.onOpenCollection(c.id);
              }
            })
          }, (c: CollectionItem) => c.id)
        }
      }
      .scrollable(ScrollDirection.Horizontal)
      .scrollBar(BarState.Off)
      .width('100%')
    }
    .width('100%').margin({ bottom: 14 })
  }

  @Builder
  DisabledBadge() {
    Stack({ alignContent: Alignment.Center }) {
      Column()
        .width(56).height(56).borderRadius(28)
        .backgroundColor('#FFFFFF')
        .shadow({ radius: 14, color: '#26263238', offsetX: 0, offsetY: 3 })
      Column()
        .width(44).height(44).borderRadius(22)
        .border({ width: 4, color: '#D93934' })
      Column()
        .width(31).height(4).borderRadius(2)
        .backgroundColor('#D93934')
        .rotate({ angle: -45 })
    }
    .width(56).height(56)
    .hitTestBehavior(HitTestMode.Transparent)
  }

  @Builder
  Card(c: CollectionItem) {
    Column() {
      Stack({ alignContent: Alignment.Center }) {
        CoverTile({
          serverBase: this.serverBase,
          cover: c.cover,
          emoji: c.emoji,
          from: c.from,
          to: c.to,
          orientation: c.orientation,
          badge: this.episodesOf(c.id).length > 0 ? this.episodesOf(c.id).length.toString() + ' 集' : '待添加',
          duration: this.episodesOf(c.id).length > 0 && this.totalDurationOf(c.id) > 0
            ? fmtDuration(this.totalDurationOf(c.id)) : '',
          emojiSize: 48,
          radius: 0,
          fixedHeight: this.cls() === ScreenClass.Compact ? 132 : 152
        })
        if (this.dailyLocked) {
          this.DisabledBadge()
        }
      }
      .width('100%')
      .height(this.cls() === ScreenClass.Compact ? 132 : 152)

      Column() {
        Text(c.title)
          .fontSize(16)
          .fontWeight(600).fontColor(COLOR_INK)
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
          .textAlign(TextAlign.Start).width('100%')
      }
      .width('100%')
      .height(this.cls() === ScreenClass.Compact ? 48 : 52)
      .justifyContent(FlexAlign.Center)
      .alignItems(HorizontalAlign.Start)
      .padding({ left: this.cls() === ScreenClass.Compact ? 12 : 14, right: this.cls() === ScreenClass.Compact ? 12 : 14 })
    }
    .width('100%')
    .height(this.cls() === ScreenClass.Compact ? 180 : 204)
    .backgroundColor(COLOR_CARD)
    .borderRadius(24)
    .clip(true)
    .shadow({ radius: 16, color: '#14263238', offsetX: 0, offsetY: 6 })
    .onClick(() => {
      if (this.dailyLocked) {
        this.onEnd('daily');
      } else {
        this.onOpenCollection(c.id);
      }
    })
  }

  @Builder
  Grid(list: CollectionItem[]) {
    Column({ space: 12 }) {
      ForEach(this.rowsOf(list), (row: CollectionItem[], idx: number) => {
        Row({ space: 12 }) {
          ForEach(row, (c: CollectionItem) => {
            this.Card(c)
          }, (c: CollectionItem) => c.id)
          if (row.length < this.columns()) {
            ForEach(this.spacers(this.columns() - row.length), (s: number, i: number) => {
              Blank().layoutWeight(1)
            }, (s: number, i: number) => i.toString())
          }
        }
        .width('100%').alignItems(VerticalAlign.Top)
      }, (row: CollectionItem[], idx: number) => idx.toString() + '-' + row[0].id)
    }
    .width('100%')
  }

  build() {
    // 固定视口：整页不滚动，顶栏/状态/搜索/分类固定，仅卡片列表内部滚动
    Column() {
      this.Header()
      this.DailyBanner()
      this.SearchBar()

      if (this.trimmedQuery().length === 0 && this.visibleCats().length > 0) {
        this.CatChips()
      }

      // 分类栏已包含分类与数量，不再重复分区标题
      Scroll() {
        Column() {
          if (this.trimmedQuery().length > 0) {
            if (this.searchResults().length > 0) {
              this.Grid(this.searchResults())
            } else {
              EmptyStateCard({
                icon: '🔍',
                title: '没有找到相关动画',
                desc: '换个关键词试试，或到管理后台添加新合集'
              })
                .margin({ top: 12 })
            }
          } else {
            if (this.recentCards().length > 0) {
              this.RecentRail()
            }
            if (this.favoriteCards().length > 0) {
              this.FavoriteRail()
            }
            if (this.collections.length === 0) {
              EmptyStateCard({
                icon: '📭',
                title: '还没有可看的动画',
                desc: '请前往管理后台新建合集、添加分集并上传视频，添加完成后这里会自动显示。',
                steps: ['① 新建合集', '② 添加分集', '③ 上传视频'],
                action: '↻ 刷新内容',
                onAction: (): void => {
                  this.onRefresh();
                }
              })
                .margin({ top: 12 })
            } else if (this.shown().length === 0) {
              EmptyStateCard({
                icon: '☁️',
                title: '当前分类还没有可看的合集',
                desc: '换个分类看看，或在管理后台添加适合宝宝的动画'
              })
                .margin({ top: 12 })
            } else {
              this.Grid(this.shown())
            }
          }
        }
        .width('100%').padding({ bottom: 12 })
      }
      .layoutWeight(1)
      .width('100%')
      .scrollBar(BarState.Off)
      .margin({ top: 14 })
    }
    .width('100%').height('100%')
    .padding({
      left: this.cls() === ScreenClass.Compact ? 16 : 24,
      right: this.cls() === ScreenClass.Compact ? 16 : 24,
      top: 12,
      bottom: 12
    })
    .backgroundColor(COLOR_BG)
  }
}
