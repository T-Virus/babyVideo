import { ceilMinutes } from '../common/Core';
import { COLOR_BG, COLOR_CARD, COLOR_INK, COLOR_PRIMARY, COLOR_SUB } from '../common/Theme';

// ============================================================
// 结束页：每日用尽（daily）/ 单次到点（rest）/ 播完（done）
// 按《3～5 岁儿童视频 APP 统一设计规范》重构，与 Web、Android 端保持一致
// ============================================================

@Component
export struct EndView {
  @Prop endType: string = 'rest';
  @Prop dailyUsedSec: number = 0;
  @Prop remainDailySec: number = 0;
  onHome: () => void = () => {};

  private emoji(): string {
    if (this.endType === 'daily') {
      return '🌙';
    }
    if (this.endType === 'done') {
      return '🎉';
    }
    return '😌';
  }

  private title(): string {
    if (this.endType === 'daily') {
      return '今天看完啦';
    }
    if (this.endType === 'done') {
      return '看完啦！';
    }
    return '休息一下吧';
  }

  private desc(): string {
    if (this.endType === 'daily') {
      return '今天的动画时间用完啦，明天再来吧';
    }
    if (this.endType === 'done') {
      return '真棒！这个动画片看完啦';
    }
    return '单次观看时间到啦，让眼睛放松一下，看看远处吧';
  }

  private btn(): string {
    if (this.endType === 'daily') {
      return '好的';
    }
    if (this.endType === 'done') {
      return '回首页';
    }
    return '休息好了';
  }

  private bubbleColor(): string {
    if (this.endType === 'daily') {
      return '#EDE9FF';
    }
    if (this.endType === 'done') {
      return '#E6F8EE';
    }
    return '#FFF4D6';
  }

  build() {
    Stack({ alignContent: Alignment.Center }) {
      Column() {
        Text(this.emoji()).fontSize(54).textAlign(TextAlign.Center)
          .width(104).height(104).backgroundColor(this.bubbleColor()).borderRadius(52)
        Text(this.title())
          .fontSize(28).fontWeight(FontWeight.Bold).fontColor(COLOR_INK).margin({ top: 18 })
        Text(this.desc())
          .fontSize(17).fontColor(COLOR_SUB).textAlign(TextAlign.Center)
          .lineHeight(26).margin({ top: 10 })
        Row() {
          Text('今天已看 ' + Math.floor(this.dailyUsedSec / 60).toString() + ' 分钟 · 还能看 ' +
            ceilMinutes(this.remainDailySec).toString() + ' 分钟')
            .fontSize(14).fontWeight(FontWeight.SemiBold).fontColor(COLOR_SUB)
        }
        .backgroundColor('#F7F3EA').borderRadius(14)
        .padding({ left: 14, right: 14, top: 8, bottom: 8 }).margin({ top: 16 })
        Button(this.btn())
          .width('100%').height(60).borderRadius(20).margin({ top: 26 })
          .backgroundColor(COLOR_PRIMARY).fontColor(Color.White)
          .fontSize(18).fontWeight(FontWeight.SemiBold)
          .onClick(() => {
            this.onHome();
          })
      }
      .width('100%').constraintSize({ maxWidth: 480 })
      .padding({ left: 24, right: 24, top: 36, bottom: 36 })
      .backgroundColor(COLOR_CARD).borderRadius(28)
      .shadow({ radius: 16, color: '#14263238', offsetX: 0, offsetY: 6 })
      .alignItems(HorizontalAlign.Center)
    }
    .width('100%').height('100%').padding(20)
    .backgroundColor(COLOR_BG)
  }
}
