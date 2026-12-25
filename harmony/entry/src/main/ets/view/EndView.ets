import { ceilMinutes } from '../common/Core';

// 结束页：每日用尽（daily）/ 单次到点（rest）/ 播完（done）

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
    return '单次观看时间到啦，让眼睛放松一下哦';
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

  private accent(): string {
    if (this.endType === 'daily') {
      return '#5F27CD';
    }
    if (this.endType === 'done') {
      return '#0E9F7E';
    }
    return '#E67E22';
  }

  private bgTop(): string {
    if (this.endType === 'daily') {
      return '#E7E9FF';
    }
    if (this.endType === 'done') {
      return '#DDF7EE';
    }
    return '#FFF1D6';
  }

  private bgBottom(): string {
    if (this.endType === 'daily') {
      return '#F1E4FF';
    }
    if (this.endType === 'done') {
      return '#D5F5F0';
    }
    return '#FFE4CC';
  }

  build() {
    Stack({ alignContent: Alignment.Center }) {
      Column() {
        Text(this.emoji()).fontSize(64)
        Text(this.title())
          .fontSize(26).fontWeight(FontWeight.ExtraBold).fontColor(this.accent()).margin({ top: 14 })
        Text(this.desc())
          .fontSize(15).fontColor('#9A9388').textAlign(TextAlign.Center).margin({ top: 10 })
        Text('今天已看 ' + Math.floor(this.dailyUsedSec / 60).toString() + ' 分钟 · 还能看 ' +
          ceilMinutes(this.remainDailySec).toString() + ' 分钟')
          .fontSize(12).fontColor('#9A9388').margin({ top: 10 })
        Button(this.btn())
          .width('100%').height(52).borderRadius(18).margin({ top: 26 })
          .backgroundColor(this.accent()).fontColor(Color.White).fontSize(16).fontWeight(FontWeight.Bold)
          .onClick(() => {
            this.onHome();
          })
      }
      .width('100%').padding({ left: 24, right: 24, top: 36, bottom: 36 })
      .backgroundColor(Color.White).borderRadius(28)
    }
    .width('100%').height('100%').padding(20)
    .linearGradient({ angle: 180, colors: [[this.bgTop(), 0.0], [this.bgBottom(), 1.0]] })
  }
}
