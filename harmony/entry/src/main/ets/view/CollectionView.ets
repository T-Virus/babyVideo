import { CollectionItem, EpisodeItem, SettingsProfile, emptySettings } from '../common/Models';
import { fmtClock, visibleCollection, visibleEpisode, zoneColor } from '../common/Core';
import { CATEGORIES, CategoryItem } from '../common/Categories';

// 合集详情：封面 + 简介 + 分集列表

@Component
export struct CollectionView {
  @Prop serverBase: string = '';
  @Prop collection: CollectionItem = {
    id: '', title: '', desc: '', cat: [], zones: [], minAge: 0, maxAge: 0, pace: '慢',
    orientation: 'landscape', cover: '', emoji: '🎬', from: '#fff0dc', to: '#ffd39e', source: '', playable: false
  };
  @Prop allEpisodes: EpisodeItem[] = [];
  @Prop settings: SettingsProfile = emptySettings();
  @Prop dailyLocked: boolean = false;
  @Prop remainDailySec: number = 0;
  onBack: () => void = () => {};
  onPlay: (episodeId: string) => void = () => {};
  onEnd: (type: string) => void = () => {};

  private absolute(path: string): string {
    if (path.length === 0) {
      return '';
    }
    if (path.startsWith('http://') || path.startsWith('https://')) {
      return path;
    }
    return this.serverBase + path;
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

  private visible(): boolean {
    return visibleCollection(this.collection, this.settings.age, this.settings.zone, this.settings.paceOnly);
  }

  private episodePlayable(ep: EpisodeItem): boolean {
    return visibleEpisode(ep, this.collection, this.settings.age, this.settings.zone, this.settings.paceOnly);
  }

  private catNames(): string {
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
    return names.join(' · ');
  }

  private zoneNames(): string {
    const parts: string[] = [];
    for (let i = 0; i < this.collection.zones.length; i++) {
      parts.push(this.collection.zones[i]);
    }
    parts.push(this.collection.pace);
    return parts.join(' · ');
  }

  @Builder
  EpisodeRow(ep: EpisodeItem) {
    Row() {
      Row() {
        Text(ep.no.toString()).fontSize(16).fontWeight(FontWeight.ExtraBold).fontColor('#FF7F2A')
      }
      .width(42).height(42).justifyContent(FlexAlign.Center).backgroundColor('#FFF3E4').borderRadius(13)

      Column() {
        Text(ep.title)
          .fontSize(15).fontWeight(FontWeight.Bold)
          .fontColor(this.episodePlayable(ep) ? '#2D2A26' : '#9A9388')
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        Text(fmtClock(ep.duration) + ' · ' + ep.pace + '节奏')
          .fontSize(12).fontColor('#9A9388').margin({ top: 3 })
      }
      .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 12 })

      if (this.episodePlayable(ep)) {
        Row() {
          Text('▶').fontSize(14).fontWeight(FontWeight.Bold).fontColor('#FF7F2A')
        }
        .width(34).height(34).justifyContent(FlexAlign.Center).backgroundColor('#FFF3E4').borderRadius(17)
      } else {
        Text(!ep.playable || ep.file.length === 0 ? '待绑定' : '不可看')
          .fontSize(11).fontWeight(FontWeight.Bold).fontColor('#9A9388')
          .backgroundColor('#F2F0ED').borderRadius(10).padding({ left: 8, right: 8, top: 4, bottom: 4 })
      }
    }
    .width('100%').padding(12).backgroundColor(Color.White).borderRadius(18)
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
      // 顶部栏
      Row() {
        Row() {
          Text('←').fontSize(19).fontWeight(FontWeight.Bold).fontColor('#2D2A26')
        }
        .width(42).height(42).justifyContent(FlexAlign.Center).backgroundColor(Color.White).borderRadius(14)
        .onClick(() => {
          this.onBack();
        })

        Text(this.collection.title.length > 0 ? this.collection.title : '合集')
          .fontSize(20).fontWeight(FontWeight.ExtraBold).fontColor('#2D2A26')
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
          .margin({ left: 12 }).layoutWeight(1)
      }
      .width('100%').padding({ left: 16, right: 16, top: 12, bottom: 12 })
      .alignItems(VerticalAlign.Center)

      if (!this.visible()) {
        Column() {
          Text('🙈').fontSize(52)
          Text('这个合集现在看不了哦')
            .fontSize(16).fontWeight(FontWeight.Bold).fontColor('#9A9388').margin({ top: 12 })
          Button('返回首页')
            .width(180).height(48).borderRadius(18).backgroundColor('#FF9F43').fontColor(Color.White)
            .fontSize(15).fontWeight(FontWeight.Bold).margin({ top: 20 })
            .onClick(() => {
              this.onBack();
            })
        }
        .width('100%').layoutWeight(1).justifyContent(FlexAlign.Center)
      } else {
        Scroll() {
          Column() {
            // 封面
            Stack() {
              if (this.collection.cover.length > 0) {
                Image(this.absolute(this.collection.cover))
                  .width('100%').height('100%').objectFit(ImageFit.Cover)
              } else {
                Text(this.collection.emoji).fontSize(76)
              }
            }
            .width('100%').aspectRatio(16 / 9)
            .borderRadius(24).clip(true)
            .linearGradient({ angle: 135, colors: [[this.collection.from, 0.0], [this.collection.to, 1.0]] })

            Text(this.collection.desc)
              .fontSize(14).fontColor('#9A9388').lineHeight(21)
              .width('100%').margin({ top: 14 })

            Text(this.catNames() + ' · ' + this.zoneNames())
              .fontSize(12).fontWeight(FontWeight.Bold).fontColor('#FF7F2A')
              .width('100%').margin({ top: 10 })

            Text('分集（' + this.episodes().length.toString() + '）')
              .fontSize(17).fontWeight(FontWeight.ExtraBold).fontColor('#2D2A26')
              .width('100%').margin({ top: 18, bottom: 10 })

            if (this.episodes().length === 0) {
              Text('还没有分集，家长可在后台添加')
                .fontSize(14).fontColor('#9A9388').width('100%')
            } else {
              Column({ space: 10 }) {
                ForEach(this.episodes(), (ep: EpisodeItem) => {
                  this.EpisodeRow(ep)
                }, (ep: EpisodeItem) => ep.id)
              }
              .width('100%')
            }
          }
          .width('100%').alignItems(HorizontalAlign.Start).padding({ left: 16, right: 16, bottom: 24 })
        }
        .width('100%').layoutWeight(1).scrollBar(BarState.Off)
      }
    }
    .width('100%').height('100%').backgroundColor('#FDF7EF')
  }
}
