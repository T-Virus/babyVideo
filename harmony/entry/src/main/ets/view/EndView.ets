import { VCtaButton } from './KidUi';
import {
  COLOR_BLUE_SOFT,
  COLOR_BG,
  COLOR_INK,
  COLOR_LILAC_SOFT,
  COLOR_PRIMARY,
  COLOR_SUB,
  COLOR_YELLOW_SOFT
} from '../common/Theme';

// ============================================================
// 结束页（V2 极简版）：每日用尽（daily）/ 单次到点（rest）/ 播完（done）
// 柔和插画 + 正向语言，唯一操作「回到首页」，不展示统计数字、不做弹跳动画。
// 与 Web app/end、Android KidEnd.kt 保持一致
// ============================================================

@Component
export struct EndView {
  @Prop endType: string = 'rest';
  @Prop dailyUsedSec: number = 0;
  @Prop remainDailySec: number = 0;
  onHome: () => void = () => {};

  private artBg(): string {
    if (this.endType === 'daily') {
      return COLOR_LILAC_SOFT;
    }
    if (this.endType === 'done') {
      return COLOR_YELLOW_SOFT;
    }
    return COLOR_BLUE_SOFT;
  }

  private emoji(): string {
    if (this.endType === 'done') {
      return '🎉';
    }
    return '🌙';
  }

  private title(): string {
    if (this.endType === 'daily') {
      return '今天看完啦';
    }
    if (this.endType === 'done') {
      return '真棒，看完啦！';
    }
    return '眼睛休息时间到啦';
  }

  private desc(): string {
    if (this.endType === 'daily') {
      return '今天的动画时间用完啦，明天再来吧。';
    }
    if (this.endType === 'done') {
      return '今天的故事看完啦，明天再发现新的故事吧。';
    }
    return '看了好多有趣的故事啦！现在起来走一走、喝点水，等会儿再来玩吧。';
  }

  private btn(): string {
    if (this.endType === 'done') {
      return '回到首页';
    }
    return '好呀，回到首页';
  }

  private btnBg(): string {
    if (this.endType === 'rest') {
      return '#96BD9F';
    }
    return COLOR_PRIMARY;
  }

  build() {
    Column() {
      Column() {
        Row() {
          Text(this.emoji()).fontSize(64)
        }
        .width(132).height(132).justifyContent(FlexAlign.Center)
        .backgroundColor(this.artBg()).borderRadius(36)

        Text(this.title())
          .fontSize(27).fontWeight(FontWeight.ExtraBold).fontColor(COLOR_INK)
          .textAlign(TextAlign.Center).margin({ top: 26 })

        Text(this.desc())
          .fontSize(16).fontWeight(FontWeight.Medium).fontColor(COLOR_SUB)
          .textAlign(TextAlign.Center).lineHeight(26).margin({ top: 12 })

        Column() {
          VCtaButton({
            text: this.btn(),
            btnHeight: 60,
            bgColor: this.btnBg(),
            onTap: () => {
              this.onHome();
            }
          })
        }
        .width('100%').margin({ top: 30 })
      }
      .width('100%').constraintSize({ maxWidth: 420 })
      .alignItems(HorizontalAlign.Center)
    }
    .width('100%').height('100%')
    .padding({ left: 24, right: 24 })
    .justifyContent(FlexAlign.Center)
    .backgroundColor(COLOR_BG)
  }
}
