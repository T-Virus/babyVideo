import { KidBrand, KidCta, kidArt, kidEndMeta, KidEndMeta } from './KidV3';
import {
  K3_CORAL_LIGHT,
  K3_INK_MUTED,
  K3_INK_SOFT,
  K3_INK_STRONG,
  K3_SUN
} from '../common/Theme';

// ============================================================
// 结束页（V3 原型主题）：每日用尽（daily）/ 单次到点（rest）/ 播完（done）
// 天空插画 + 正向语言，唯一操作「回到首页」，不展示统计数字
// 与 Web app/end、Android KidEnd.kt 保持一致
// ============================================================

@Component
export struct EndView {
  @Prop endType: string = 'rest';
  @Prop dailyUsedSec: number = 0;
  @Prop remainDailySec: number = 0;
  onHome: () => void = () => {};

  private endKey(): string {
    if (this.endType === 'daily' || this.endType === 'done') {
      return this.endType;
    }
    return 'rest';
  }

  private meta(): KidEndMeta {
    return kidEndMeta(this.endKey());
  }

  private skyTop(): string {
    if (this.endKey() === 'daily') {
      return '#C7E3FF';
    }
    if (this.endKey() === 'done') {
      return '#FFE7B5';
    }
    return '#BDEAFB';
  }

  private skyMid(): string {
    if (this.endKey() === 'daily') {
      return '#E5EEFF';
    }
    if (this.endKey() === 'done') {
      return '#FFF1CF';
    }
    return '#DDF5FF';
  }

  private skyLow(): string {
    if (this.endKey() === 'daily') {
      return '#FFF2E4';
    }
    if (this.endKey() === 'done') {
      return '#FFF8EC';
    }
    return '#FFF4E2';
  }

  build() {
    Column() {
      Row() {
        KidBrand({
          onTap: () => {
            this.onHome();
          }
        })
      }
      .width('100%').margin({ top: 8 })

      Column() {
        Stack() {
          Stack() {
            Image(kidArt(this.meta().art)).width('100%').height('100%').objectFit(ImageFit.Cover)
          }
          .width(150).height(150).borderRadius(46).backgroundColor('#FFFDF7').clip(true)

          Row() {
          }
          .width(16).height(16).borderRadius(8).backgroundColor(K3_SUN)
          .position({ x: '84%', y: 12 })

          Row() {
          }
          .width(10).height(10).borderRadius(5).backgroundColor(K3_CORAL_LIGHT)
          .position({ x: 2, y: '78%' })

          Row() {
          }
          .width(8).height(8).borderRadius(4).backgroundColor('#9ED7F4')
          .position({ x: '84%', y: '88%' })
        }
        .width(176).height(176)

        Text(this.meta().title)
          .fontSize(27).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
          .textAlign(TextAlign.Center).margin({ top: 14 })

        Text(this.meta().desc)
          .fontSize(15).fontWeight(600).fontColor(K3_INK_SOFT)
          .textAlign(TextAlign.Center).lineHeight(24)
          .constraintSize({ maxWidth: 320 }).margin({ top: 10 })

        Column() {
          KidCta({
            text: this.meta().btn,
            active: true,
            btnHeight: 58,
            showPlay: true,
            onTap: () => {
              this.onHome();
            }
          })
        }
        .width('100%').margin({ top: 28 })

        if (this.meta().mini.length > 0) {
          Text(this.meta().mini)
            .fontSize(11.5).fontWeight(600).fontColor(K3_INK_MUTED)
            .textAlign(TextAlign.Center).margin({ top: 10 })
        }
      }
      .width('100%').layoutWeight(1)
      .justifyContent(FlexAlign.Center).alignItems(HorizontalAlign.Center)
    }
    .width('100%').height('100%')
    .padding({ left: 22, right: 22, bottom: 20 })
    .linearGradient({ angle: 180, colors: [[this.skyTop(), 0.0], [this.skyMid(), 0.5], [this.skyLow(), 1.0]] })
  }
}
