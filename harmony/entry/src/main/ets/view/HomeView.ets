import { CATEGORIES, CategoryItem } from '../common/Categories';
import { CollectionItem, EpisodeItem, SettingsProfile, emptySettings } from '../common/Models';
import { ceilMinutes, fmtDuration, visibleCollection, zoneColor } from '../common/Core';
import { CoverTile, EmptyStateCard, ScreenClass, screenClassOf, gridColumnsOf } from './Adaptive';
import {
  COLOR_BG,
  COLOR_CARD,
  COLOR_INK,
  COLOR_LINE,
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
  @State activeCat: string = 'habit';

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

  private rows(): CollectionItem[][] {
    const list: CollectionItem[] = this.shown();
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

  private currentCatName(): string {
    const cur: string = this.currentCat();
    for (let i = 0; i < CATEGORIES.length; i++) {
      if (CATEGORIES[i].id === cur) {
        return CATEGORIES[i].emoji + ' ' + CATEGORIES[i].name + '合集';
      }
    }
    return '全部合集';
  }

  @Builder
  Header() {
    Column() {
      Row({ space: 12 }) {
        Row() {
          Text('👶').fontSize(28)
        }
        .width(56).height(56).justifyContent(FlexAlign.Center)
        .backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(28)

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

        Row({ space: 4 }) {
          Text('🔒').fontSize(14)
          Text('家长中心').fontSize(14).fontWeight(600).fontColor(COLOR_INK)
        }
        .height(48).padding({ left: 12, right: 12 })
        .backgroundColor(COLOR_CARD).borderRadius(16)
        .border({ width: 1, color: COLOR_LINE })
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
        .width('100%').height(12).color(COLOR_YELLOW).backgroundColor('#F3EFE6').margin({ top: 8 })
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
      .backgroundColor('#EAF8F0').borderRadius(20).margin({ top: 12 })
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
            this.activeCat = cat.id;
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
  Card(c: CollectionItem) {
    Column() {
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
        fixedHeight: this.cls() === ScreenClass.Compact ? 128 : 156
      })

      Column() {
        Text(c.title).fontSize(17).fontWeight(600).fontColor(COLOR_INK)
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        Text(c.desc.length > 0 ? c.desc : '适合宝宝的动画合集')
          .fontSize(13).fontColor(COLOR_SUB)
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis }).margin({ top: 3 })
        Row({ space: 6 }) {
          if (this.catNameOf(c).length > 0) {
            Text(this.catNameOf(c))
              .fontSize(12).fontWeight(600).fontColor(COLOR_PRIMARY_DEEP)
              .backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(12)
              .padding({ left: 8, right: 8, top: 3, bottom: 3 })
          }
          if (c.zones.length > 0) {
            Text(c.zones[0])
              .fontSize(12).fontWeight(600).fontColor(zoneColor(c.zones[0]))
              .backgroundColor(COLOR_TAG_BG).borderRadius(12)
              .padding({ left: 8, right: 8, top: 3, bottom: 3 })
          }
          if (c.pace !== '正常') {
            Text(c.pace)
              .fontSize(12).fontWeight(600).fontColor('#8A5A00')
              .backgroundColor('#FFF4D6').borderRadius(12)
              .padding({ left: 8, right: 8, top: 3, bottom: 3 })
          }
        }
        .width('100%').margin({ top: 4 })
      }
      .width('100%')
      .height(this.cls() === ScreenClass.Compact ? 124 : 132)
      .alignItems(HorizontalAlign.Start)
      .padding({ left: 12, right: 12, top: 10, bottom: 10 })
    }
    .width('100%')
    .height(this.cls() === ScreenClass.Compact ? 252 : 288)
    .backgroundColor(COLOR_CARD)
    .borderRadius(24)
    .clip(true)
    .shadow({ radius: 16, color: '#14263238', offsetX: 0, offsetY: 6 })
    .opacity(this.dailyLocked ? 0.55 : 1)
    .onClick(() => {
      if (this.dailyLocked) {
        this.onEnd('daily');
      } else {
        this.onOpenCollection(c.id);
      }
    })
  }

  build() {
    // 固定视口：整页不滚动，顶栏/状态/分类/标题固定，仅卡片列表内部滚动
    Column() {
      Column() {
        Text('宝宝专属动画').fontSize(14).fontWeight(600).fontColor(COLOR_MUTED)
        Text('宝宝动画').fontSize(26).fontWeight(FontWeight.Bold).fontColor(COLOR_INK).margin({ top: 2 })
      }
      .width('100%').alignItems(HorizontalAlign.Start).margin({ bottom: 10 })

      this.Header()
      this.DailyBanner()

      if (this.visibleCats().length > 0) {
        this.CatChips()
      }

      Row() {
        Text(this.currentCatName()).fontSize(20).fontWeight(700).fontColor(COLOR_INK)
        Blank()
        Text('共 ' + this.shown().length.toString() + ' 个合集')
          .fontSize(14).fontWeight(600).fontColor(COLOR_SUB)
      }
      .width('100%').alignItems(VerticalAlign.Bottom).margin({ top: 12 })

      Scroll() {
        Column() {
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
            Column({ space: 12 }) {
              ForEach(this.rows(), (row: CollectionItem[], idx: number) => {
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
        }
        .width('100%').padding({ bottom: 12 })
      }
      .layoutWeight(1)
      .width('100%')
      .scrollBar(BarState.Off)
      .margin({ top: 10 })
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
