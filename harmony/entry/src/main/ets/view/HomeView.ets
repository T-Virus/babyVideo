import { CATEGORIES, CategoryItem } from '../common/Categories';
import { CollectionItem, EpisodeItem, SettingsProfile, emptySettings } from '../common/Models';
import { ceilMinutes, visibleCollection, zoneColor } from '../common/Core';

// 儿童端首页：宝宝信息 + 今日进度 + 分类 + 合集宫格

@Component
export struct HomeView {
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
  @State activeCat: string = 'habit';

  private absolute(path: string): string {
    if (path.length === 0) {
      return '';
    }
    if (path.startsWith('http://') || path.startsWith('https://')) {
      return path;
    }
    return this.serverBase + path;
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
    const out: CollectionItem[][] = [];
    for (let i = 0; i < list.length; i += 2) {
      const row: CollectionItem[] = [];
      row.push(list[i]);
      if (i + 1 < list.length) {
        row.push(list[i + 1]);
      }
      out.push(row);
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

  private currentCatName(): string {
    const cur: string = this.currentCat();
    for (let i = 0; i < CATEGORIES.length; i++) {
      if (CATEGORIES[i].id === cur) {
        return CATEGORIES[i].emoji + ' ' + CATEGORIES[i].name + '合集';
      }
    }
    return '合集';
  }

  @Builder
  Header() {
    Column() {
      Row() {
        Row() {
          Text('👶').fontSize(26)
        }
        .width(50).height(50).justifyContent(FlexAlign.Center).backgroundColor('#FFF3E4').borderRadius(18)

        Column() {
          Text('宝宝 · ' + this.settings.age.years.toString() + '岁' + this.settings.age.months.toString() + '个月')
            .fontSize(19).fontWeight(FontWeight.ExtraBold).fontColor('#2D2A26')
            .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
          Text(this.settings.zone + '档')
            .fontSize(12).fontWeight(FontWeight.Bold).fontColor(Color.White)
            .backgroundColor(zoneColor(this.settings.zone)).borderRadius(999)
            .padding({ left: 10, right: 10, top: 3, bottom: 3 }).margin({ top: 4 })
        }
        .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 12 })

        Row() {
          Text('⚙️').fontSize(20)
        }
        .width(44).height(44).justifyContent(FlexAlign.Center).backgroundColor('#FFF3E4').borderRadius(14)
        .onClick(() => {
          this.onOpenSettings();
        })
      }
      .width('100%').alignItems(VerticalAlign.Center)

      Row() {
        Text('今天已看 ' + Math.floor(this.dailyUsedSec / 60).toString() + ' 分钟')
          .fontSize(13).fontWeight(FontWeight.Bold).fontColor('#9A9388')
        Blank()
        Text(this.dailyLocked ? '今天看完啦' : ('还能看 ' + ceilMinutes(this.remainDailySec).toString() + ' 分钟'))
          .fontSize(13).fontWeight(FontWeight.Bold).fontColor(this.dailyLocked ? '#9A9388' : '#FF7F2A')
      }
      .width('100%').margin({ top: 16 })

      Progress({
        value: this.dailyUsedSec,
        total: this.settings.dailyLimitSec > 0 ? this.settings.dailyLimitSec : 1,
        type: ProgressType.Linear
      })
        .width('100%').height(14).color('#FF9F43').backgroundColor('#FFE7CC').margin({ top: 8 })
    }
    .width('100%').padding(16).backgroundColor(Color.White).borderRadius(26)
  }

  @Builder
  CatChips() {
    Scroll() {
      Row({ space: 8 }) {
        ForEach(this.visibleCats(), (cat: CategoryItem) => {
          Column() {
            Text(cat.emoji).fontSize(20)
            Text(cat.name).fontSize(12).fontWeight(FontWeight.Bold).fontColor(cat.color).margin({ top: 2 })
          }
          .padding({ left: 16, right: 16, top: 8, bottom: 8 })
          .backgroundColor(cat.id === this.currentCat() ? Color.White : '#B3FFFFFF')
          .borderRadius(18)
          .border({ width: cat.id === this.currentCat() ? 2 : 0, color: cat.color })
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
      Stack() {
        if (c.cover.length > 0) {
          Image(this.absolute(c.cover)).width('100%').height('100%').objectFit(ImageFit.Cover)
        } else {
          Text(c.emoji).fontSize(42)
        }
        Text(this.episodesOf(c.id).length > 0 ? this.episodesOf(c.id).length.toString() + ' 集' : '还没有内容')
          .fontSize(11).fontWeight(FontWeight.Bold).fontColor('#B82D2A26')
          .backgroundColor('#E0FFFFFF').borderRadius(10)
          .padding({ left: 8, right: 8, top: 3, bottom: 3 })
          .align(Alignment.TopEnd).margin({ top: 8, right: 8 })
      }
      .width('100%').aspectRatio(16 / 9)
      .borderRadius({ topLeft: 22, topRight: 22 })
      .clip(true)
      .linearGradient({ angle: 135, colors: [[c.from, 0.0], [c.to, 1.0]] })

      Column() {
        Text(c.title).fontSize(16).fontWeight(FontWeight.ExtraBold).fontColor('#2D2A26')
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        Text(c.desc).fontSize(12).fontColor('#9A9388')
          .maxLines(2).textOverflow({ overflow: TextOverflow.Ellipsis }).margin({ top: 4 })
        Text(c.zones.join(' · ') + (c.pace !== '正常' ? ' · ' + c.pace : ''))
          .fontSize(11).fontWeight(FontWeight.Bold).fontColor('#FF7F2A').margin({ top: 8 })
      }
      .width('100%').alignItems(HorizontalAlign.Start).padding({ left: 12, right: 12, top: 10, bottom: 12 })
    }
    .layoutWeight(1)
    .backgroundColor(Color.White)
    .borderRadius(22)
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
    Scroll() {
      Column() {
        this.Header()

        if (this.dailyLocked) {
          Text('🌙 今天的动画时间用完啦，明天再来吧')
            .fontSize(14).fontWeight(FontWeight.Bold).fontColor('#0E9F7E')
            .width('100%').padding({ left: 16, right: 16, top: 12, bottom: 12 })
            .backgroundColor('#EAF9F4').borderRadius(20).margin({ top: 12 })
        }

        this.CatChips()

        Row() {
          Text(this.currentCatName()).fontSize(19).fontWeight(FontWeight.ExtraBold).fontColor('#2D2A26')
          Blank()
          Text('共 ' + this.shown().length.toString() + ' 个合集')
            .fontSize(12).fontWeight(FontWeight.Bold).fontColor('#9A9388')
        }
        .width('100%').alignItems(VerticalAlign.Bottom).margin({ top: 16 })

        Column({ space: 12 }) {
          ForEach(this.rows(), (row: CollectionItem[], idx: number) => {
            Row({ space: 12 }) {
              ForEach(row, (c: CollectionItem) => {
                this.Card(c)
              }, (c: CollectionItem) => c.id)
              if (row.length === 1) {
                Blank()
              }
            }
            .width('100%').alignItems(VerticalAlign.Top)
          }, (row: CollectionItem[], idx: number) => idx.toString() + '-' + row[0].id)
        }
        .width('100%').margin({ top: 12 })

        if (this.shown().length === 0) {
          Column() {
            Text('☁️').fontSize(48)
            Text('这个分类还没有合集哦')
              .fontSize(15).fontWeight(FontWeight.Bold).fontColor('#9A9388').margin({ top: 10 })
          }
          .width('100%').padding({ top: 48, bottom: 48 })
        }

        Text('内容来自家庭服务端 · 无广告')
          .fontSize(12).fontColor('#9A9388').width('100%').textAlign(TextAlign.Center).margin({ top: 16 })
      }
      .width('100%').padding({ left: 16, right: 16, top: 12, bottom: 24 })
    }
    .width('100%').height('100%').backgroundColor('#FDF7EF').scrollBar(BarState.Off)
  }
}
