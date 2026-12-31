import { computeAge, ruleOf, zoneOf } from '../common/Core';
import { KidBrand, KidCta, KidSkyBg } from './KidV3';
import {
  K3_CORAL,
  K3_CREAM_LINE,
  K3_EDGE_SOFT,
  K3_INK,
  K3_INK_MUTED,
  K3_INK_SOFT,
  K3_INK_STRONG,
  K3_PAPER_BOTTOM,
  K3_PAPER_TOP,
  K3_SKY_MID
} from '../common/Theme';

// ============================================================
// 首启设置（V3 生日引导）：天空背景 + 气泡与三张插画 + 纸面卡片
// 年 / 月 / 日滚轮 + 分区与时长实时预览；数据提交仍走 Index.completeSetup
// ============================================================

@Component
struct KidWheel {
  @Prop value: string = '';
  @Prop unit: string = '';
  onUp: () => void = () => {};
  onDown: () => void = () => {};

  build() {
    Column() {
      Row() {
        Text('▲').fontSize(10).fontWeight(FontWeight.Bold).fontColor(K3_INK_SOFT)
      }
      .width(34).height(34).borderRadius(17).backgroundColor('#FFFEF9')
      .justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center)
      .shadow({ radius: 4, color: K3_EDGE_SOFT, offsetX: 0, offsetY: 2 })
      .onClick(() => {
        this.onUp();
      })

      Row() {
        Text(this.value)
          .fontSize(20).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
          .textAlign(TextAlign.Center)
      }
      .width('100%').height(54).justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center)
      .backgroundColor('#FFF7EA').borderRadius(18)
      .border({ width: 1, color: K3_CREAM_LINE })
      .margin({ top: 6, bottom: 6 })

      Row() {
        Text('▼').fontSize(10).fontWeight(FontWeight.Bold).fontColor(K3_INK_SOFT)
      }
      .width(34).height(34).borderRadius(17).backgroundColor('#FFFEF9')
      .justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center)
      .shadow({ radius: 4, color: K3_EDGE_SOFT, offsetX: 0, offsetY: 2 })
      .onClick(() => {
        this.onDown();
      })

      Text(this.unit)
        .fontSize(11).fontWeight(FontWeight.Bold).fontColor(K3_INK_MUTED)
        .margin({ top: 4 })
    }
    .width('100%').alignItems(HorizontalAlign.Center)
  }
}

@Component
export struct SetupView {
  @Prop offline: string = '';
  onSubmit: (birthday: string) => Promise<string> = (): Promise<string> => Promise.resolve('');
  onRetry: () => void = () => {};
  @State year: number = 2024;
  @State month: number = 6;
  @State day: number = 1;
  @State busy: boolean = false;
  @State err: string = '';

  aboutToAppear(): void {
    const now: Date = new Date();
    this.year = now.getFullYear() - 2;
    if (this.year < 2018) {
      this.year = 2018;
    }
  }

  private minYear(): number {
    return new Date().getFullYear() - 11;
  }

  private maxYear(): number {
    return new Date().getFullYear();
  }

  private maxDay(): number {
    return new Date(this.year, this.month, 0).getDate();
  }

  private safeDay(): number {
    const m: number = this.maxDay();
    return this.day > m ? m : (this.day < 1 ? 1 : this.day);
  }

  private pad2(n: number): string {
    return n < 10 ? '0' + n.toString() : n.toString();
  }

  private birth(): string {
    return this.year.toString() + '-' + this.pad2(this.month) + '-' + this.pad2(this.safeDay());
  }

  private previewText(): string {
    const birth: string = this.birth();
    const age = computeAge(birth, new Date());
    const zone: string = zoneOf(age);
    const rule = ruleOf(zone);
    let s: string = age.years.toString() + ' 岁';
    if (age.months > 0) {
      s += ' ' + age.months.toString() + ' 个月';
    }
    s += ' · ' + zone + '分区 · 每天最多 ' + Math.floor(rule.dailySec / 60).toString() + ' 分钟 · 单次 ' +
      Math.floor(rule.onceSec / 60).toString() + ' 分钟';
    return s;
  }

  private stepYear(delta: number): void {
    const next: number = this.year + delta;
    if (next < this.minYear() || next > this.maxYear()) {
      return;
    }
    this.year = next;
    const m: number = this.maxDay();
    if (this.day > m) {
      this.day = m;
    }
  }

  private stepMonth(delta: number): void {
    let next: number = this.month + delta;
    if (next > 12) {
      next = 1;
    }
    if (next < 1) {
      next = 12;
    }
    this.month = next;
    const m: number = this.maxDay();
    if (this.day > m) {
      this.day = m;
    }
  }

  private stepDay(delta: number): void {
    const max: number = this.maxDay();
    let next: number = this.safeDay() + delta;
    if (next > max) {
      next = 1;
    }
    if (next < 1) {
      next = max;
    }
    this.day = next;
  }

  private async submit(): Promise<void> {
    if (this.busy) {
      return;
    }
    const y: number = this.year;
    const m: number = this.month;
    const d: number = this.safeDay();
    const dt: Date = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d || dt.getTime() > Date.now()) {
      this.err = '请选择宝宝的真实出生年月日';
      return;
    }
    this.busy = true;
    this.err = '';
    const msg: string = await this.onSubmit(this.birth());
    this.busy = false;
    if (msg.length > 0) {
      this.err = msg;
    }
  }

  @Builder
  ArtChip(res: Resource) {
    Stack() {
      Image(res).width('100%').height('100%').objectFit(ImageFit.Cover)
    }
    .width(42).height(42).borderRadius(14).backgroundColor('#FFFDF7').clip(true)
  }

  build() {
    Stack({ alignContent: Alignment.Top }) {
      KidSkyBg()

      Scroll() {
        Column() {
          Row() {
            KidBrand()
          }
          .width('100%')

          // 气泡 + 三张小插画
          Row() {
            Column() {
              Text('嗨，宝贝！')
                .fontSize(14).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
                .padding({ left: 12, right: 12, top: 8, bottom: 8 })
                .backgroundColor('#FFFDF7').borderRadius(18)

              Text('欢迎来到 BabyVideo')
                .fontSize(10.5).fontWeight(FontWeight.Bold).fontColor('#8B6B50')
                .margin({ top: 8 })
              Text('宝贝的生日是哪一天？')
                .fontSize(22).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
                .lineHeight(28).margin({ top: 2 })
            }
            .alignItems(HorizontalAlign.Start).layoutWeight(1)

            Row({ space: 5 }) {
              this.ArtChip($r('app.media.kid_bunny'))
              this.ArtChip($r('app.media.kid_star'))
              this.ArtChip($r('app.media.kid_moon'))
            }
            .margin({ left: 8 })
          }
          .width('100%').alignItems(VerticalAlign.Center).margin({ top: 10 })

          if (this.offline.length > 0) {
            Column() {
              Text('暂时连不上家里的服务端')
                .fontSize(18).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
              Text(this.offline)
                .fontSize(12.5).fontWeight(600).fontColor(K3_INK_SOFT)
                .textAlign(TextAlign.Center).lineHeight(19).margin({ top: 6 })
              Text('重试连接')
                .fontSize(16).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
                .width('100%').height(54).textAlign(TextAlign.Center)
                .backgroundColor('#FFF3E2').borderRadius(18).margin({ top: 14 })
                .onClick(() => {
                  this.onRetry();
                })
            }
            .width('100%').padding(16).margin({ top: 14 })
            .alignItems(HorizontalAlign.Center)
            .linearGradient({ angle: 180, colors: [[K3_PAPER_TOP, 0.0], [K3_PAPER_BOTTOM, 1.0]] })
            .borderRadius(26)
          } else {
            Column() {
              Text('欢迎来到 BabyVideo')
                .fontSize(10.5).fontWeight(FontWeight.Bold).fontColor('#8B6B50')
                .width('100%').textAlign(TextAlign.Center)
              Text('选一选宝宝的生日')
                .fontSize(20).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
                .width('100%').textAlign(TextAlign.Center).margin({ top: 2 })
              Text('我们会按生日算出年龄和分区，准备好今天能看的故事。')
                .fontSize(12).fontWeight(600).fontColor(K3_INK_SOFT)
                .textAlign(TextAlign.Center).lineHeight(18).width('100%').margin({ top: 4 })

              Row({ space: 8 }) {
                Column() {
                  KidWheel({
                    value: this.year.toString(),
                    unit: '年',
                    onUp: () => {
                      this.stepYear(1);
                    },
                    onDown: () => {
                      this.stepYear(-1);
                    }
                  })
                }
                .layoutWeight(1.25)

                Column() {
                  KidWheel({
                    value: this.pad2(this.month),
                    unit: '月',
                    onUp: () => {
                      this.stepMonth(1);
                    },
                    onDown: () => {
                      this.stepMonth(-1);
                    }
                  })
                }
                .layoutWeight(1)

                Column() {
                  KidWheel({
                    value: this.pad2(this.safeDay()),
                    unit: '日',
                    onUp: () => {
                      this.stepDay(1);
                    },
                    onDown: () => {
                      this.stepDay(-1);
                    }
                  })
                }
                .layoutWeight(1)
              }
              .width('100%').alignItems(VerticalAlign.Top).margin({ top: 14 })

              // 分区 / 时长预览
              Row() {
                Row() {
                }
                .width(8).height(8).borderRadius(4).backgroundColor(K3_CORAL)

                Text(this.previewText())
                  .fontSize(11.5).fontWeight(FontWeight.Bold).fontColor(K3_INK)
                  .lineHeight(16).layoutWeight(1).margin({ left: 8 })
              }
              .width('100%').padding({ left: 12, right: 12, top: 9, bottom: 9 })
              .backgroundColor('#FFF3E2').borderRadius(999)
              .alignItems(VerticalAlign.Center).margin({ top: 12 })

              if (this.err.length > 0) {
                Text('⚠ ' + this.err)
                  .fontSize(12).fontWeight(FontWeight.Bold).fontColor('#C4472B')
                  .textAlign(TextAlign.Center).width('100%').margin({ top: 10 })
              }

              Column() {
                KidCta({
                  text: this.busy ? '正在保存…' : '确定，开始看动画',
                  active: !this.busy,
                  btnHeight: 56,
                  showPlay: true,
                  onTap: () => {
                    this.submit();
                  }
                })
              }
              .width('100%').margin({ top: 14 })

              Text('以后可以在家长中心修改生日')
                .fontSize(11).fontWeight(600).fontColor(K3_INK_MUTED)
                .textAlign(TextAlign.Center).width('100%').margin({ top: 10 })
            }
            .width('100%').padding({ left: 14, right: 14, top: 16, bottom: 16 })
            .alignItems(HorizontalAlign.Center)
            .linearGradient({ angle: 180, colors: [[K3_PAPER_TOP, 0.0], [K3_PAPER_BOTTOM, 1.0]] })
            .borderRadius(28).margin({ top: 14 })
          }

          Text('内容来自家庭服务端 · 无广告')
            .fontSize(11.5).fontWeight(600).fontColor(K3_INK_MUTED)
            .textAlign(TextAlign.Center).width('100%').margin({ top: 12 })
        }
        .width('100%').padding({ left: 16, right: 16, top: 8, bottom: 18 })
        .alignItems(HorizontalAlign.Start)
      }
      .width('100%').height('100%').scrollBar(BarState.Off)
    }
    .width('100%').height('100%').backgroundColor(K3_SKY_MID)
  }
}
