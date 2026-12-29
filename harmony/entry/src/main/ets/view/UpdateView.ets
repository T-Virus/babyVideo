import {
  COLOR_CARD,
  COLOR_FIELD,
  COLOR_INK,
  COLOR_LINE,
  COLOR_PRIMARY,
  COLOR_PRIMARY_DEEP,
  COLOR_PRIMARY_SOFT,
  COLOR_SUB
} from '../common/Theme';

// 在线更新弹窗：展示新版本信息、下载进度；强制更新不可跳过
@Component
export struct UpdateView {
  @Prop versionName: string = '';
  @Prop versionCode: number = 0;
  @Prop notes: string = '';
  @Prop sizeText: string = '';
  @Prop forceUpdate: boolean = false;
  @Prop hasStore: boolean = false;
  @Prop downloading: boolean = false;
  @Prop progress: number = 0;
  @Prop errorMsg: string = '';
  @Prop statusMsg: string = '';
  onUpdate: () => void = () => {};
  onDownload: () => void = () => {};
  onDismiss: () => void = () => {};

  private primaryText(): string {
    if (this.hasStore) {
      return '前往应用市场更新';
    }
    if (this.downloading) {
      return '正在下载更新…';
    }
    if (this.statusMsg.length > 0) {
      return '重新下载安装包';
    }
    return '⬇️ 立即下载更新';
  }

  build() {
    Stack() {
      Column() {
        Text('🚀')
          .fontSize(30).width(64).height(64).textAlign(TextAlign.Center)
          .backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(32)
        Text('发现新版本 v' + this.versionName)
          .fontSize(21).fontWeight(700).fontColor(COLOR_INK)
          .textAlign(TextAlign.Center).margin({ top: 10 })
        Text('新版本号 ' + this.versionCode.toString() +
          (this.sizeText.length > 0 ? ' · 安装包 ' + this.sizeText : ''))
          .fontSize(12).fontColor(COLOR_SUB).textAlign(TextAlign.Center).margin({ top: 4 })

        if (this.forceUpdate) {
          Text('本次为重要更新，需要升级后才能继续使用')
            .fontSize(12).fontWeight(600).fontColor('#C94A4A')
            .backgroundColor('#FFF0F0').borderRadius(10)
            .padding({ left: 10, right: 10, top: 4, bottom: 4 })
            .margin({ top: 8 })
        }

        if (this.notes.length > 0) {
          Scroll() {
            Column() {
              Text('更新内容')
                .fontSize(12).fontWeight(600).fontColor(COLOR_SUB).width('100%')
              Text(this.notes)
                .fontSize(14).fontColor(COLOR_INK).lineHeight(21)
                .width('100%').margin({ top: 4 })
            }
            .width('100%').alignItems(HorizontalAlign.Start)
          }
          .width('100%').constraintSize({ maxHeight: 150 }).margin({ top: 12 })
          .backgroundColor(COLOR_FIELD).borderRadius(16).padding(12)
          .scrollBar(BarState.Auto)
        }

        if (this.downloading || this.progress > 0) {
          Progress({ value: this.progress, total: 100, type: ProgressType.Linear })
            .width('100%').height(10).color(COLOR_PRIMARY).backgroundColor(COLOR_PRIMARY_SOFT)
            .margin({ top: 14 })
          Text(this.downloading ? '正在下载更新… ' + this.progress.toString() + '%' : '下载完成 ' + this.progress.toString() + '%')
            .fontSize(12).fontWeight(600).fontColor(COLOR_PRIMARY_DEEP).margin({ top: 6 })
        }

        if (this.errorMsg.length > 0) {
          Text('⚠️ ' + this.errorMsg)
            .fontSize(13).fontWeight(600).fontColor('#C94A4A')
            .textAlign(TextAlign.Center).margin({ top: 10 })
        }

        if (this.statusMsg.length > 0) {
          Text('✓ ' + this.statusMsg)
            .fontSize(13).fontWeight(600).fontColor('#2E7D55')
            .textAlign(TextAlign.Center).margin({ top: 10 }).lineHeight(19)
        }

        Button(this.primaryText())
          .width('100%').height(48).borderRadius(16).margin({ top: 16 })
          .backgroundColor(COLOR_PRIMARY).fontColor('#FFFFFF').fontSize(16).fontWeight(600)
          .enabled(!this.downloading)
          .opacity(this.downloading ? 0.6 : 1)
          .onClick(() => {
            this.onUpdate();
          })

        if (this.hasStore) {
          Text(this.downloading ? '正在下载安装包…' : '直接下载安装包更新')
            .fontSize(14).fontWeight(600).fontColor(COLOR_PRIMARY_DEEP)
            .padding({ left: 12, right: 12, top: 10, bottom: 8 })
            .onClick(() => {
              if (!this.downloading) {
                this.onDownload();
              }
            })
        }

        if (!this.forceUpdate) {
          Text('稍后再说')
            .fontSize(14).fontWeight(600).fontColor(COLOR_SUB)
            .padding({ left: 16, right: 16, top: 10, bottom: 10 })
            .onClick(() => {
              if (!this.downloading) {
                this.onDismiss();
              }
            })
        }
      }
      .width('100%')
      .constraintSize({ maxWidth: 460 })
      .padding(22)
      .backgroundColor(COLOR_CARD)
      .borderRadius(28)
      .border({ width: 1, color: COLOR_LINE })
      .alignItems(HorizontalAlign.Center)
    }
    .width('100%')
    .height('100%')
    .padding(20)
    .backgroundColor('#73000000')
    .alignContent(Alignment.Center)
  }
}
