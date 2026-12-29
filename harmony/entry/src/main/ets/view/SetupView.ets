import {
  COLOR_BG,
  COLOR_CARD,
  COLOR_FIELD,
  COLOR_INK,
  COLOR_MUTED,
  COLOR_PRIMARY,
  COLOR_PRIMARY_SOFT,
  COLOR_SUB
} from '../common/Theme';

// 首启设置：只需填写宝宝出生年月日，服务端地址与授权均不需要
// 与 Web / Android 端保持一致的固定视口与视觉风格

@Component
export struct SetupView {
  @Prop offline: string = '';
  onSubmit: (birthday: string) => Promise<string> = (): Promise<string> => Promise.resolve('');
  onRetry: () => void = () => {};
  @State year: string = '2023';
  @State month: string = '6';
  @State day: string = '1';
  @State busy: boolean = false;
  @State err: string = '';

  private async submit(): Promise<void> {
    if (this.busy) {
      return;
    }
    const y: number = Number(this.year.trim());
    const m: number = Number(this.month.trim());
    const d: number = Number(this.day.trim());
    if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d) ||
      y < 2018 || m < 1 || m > 12 || d < 1 || d > 31) {
      this.err = '请选择宝宝的真实出生年月日';
      return;
    }
    const dt: Date = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d ||
      dt.getTime() > Date.now()) {
      this.err = '请选择宝宝的真实出生年月日';
      return;
    }
    this.busy = true;
    this.err = '';
    const yy: string = y.toString();
    const mm: string = m < 10 ? '0' + m.toString() : m.toString();
    const dd: string = d < 10 ? '0' + d.toString() : d.toString();
    const msg: string = await this.onSubmit(yy + '-' + mm + '-' + dd);
    this.busy = false;
    if (msg.length > 0) {
      this.err = msg;
    }
  }

  @Builder
  Banner(text: string) {
    Text(text)
      .fontSize(15).fontWeight(600).fontColor('#C94A4A').lineHeight(22)
      .width('100%').padding(14).backgroundColor('#FFF0F0').borderRadius(18).margin({ top: 14 })
  }

  @Builder
  DateField(label: string, value: string, onInput: (v: string) => void) {
    Column() {
      Text(label).fontSize(14).fontWeight(600).fontColor(COLOR_SUB)
      TextInput({ placeholder: label, text: value })
        .type(InputType.Number)
        .height(56).fontSize(16).fontWeight(600).fontColor(COLOR_INK)
        .placeholderColor(COLOR_MUTED).placeholderFont({ size: 16, weight: 500 })
        .padding({ left: 18, right: 18 })
        .backgroundColor(COLOR_FIELD).borderRadius(20).caretColor(COLOR_PRIMARY)
        .width('100%').margin({ top: 6 })
        .onChange((v: string) => {
          onInput(v);
        })
    }
    .alignItems(HorizontalAlign.Center)
    .layoutWeight(1)
  }

  build() {
    Column() {
      Column() {
        Text('👶').fontSize(42).textAlign(TextAlign.Center)
          .width(84).height(84).backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(42)
        Text('宝宝动画')
          .fontSize(30).fontWeight(FontWeight.Bold).fontColor(COLOR_INK).margin({ top: 16 })
        Text('只需填写出生年月日，就能看到适合当前年龄的动画啦')
          .fontSize(16).fontColor(COLOR_SUB).lineHeight(24).margin({ top: 6 })

        if (this.offline.length > 0) {
          this.Banner('⚠️ 连接服务端失败：' + this.offline)
          Button('↻ 重试连接')
            .width('100%').height(60).borderRadius(20).margin({ top: 24 })
            .backgroundColor(COLOR_PRIMARY).fontColor(Color.White)
            .fontSize(18).fontWeight(600)
            .onClick(() => {
              this.onRetry();
            })
        } else {
          Column() {
            Text('宝宝的生日是哪天？')
              .fontSize(20).fontWeight(600).fontColor(COLOR_INK)
              .width('100%').margin({ top: 2, bottom: 6 })
            Text('格式 YYYY-MM-DD，用于计算年龄与分区（启蒙/探索/进阶）')
              .fontSize(14).fontColor(COLOR_SUB).lineHeight(20).width('100%')
            Row({ space: 10 }) {
              this.DateField('年', this.year, (v: string) => { this.year = v; })
              this.DateField('月', this.month, (v: string) => { this.month = v; })
              this.DateField('日', this.day, (v: string) => { this.day = v; })
            }
            .width('100%').margin({ top: 18 }).alignItems(VerticalAlign.Bottom)
          }
          .width('100%').padding(20).margin({ top: 20 })
          .backgroundColor(COLOR_CARD).borderRadius(28)
          .shadow({ radius: 16, color: '#14263238', offsetX: 0, offsetY: 6 })
          .alignItems(HorizontalAlign.Start)

          if (this.err.length > 0) {
            this.Banner('⚠️ ' + this.err)
          }

          Button(this.busy ? '正在保存…' : '确定，开始看动画')
            .width('100%').height(60).borderRadius(20).margin({ top: 24 })
            .backgroundColor(COLOR_PRIMARY).fontColor(Color.White)
            .fontSize(18).fontWeight(600)
            .enabled(!this.busy).opacity(this.busy ? 0.5 : 1)
            .onClick(() => {
              this.submit();
            })
        }
        Text('内容来自家庭服务端 · 无广告')
          .fontSize(14).fontColor(COLOR_MUTED).textAlign(TextAlign.Center).width('100%').margin({ top: 14 })
      }
      .width('100%').constraintSize({ maxWidth: 560 })
      .alignItems(HorizontalAlign.Start)
    }
    .width('100%').height('100%').backgroundColor(COLOR_BG)
    .padding({ left: 20, right: 20, top: 20, bottom: 20 })
    .justifyContent(FlexAlign.Center)
  }
}
