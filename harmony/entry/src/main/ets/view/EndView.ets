import { KpBrandLogo, KpCloud, KpCta, KpRoot } from './KpUi';
import {
  KP_INK,
  KP_INK_MUTED,
  KP_INK_SOFT,
  KP_INK_STRONG
} from '../common/Theme';
import { kidArt } from './KidV3';

// ============================================================
// 结束页（严格对齐 Web app/end/end-view.tsx + app/kid-proto.css
// 与 Android ui/KidEnd.kt）：
// 休息提醒（rest）/ 今日到点（daily）/ 看完啦（done）三态，
// 天空渐变 + 云朵 + 品牌 + 插画（✦ ✦ ● 点缀）+ 文案 + 唯一 CTA。
// ============================================================

@Component
export struct EndView {
  @StorageProp('winWidth') winWidth: number = 360;
  @StorageProp('winHeight') winHeight: number = 640;
  @Prop endType: string = 'rest';
  @Prop dailyUsedSec: number = 0;
  @Prop remainDailySec: number = 0;
  @Prop onceLimitSec: number = 0;
  onHome: () => void = () => {};

  private isCompact(): boolean {
    return this.winWidth < 600 && this.winHeight > this.winWidth;
  }

  private endKey(): string {
    if (this.endType === 'daily' || this.endType === 'done') {
      return this.endType;
    }
    return 'rest';
  }

  private bg0(): string {
    const k: string = this.endKey();
    if (k === 'daily') {
      return '#FFE7A8';
    }
    if (k === 'done') {
      return '#C8EEDC';
    }
    return '#D8F0FF';
  }

  private bg1(): string {
    const k: string = this.endKey();
    if (k === 'daily') {
      return '#FFF5D9';
    }
    if (k === 'done') {
      return '#EDFAF3';
    }
    return '#F4FBFF';
  }

  private bg2(): string {
    const k: string = this.endKey();
    if (k === 'daily') {
      return '#FFF9EE';
    }
    if (k === 'done') {
      return '#FFF9EE';
    }
    return '#FFF6E8';
  }

  private art(): string {
    const k: string = this.endKey();
    if (k === 'daily') {
      return 'star';
    }
    if (k === 'done') {
      return 'palette';
    }
    return 'moon';
  }

  private title(): string {
    const k: string = this.endKey();
    if (k === 'daily') {
      return '今天看完啦';
    }
    if (k === 'done') {
      return '这个故事看完啦';
    }
    return '眼睛休息时间到啦';
  }

  private desc(): string {
    const k: string = this.endKey();
    if (k === 'daily') {
      return '今天的动画时间用完啦，明天再来一起玩吧。';
    }
    if (k === 'done') {
      return '真棒！今天又认识了好多新朋友，明天再来听新故事吧。';
    }
    return '看了好多有趣的故事啦！现在起来走一走、喝点水，等会儿再来玩吧。';
  }

  private btn(): string {
    const k: string = this.endKey();
    if (k === 'done') {
      return '回到首页';
    }
    return '好呀，回到首页';
  }

  private mini(): string {
    const k: string = this.endKey();
    if (k === 'rest') {
      return '单次最多看 ' + Math.round(this.onceLimitSec / 60).toString() + ' 分钟，保护小眼睛';
    }
    if (k === 'done') {
      const usedMin: number = Math.max(0, Math.round(this.dailyUsedSec / 60));
      return usedMin > 0
        ? '今天已经看了 ' + usedMin.toString() + ' 分钟，记得休息一下'
        : '明天再来听新故事吧';
    }
    return '今天已经好好休息啦，明天见';
  }

  @Builder
  EndArt(compact: boolean) {
    Stack({ alignContent: Alignment.Center }) {
      if (!compact) {
        Stack()
          .width(292 + 24).height(292 + 24)
          .borderRadius(76 + 12).backgroundColor('#A8FFFFFF')
      }
      Stack({ alignContent: Alignment.Center }) {
        Image(kidArt(this.art()))
          .width('100%').height('100%').objectFit(ImageFit.Cover)
      }
      .width(compact ? 176 : 292)
      .height(compact ? 176 : 292)
      .borderRadius(compact ? 46 : 76).clip(true)
      .backgroundColor('#FFFFFF')
      .shadow({
        radius: compact ? 10 : 22,
        color: '#406E4B30',
        offsetX: 0,
        offsetY: compact ? 5 : 10
      })

      // ✦ ✦ ● 点缀
      Stack({ alignContent: Alignment.TopStart }) {
        Text('✦')
          .fontSize(compact ? 24 : 36).fontWeight(900).fontColor('#FFC84A')
          .offset({ x: compact ? -22.7 : -34, y: compact ? 6.7 : 10 })
      }
      .width('100%').height('100%')

      Stack({ alignContent: Alignment.TopEnd }) {
        Text('✦')
          .fontSize(compact ? 18.7 : 28).fontWeight(900).fontColor('#FF9E86')
          .offset({ x: compact ? 17.3 : 26, y: compact ? 29.3 : 44 })
      }
      .width('100%').height('100%')

      Stack({ alignContent: Alignment.BottomEnd }) {
        Text('●')
          .fontSize(compact ? 14.7 : 22).fontWeight(900).fontColor('#87D38F')
          .offset({ x: 12, y: -8 })
      }
      .width('100%').height('100%')
    }
    .width(compact ? 176 : 292)
    .height(compact ? 176 : 292)
  }

  @Builder
  CompactBody() {
    Stack({ alignContent: Alignment.TopStart }) {
      Stack() {
        KpCloud({ alpha: 0.72, cloudScale: 0.58 })
      }
      .position({ x: 20, y: 30 })
      Stack() {
        KpCloud({ alpha: 0.6, cloudScale: 0.48 })
      }
      .position({ x: this.winWidth - 24 - 142 * 0.48, y: 62 })

      Column() {
        Row() {
          KpBrandLogo({ logoSize: 38 })
          Text('BabyVideo')
            .fontSize(22).fontWeight(800).fontColor(KP_INK).letterSpacing(0.2)
            .margin({ left: 8 })
        }
        .width('100%')
        .padding({ left: 18, top: 14 })
        .alignItems(VerticalAlign.Center)

        Column() {
          Blank()
          this.EndArt(true)
          Text(this.title())
            .fontSize(28).fontWeight(900).fontColor(KP_INK_STRONG).letterSpacing(-0.4)
            .textAlign(TextAlign.Center)
            .margin({ top: 18 })
          Text(this.desc())
            .fontSize(14).fontWeight(700).fontColor(KP_INK_SOFT).lineHeight(23.1)
            .textAlign(TextAlign.Center)
            .constraintSize({ maxWidth: 300 })
            .margin({ top: 10 })
          Row() {
            KpCta({
              text: this.btn(),
              compact: true,
              btnHeight: 56,
              showPlay: false,
              fillWidth: true,
              maxWidth: 280,
              onTap: () => {
                this.onHome();
              }
            })
          }
          .width('100%')
          .justifyContent(FlexAlign.Center)
          .margin({ top: 20 })
          Text(this.mini())
            .fontSize(12).fontWeight(800).fontColor(KP_INK_MUTED)
            .textAlign(TextAlign.Center)
            .margin({ top: 12 })
          Blank()
        }
        .width('100%').layoutWeight(1)
        .padding({ left: 22, right: 22, top: 16, bottom: 28 })
        .alignItems(HorizontalAlign.Center)
      }
      .width('100%').height('100%')
    }
    .width('100%').height('100%')
    .linearGradient({
      angle: 180,
      colors: [[this.bg0(), 0.0], [this.bg1(), 0.42], [this.bg2(), 1.0]]
    })
  }

  @Builder
  WideBody() {
    Stack({ alignContent: Alignment.TopStart }) {
      Stack() {
        KpCloud({ alpha: 0.75, cloudScale: 0.9 })
      }
      .position({ x: 130, y: 98 })
      Stack() {
        KpCloud({ alpha: 0.65, cloudScale: 0.72 })
      }
      .position({ x: 1240, y: 150 })
      Stack() {
        KpCloud({ alpha: 0.5, cloudScale: 0.8 })
      }
      .position({ x: 240, y: 790 })

      Row() {
        KpBrandLogo({ logoSize: 58 })
        Text('BabyVideo')
          .fontSize(36).fontWeight(800).fontColor(KP_INK).letterSpacing(0.2)
          .margin({ left: 13 })
      }
      .alignItems(VerticalAlign.Center)
      .position({ x: 48, y: 36 })

      Column() {
        this.EndArt(false)
        Text(this.title())
          .fontSize(58).fontWeight(900).fontColor(KP_INK_STRONG).letterSpacing(-1)
          .textAlign(TextAlign.Center)
          .margin({ top: 28 })
        Text(this.desc())
          .fontSize(24).fontWeight(700).fontColor(KP_INK_SOFT).lineHeight(40.8)
          .textAlign(TextAlign.Center)
          .constraintSize({ maxWidth: 780 })
          .margin({ top: 18 })
        Row() {
          KpCta({
            text: this.btn(),
            compact: false,
            showPlay: false,
            fixedWidth: 460,
            onTap: () => {
              this.onHome();
            }
          })
        }
        .margin({ top: 34 })
        Text(this.mini())
          .fontSize(18).fontWeight(800).fontColor(KP_INK_MUTED)
          .textAlign(TextAlign.Center)
          .margin({ top: 22 })
      }
      .width(1536).height(1024)
      .padding({ left: 24, right: 24, top: 112, bottom: 36 })
      .justifyContent(FlexAlign.Center)
      .alignItems(HorizontalAlign.Center)
    }
    .width(1536).height(1024)
    .linearGradient({
      angle: 180,
      colors: [[this.bg0(), 0.0], [this.bg1(), 0.42], [this.bg2(), 1.0]]
    })
  }

  build() {
    KpRoot() {
      if (this.isCompact()) {
        this.CompactBody()
      } else {
        this.WideBody()
      }
    }
  }
}
