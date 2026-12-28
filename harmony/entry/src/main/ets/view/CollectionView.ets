import { CollectionItem, EpisodeItem, SettingsProfile, emptySettings } from '../common/Models';
import { fmtDuration, visibleCollection, visibleEpisode, zoneColor } from '../common/Core';
import { CATEGORIES, CategoryItem } from '../common/Categories';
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
// 合集详情：封面 + 简介 + 分集列表
// 按《3～5 岁儿童视频 APP 统一设计规范》重构，与 Web、Android 端保持一致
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

  private coverBadge(): string {
    const n: number = this.episodes().length;
    return n > 0 ? n.toString() + ' 集' : '待添加';
  }

  private coverDuration(): string {
    const total: number = this.totalSec();
    return total > 0 ? fmtDuration(total) : '';
  }

  @Builder
  TagChip(text: string, color: string) {
    Text(text)
      .fontSize(14).fontWeight(600).fontColor(color)
      .backgroundColor(this.soft(color)).borderRadius(12)
      .padding({ left: 10, right: 10, top: 5, bottom: 5 })
  }

  private epOrientation(ep: EpisodeItem): string {
    return ep.orientation !== undefined && ep.orientation.length > 0 ? ep.orientation : this.collection.orientation;
  }

  private epCoverWidth(ep: EpisodeItem): number {
    return this.epOrientation(ep) === 'portrait' ? 78 : 120;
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
          emojiSize: 28,
          radius: 16
        })
        Text(this.episodePlayable(ep) ? fmtDuration(ep.duration) : '待绑定')
          .fontSize(11).fontWeight(600).fontColor(Color.White)
          .backgroundColor('#A6263238').borderRadius(8)
          .padding({ left: 6, right: 6, top: 2, bottom: 2 })
          .margin({ right: 6, bottom: 6 })
      }
      .width(this.epCoverWidth(ep))

      Column() {
        Text(ep.title)
          .fontSize(18).fontWeight(600).fontColor(COLOR_INK)
          .maxLines(2).textOverflow({ overflow: TextOverflow.Ellipsis }).lineHeight(24)
        Text('第 ' + ep.no.toString() + ' 集 · ' + (this.episodePlayable(ep) ? fmtDuration(ep.duration) : '还没有内容'))
          .fontSize(14).fontColor(COLOR_SUB).margin({ top: 4 })
        if (this.episodePlayable(ep) && ep.pace !== '正常') {
          Text(ep.pace + '节奏')
            .fontSize(13).fontWeight(600).fontColor('#8A5A00')
            .backgroundColor('#FFF4D6').borderRadius(12)
            .padding({ left: 10, right: 10, top: 4, bottom: 4 })
            .margin({ top: 6 })
        }
      }
      .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 12 })

      Row() {
        Text(this.episodePlayable(ep) ? '▶' : '🔒')
          .fontSize(this.episodePlayable(ep) ? 20 : 18).fontWeight(FontWeight.Bold)
          .fontColor(this.episodePlayable(ep) ? Color.White : COLOR_MUTED)
      }
      .width(56).height(56).justifyContent(FlexAlign.Center)
      .backgroundColor(this.episodePlayable(ep) ? COLOR_PRIMARY : COLOR_FIELD).borderRadius(28)
    }
    .width('100%').padding(12).backgroundColor(COLOR_CARD).borderRadius(22)
    .shadow({ radius: 14, color: '#0F263238', offsetX: 0, offsetY: 5 })
    .opacity(this.episodePlayable(ep) ? 1 : 0.6)
    .alignItems(VerticalAlign.Center)
    .margin({ bottom: 10 })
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

  @Builder
  CoverArea() {
    if (this.collection.orientation === 'portrait') {
      Row() {
        Row() {
          Column() {
            CoverTile({
              serverBase: this.serverBase,
              cover: this.collection.cover,
              emoji: this.collection.emoji,
              from: this.collection.from,
              to: this.collection.to,
              orientation: this.collection.orientation,
              badge: this.coverBadge(),
              duration: this.coverDuration(),
              emojiSize: 64,
              radius: 20
            })
          }
          .width('100%').constraintSize({ maxWidth: 300 })
        }
        .width('100%').padding(16).backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(28)
        .justifyContent(FlexAlign.Center)
      }
      .width('100%').justifyContent(FlexAlign.Center)
    } else {
      Row() {
        Column() {
          CoverTile({
            serverBase: this.serverBase,
            cover: this.collection.cover,
            emoji: this.collection.emoji,
            from: this.collection.from,
            to: this.collection.to,
            orientation: this.collection.orientation,
            badge: this.coverBadge(),
            duration: this.coverDuration(),
            emojiSize: 72,
            radius: 24
          })
        }
        .width('100%').constraintSize({ maxWidth: 880 })
      }
      .width('100%').justifyContent(FlexAlign.Center)
    }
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
          .width('100%').padding({ left: 16, right: 16, top: 12, bottom: 12 })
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
            Scroll() {
              Column() {
                this.CoverArea()

                Text(this.collection.title)
                  .fontSize(26).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
                  .lineHeight(34).width('100%').margin({ top: 18 })
                Text(this.collection.desc.length > 0 ? this.collection.desc : '适合宝宝的动画合集')
                  .fontSize(16).fontColor(COLOR_SUB).lineHeight(24).width('100%').margin({ top: 8 })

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
                .width('100%').margin({ top: 12 })

                Text(this.episodes().length === 0 ? '分集' : '分集（' + this.episodes().length.toString() + '）')
                  .fontSize(22).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
                  .width('100%').margin({ top: 22, bottom: 12 })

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
                  Column() {
                    ForEach(this.episodes(), (ep: EpisodeItem) => {
                      this.EpisodeRow(ep)
                    }, (ep: EpisodeItem) => ep.id)
                  }
                  .width('100%')
                }
              }
              .width('100%').alignItems(HorizontalAlign.Start)
              .padding({
                left: this.cls() === ScreenClass.Compact ? 16 : 24,
                right: this.cls() === ScreenClass.Compact ? 16 : 24,
                bottom: 28
              })
            }
            .width('100%').layoutWeight(1).scrollBar(BarState.Off)
          }
        }
        .width('100%').height('100%')
      }
      .width('100%').height('100%').justifyContent(FlexAlign.Center)
    }
    .width('100%').height('100%').backgroundColor(COLOR_BG)
  }
}
