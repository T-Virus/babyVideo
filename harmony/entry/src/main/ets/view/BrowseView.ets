import { CollectionItem, EpisodeItem, SettingsProfile, emptySettings } from '../common/Models';
import { visibleCollection } from '../common/Core';
import { CATEGORIES, CategoryItem } from '../common/Categories';
import {
  VBackButton,
  VCollectionCard,
  VEmptyState,
  chunkCollections,
  kidCatColor,
  rowFillers
} from './KidUi';
import {
  COLOR_BG,
  COLOR_INK,
  COLOR_SUB
} from '../common/Theme';

// ============================================================
// 浏览类页面（V2 极简版）：分类入口 / 分类内合集列表 / 我喜欢的故事
// 与 Web /app/categories、/app/category/[id]、/app/favorites 及 Android KidBrowse.kt 一致
// ============================================================

@Builder
function BrowseHeader(title: string, subtitle: string, onBack: () => void) {
  Row() {
    VBackButton({
      onTap: () => {
        onBack();
      }
    })
    Column() {
      Text(title)
        .fontSize(24).fontWeight(FontWeight.ExtraBold).fontColor(COLOR_INK)
        .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
      Text(subtitle)
        .fontSize(13).fontWeight(600).fontColor(COLOR_SUB).margin({ top: 2 })
    }
    .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 12 })
  }
  .width('100%').alignItems(VerticalAlign.Center)
}

/** 分类入口：7 个大图标卡片 */
@Component
export struct CategoriesView {
  @StorageProp('winWidth') winWidth: number = 360;
  onBack: () => void = () => {};
  onOpenCategory: (id: string) => void = () => {};

  private pad(): number {
    return this.winWidth >= 640 ? 24 : 16;
  }

  private rows(): CategoryItem[][] {
    const out: CategoryItem[][] = [];
    for (let i: number = 0; i < CATEGORIES.length; i += 2) {
      const row: CategoryItem[] = [CATEGORIES[i]];
      if (i + 1 < CATEGORIES.length) {
        row.push(CATEGORIES[i + 1]);
      }
      out.push(row);
    }
    return out;
  }

  private rowKey(row: CategoryItem[], idx: number): string {
    return idx.toString() + '-' + row[0].id;
  }

  build() {
    Column() {
      Scroll() {
        Column() {
          BrowseHeader('想看哪一种？', '点一个图案就好', this.onBack)

          Column({ space: 12 }) {
            ForEach(this.rows(), (row: CategoryItem[], idx: number) => {
              Row({ space: 12 }) {
                ForEach(row, (cat: CategoryItem) => {
                  Column() {
                    Text(cat.emoji).fontSize(40)
                    Text(cat.name)
                      .fontSize(18).fontWeight(FontWeight.ExtraBold).fontColor(COLOR_INK)
                      .margin({ top: 22 })
                  }
                  .layoutWeight(1).constraintSize({ minHeight: 140 })
                  .padding(14).alignItems(HorizontalAlign.Start)
                  .backgroundColor(kidCatColor(cat.id)).borderRadius(24)
                  .onClick(() => {
                    this.onOpenCategory(cat.id);
                  })
                }, (cat: CategoryItem) => cat.id)
                if (row.length < 2) {
                  Column() {
                  }
                  .layoutWeight(1)
                }
              }
              .width('100%').alignItems(VerticalAlign.Top)
            }, (row: CategoryItem[], idx: number) => this.rowKey(row, idx))
          }
          .width('100%').margin({ top: 16 })
        }
        .width('100%').alignItems(HorizontalAlign.Start)
        .padding({ left: this.pad(), right: this.pad(), top: 20, bottom: 28 })
      }
      .width('100%').layoutWeight(1).scrollBar(BarState.Off)
    }
    .width('100%').height('100%').backgroundColor(COLOR_BG)
  }
}

/** 分类内合集列表：2 列（宽屏 3 列）大封面卡 */
@Component
export struct CategoryView {
  @StorageProp('winWidth') winWidth: number = 360;
  @Prop serverBase: string = '';
  @Prop categoryId: string = '';
  @Prop collections: CollectionItem[] = [];
  @Prop episodes: EpisodeItem[] = [];
  @Prop settings: SettingsProfile = emptySettings();
  @Prop dailyLocked: boolean = false;
  onBack: () => void = () => {};
  onOpenCollection: (cid: string) => void = () => {};
  onEnd: (type: string) => void = () => {};

  private pad(): number {
    return this.winWidth >= 640 ? 24 : 16;
  }

  private cols(): number {
    return this.winWidth >= 600 ? 3 : 2;
  }

  private titleOf(): string {
    for (let i: number = 0; i < CATEGORIES.length; i++) {
      if (CATEGORIES[i].id === this.categoryId) {
        return CATEGORIES[i].emoji + ' ' + CATEGORIES[i].name;
      }
    }
    return '分类';
  }

  private visible(): CollectionItem[] {
    const out: CollectionItem[] = [];
    for (let i: number = 0; i < this.collections.length; i++) {
      const c: CollectionItem = this.collections[i];
      if (c.cat.indexOf(this.categoryId) >= 0 &&
        visibleCollection(c, this.settings.age, this.settings.zone, this.settings.paceOnly)) {
        out.push(c);
      }
    }
    return out;
  }

  private rows(): CollectionItem[][] {
    return chunkCollections(this.visible(), this.cols());
  }

  private rowKey(row: CollectionItem[], idx: number): string {
    return idx.toString() + '-' + row[0].id;
  }

  private countOf(cid: string): number {
    let n: number = 0;
    for (let i: number = 0; i < this.episodes.length; i++) {
      const ep: EpisodeItem = this.episodes[i];
      if (ep.collectionId === cid && ep.playable && ep.file.length > 0) {
        n++;
      }
    }
    return n;
  }

  build() {
    Column() {
      Scroll() {
        Column() {
          BrowseHeader(this.titleOf(), '选一个故事来看看', this.onBack)

          if (this.visible().length === 0) {
            VEmptyState({
              icon: '☁️',
              title: '这里还没有适合的故事',
              desc: '换一种看看，或者请家长在后台添加新的动画。'
            })
          } else {
            Column({ space: 14 }) {
              ForEach(this.rows(), (row: CollectionItem[], idx: number) => {
                Row({ space: 12 }) {
                  ForEach(row, (c: CollectionItem) => {
                    Column() {
                      VCollectionCard({
                        serverBase: this.serverBase,
                        collection: c,
                        count: this.countOf(c.id),
                        locked: this.dailyLocked,
                        coverHeight: this.cols() === 2 ? 172 : 200,
                        onTap: () => {
                          if (this.dailyLocked) {
                            this.onEnd('daily');
                          } else {
                            this.onOpenCollection(c.id);
                          }
                        }
                      })
                    }
                    .layoutWeight(1)
                  }, (c: CollectionItem) => c.id)
                  ForEach(rowFillers(row.length, this.cols()), (s: number, i: number) => {
                    Column() {
                    }
                    .layoutWeight(1)
                  }, (s: number, i: number) => i.toString())
                }
                .width('100%').alignItems(VerticalAlign.Top)
              }, (row: CollectionItem[], idx: number) => this.rowKey(row, idx))
            }
            .width('100%').margin({ top: 16 })
          }
        }
        .width('100%').alignItems(HorizontalAlign.Start)
        .padding({ left: this.pad(), right: this.pad(), top: 20, bottom: 28 })
      }
      .width('100%').layoutWeight(1).scrollBar(BarState.Off)
    }
    .width('100%').height('100%').backgroundColor(COLOR_BG)
  }
}

/** 我喜欢的故事：仅展示当前可见的收藏合集 */
@Component
export struct FavoritesView {
  @StorageProp('winWidth') winWidth: number = 360;
  @Prop serverBase: string = '';
  @Prop collections: CollectionItem[] = [];
  @Prop episodes: EpisodeItem[] = [];
  @Prop settings: SettingsProfile = emptySettings();
  @Prop favorites: string[] = [];
  @Prop dailyLocked: boolean = false;
  onBack: () => void = () => {};
  onOpenCollection: (cid: string) => void = () => {};
  onEnd: (type: string) => void = () => {};

  private pad(): number {
    return this.winWidth >= 640 ? 24 : 16;
  }

  private cols(): number {
    return this.winWidth >= 600 ? 3 : 2;
  }

  private visible(): CollectionItem[] {
    const out: CollectionItem[] = [];
    for (let i: number = 0; i < this.favorites.length; i++) {
      const id: string = this.favorites[i];
      for (let j: number = 0; j < this.collections.length; j++) {
        const c: CollectionItem = this.collections[j];
        if (c.id === id &&
          visibleCollection(c, this.settings.age, this.settings.zone, this.settings.paceOnly)) {
          out.push(c);
          break;
        }
      }
    }
    return out;
  }

  private rows(): CollectionItem[][] {
    return chunkCollections(this.visible(), this.cols());
  }

  private rowKey(row: CollectionItem[], idx: number): string {
    return idx.toString() + '-' + row[0].id;
  }

  private countOf(cid: string): number {
    let n: number = 0;
    for (let i: number = 0; i < this.episodes.length; i++) {
      const ep: EpisodeItem = this.episodes[i];
      if (ep.collectionId === cid && ep.playable && ep.file.length > 0) {
        n++;
      }
    }
    return n;
  }

  build() {
    Column() {
      Scroll() {
        Column() {
          BrowseHeader('我喜欢的故事', '收藏起来的动画', this.onBack)

          if (this.visible().length === 0) {
            VEmptyState({
              icon: '⭐',
              title: '还没有喜欢的故事',
              desc: '在故事页面点一下小星星，喜欢的故事就会出现在这里啦。'
            })
          } else {
            Column({ space: 14 }) {
              ForEach(this.rows(), (row: CollectionItem[], idx: number) => {
                Row({ space: 12 }) {
                  ForEach(row, (c: CollectionItem) => {
                    Column() {
                      VCollectionCard({
                        serverBase: this.serverBase,
                        collection: c,
                        count: this.countOf(c.id),
                        locked: this.dailyLocked,
                        coverHeight: this.cols() === 2 ? 172 : 200,
                        onTap: () => {
                          if (this.dailyLocked) {
                            this.onEnd('daily');
                          } else {
                            this.onOpenCollection(c.id);
                          }
                        }
                      })
                    }
                    .layoutWeight(1)
                  }, (c: CollectionItem) => c.id)
                  ForEach(rowFillers(row.length, this.cols()), (s: number, i: number) => {
                    Column() {
                    }
                    .layoutWeight(1)
                  }, (s: number, i: number) => i.toString())
                }
                .width('100%').alignItems(VerticalAlign.Top)
              }, (row: CollectionItem[], idx: number) => this.rowKey(row, idx))
            }
            .width('100%').margin({ top: 16 })
          }
        }
        .width('100%').alignItems(HorizontalAlign.Start)
        .padding({ left: this.pad(), right: this.pad(), top: 20, bottom: 28 })
      }
      .width('100%').layoutWeight(1).scrollBar(BarState.Off)
    }
    .width('100%').height('100%').backgroundColor(COLOR_BG)
  }
}
