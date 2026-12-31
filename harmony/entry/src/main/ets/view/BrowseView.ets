import { CollectionItem, EpisodeItem, SettingsProfile, emptySettings } from '../common/Models';
import { ceilMinutes, visibleCollection } from '../common/Core';
import {
  KID_CAT_ORDER,
  KidCat,
  KidCatHero,
  KidLibraryCard,
  KidPanelFoot,
  KidSkyBg,
  KidState,
  KidSubHeader,
  KidTile,
  kidCat,
  kidCatOfCollection
} from './KidV3';
import {
  K3_INK,
  K3_PAPER_BOTTOM,
  K3_PAPER_TOP,
  K3_SKY_MID
} from '../common/Theme';

// ============================================================
// 浏览类页面（V3 原型主题）：分类入口 / 分类内合集列表 / 我的收藏
// 天空头部 + 圆角纸面面板 + 分类头图 + 2 列合集卡片网格 + 底部时间脚注
// 数据仍走 visibleCollection，不改业务规则
// ============================================================

@Component
export struct CategoriesView {
  @StorageProp('winWidth') winWidth: number = 360;
  onBack: () => void = () => {};
  onOpenCategory: (id: string) => void = () => {};
  onOpenFavorites: () => void = () => {};
  onOpenParent: () => void = () => {};

  private pad(): number {
    return this.winWidth >= 640 ? 24 : 16;
  }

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

  private rowKey(row: string[], idx: number): string {
    return idx.toString() + '-' + row[0];
  }

  build() {
    Stack({ alignContent: Alignment.Top }) {
      KidSkyBg()

      Column() {
        KidSubHeader({
          eyebrow: '全部动画',
          title: '想看哪一种？',
          showParent: true,
          onBack: () => {
            this.onBack();
          },
          onOpenParent: () => {
            this.onOpenParent();
          }
        })

        Scroll() {
          Column() {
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
            }, (row: string[], idx: number) => this.rowKey(row, idx))
          }
          .width('100%').padding({ left: 14, right: 14, top: 14, bottom: 16 })
        }
        .width('100%').layoutWeight(1).scrollBar(BarState.Off)
        .borderRadius({ topLeft: 28, topRight: 28 })
        .linearGradient({ angle: 180, colors: [[K3_PAPER_TOP, 0.0], [K3_PAPER_BOTTOM, 1.0]] })
      }
      .width('100%').height('100%').padding({ left: this.pad(), right: this.pad(), top: 8 })
    }
    .width('100%').height('100%').backgroundColor(K3_SKY_MID)
  }
}

/** 分类内合集列表 */
@Component
export struct CategoryView {
  @StorageProp('winWidth') winWidth: number = 360;
  @Prop serverBase: string = '';
  @Prop categoryId: string = '';
  @Prop collections: CollectionItem[] = [];
  @Prop episodes: EpisodeItem[] = [];
  @Prop settings: SettingsProfile = emptySettings();
  @Prop dailyLocked: boolean = false;
  @Prop remainDailySec: number = 0;
  @Prop progressRevision: number = 0;
  onBack: () => void = () => {};
  onOpenCollection: (cid: string) => void = () => {};
  onEnd: (type: string) => void = () => {};
  onOpenParent: () => void = () => {};

  private pad(): number {
    return this.winWidth >= 640 ? 24 : 16;
  }

  private meta(): KidCat | null {
    for (let i: number = 0; i < KID_CAT_ORDER.length; i++) {
      if (KID_CAT_ORDER[i] === this.categoryId && this.categoryId !== 'favorites') {
        return kidCat(this.categoryId);
      }
    }
    return null;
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
    const list: CollectionItem[] = this.visible();
    const out: CollectionItem[][] = [];
    for (let i: number = 0; i < list.length; i += 2) {
      const row: CollectionItem[] = [list[i]];
      if (i + 1 < list.length) {
        row.push(list[i + 1]);
      }
      out.push(row);
    }
    return out;
  }

  private rowKey(row: CollectionItem[], idx: number): string {
    return idx.toString() + '-' + row[0].id;
  }

  private footTitle(): string {
    if (this.dailyLocked || this.remainDailySec <= 0) {
      return '今天的动画时间用完啦';
    }
    return '今天还有 ' + ceilMinutes(this.remainDailySec).toString() + ' 分钟';
  }

  build() {
    Stack({ alignContent: Alignment.Top }) {
      KidSkyBg()

      Column() {
        KidSubHeader({
          eyebrow: '分类 · ' + this.visible().length.toString() + ' 个故事',
          title: this.meta() === null ? '找不到这个分类' : (this.meta() as KidCat).name,
          showParent: true,
          onBack: () => {
            this.onBack();
          },
          onOpenParent: () => {
            this.onOpenParent();
          }
        })

        Column() {
          Scroll() {
            Column() {
              if (this.meta() === null) {
                KidState({
                  art: 'book',
                  title: '这里没有故事',
                  desc: '回去换一个分类看看吧。',
                  actionLabel: '去选分类',
                  onAction: () => {
                    this.onBack();
                  }
                })
              } else if (this.visible().length === 0) {
                KidState({
                  art: 'moon',
                  title: '这里还没有合适的故事',
                  desc: '换一个分类看看，或者请家长在后台添加新的动画。',
                  actionLabel: '换个分类',
                  onAction: () => {
                    this.onBack();
                  },
                  ghostLabel: '家长设置',
                  onGhost: () => {
                    this.onOpenParent();
                  }
                })
              } else {
                KidCatHero({
                  cat: this.meta() as KidCat,
                  tagline: (this.meta() as KidCat).tagline,
                  sub: (this.meta() as KidCat).sub,
                  chip: '共 ' + this.visible().length.toString() + ' 个故事'
                })
                Column({ space: 12 }) {
                  ForEach(this.rows(), (row: CollectionItem[], idx: number) => {
                    Row({ space: 12 }) {
                      ForEach(row, (c: CollectionItem) => {
                        Column() {
                          KidLibraryCard({
                            serverBase: this.serverBase,
                            collection: c,
                            episodes: this.episodes,
                            progressRevision: this.progressRevision,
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
                      if (row.length < 2) {
                        Column() {
                        }
                        .layoutWeight(1)
                      }
                    }
                    .width('100%').alignItems(VerticalAlign.Top)
                  }, (row: CollectionItem[], idx: number) => this.rowKey(row, idx))
                }
                .width('100%').margin({ top: 12 })
              }
            }
            .width('100%').padding({ left: 14, right: 14, top: 14, bottom: 14 })
            .alignItems(HorizontalAlign.Start)
          }
          .width('100%').layoutWeight(1).scrollBar(BarState.Off)

          if (this.meta() !== null) {
            Column() {
              KidPanelFoot({
                cat: this.meta() as KidCat,
                title: this.footTitle(),
                sub: '按 ' + this.settings.age.years.toString() + ' 岁 · ' + this.settings.zone + '分区挑选，慢慢看不用急',
                chip: '单次最多 ' + Math.max(1, Math.floor(this.settings.onceLimitSec / 60)).toString() + ' 分钟'
              })
            }
            .width('100%').padding({ left: 14, right: 14, bottom: 14, top: 4 })
          }
        }
        .width('100%').layoutWeight(1)
        .borderRadius({ topLeft: 28, topRight: 28 })
        .linearGradient({ angle: 180, colors: [[K3_PAPER_TOP, 0.0], [K3_PAPER_BOTTOM, 1.0]] })
      }
      .width('100%').height('100%').padding({ left: this.pad(), right: this.pad(), top: 8 })
    }
    .width('100%').height('100%').backgroundColor(K3_SKY_MID)
  }
}

/** 我的收藏：仅展示当前可见的收藏合集 */
@Component
export struct FavoritesView {
  @StorageProp('winWidth') winWidth: number = 360;
  @Prop serverBase: string = '';
  @Prop collections: CollectionItem[] = [];
  @Prop episodes: EpisodeItem[] = [];
  @Prop settings: SettingsProfile = emptySettings();
  @Prop favorites: string[] = [];
  @Prop dailyLocked: boolean = false;
  @Prop progressRevision: number = 0;
  onBack: () => void = () => {};
  onOpenCollection: (cid: string) => void = () => {};
  onEnd: (type: string) => void = () => {};
  onOpenParent: () => void = () => {};

  private pad(): number {
    return this.winWidth >= 640 ? 24 : 16;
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
    const list: CollectionItem[] = this.visible();
    const out: CollectionItem[][] = [];
    for (let i: number = 0; i < list.length; i += 2) {
      const row: CollectionItem[] = [list[i]];
      if (i + 1 < list.length) {
        row.push(list[i + 1]);
      }
      out.push(row);
    }
    return out;
  }

  private rowKey(row: CollectionItem[], idx: number): string {
    return idx.toString() + '-' + row[0].id;
  }

  build() {
    Stack({ alignContent: Alignment.Top }) {
      KidSkyBg()

      Column() {
        KidSubHeader({
          eyebrow: '收藏 · ' + this.visible().length.toString() + ' 个故事',
          title: '我的收藏',
          showParent: true,
          onBack: () => {
            this.onBack();
          },
          onOpenParent: () => {
            this.onOpenParent();
          }
        })

        Scroll() {
          Column() {
            if (this.visible().length === 0) {
              KidState({
                art: 'star',
                title: '还没有喜欢的故事',
                desc: '点开喜欢的动画，按一下星星就能收藏啦。',
                actionLabel: '去挑一个故事',
                onAction: () => {
                  this.onBack();
                }
              })
            } else {
              KidCatHero({
                cat: kidCat('favorites'),
                tagline: kidCat('favorites').tagline,
                sub: kidCat('favorites').sub,
                chip: '喜欢的故事都在这里'
              })
              Column({ space: 12 }) {
                ForEach(this.rows(), (row: CollectionItem[], idx: number) => {
                  Row({ space: 12 }) {
                    ForEach(row, (c: CollectionItem) => {
                      Column() {
                        KidLibraryCard({
                          serverBase: this.serverBase,
                          collection: c,
                          episodes: this.episodes,
                          progressRevision: this.progressRevision,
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
                    if (row.length < 2) {
                      Column() {
                      }
                      .layoutWeight(1)
                    }
                  }
                  .width('100%').alignItems(VerticalAlign.Top)
                }, (row: CollectionItem[], idx: number) => this.rowKey(row, idx))
              }
              .width('100%').margin({ top: 12 })
            }
          }
          .width('100%').padding({ left: 14, right: 14, top: 14, bottom: 16 })
          .alignItems(HorizontalAlign.Start)
        }
        .width('100%').layoutWeight(1).scrollBar(BarState.Off)
        .borderRadius({ topLeft: 28, topRight: 28 })
        .linearGradient({ angle: 180, colors: [[K3_PAPER_TOP, 0.0], [K3_PAPER_BOTTOM, 1.0]] })
      }
      .width('100%').height('100%').padding({ left: this.pad(), right: this.pad(), top: 8 })
    }
    .width('100%').height('100%').backgroundColor(K3_SKY_MID)
  }
}
