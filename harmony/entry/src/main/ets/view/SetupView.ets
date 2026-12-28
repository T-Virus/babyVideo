import { DEFAULT_BASE } from '../common/Prefs';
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

// 首次设置 / 服务端不可达时的连接与生日设置
// 按《3～5 岁儿童视频 APP 统一设计规范》重构，与 Web、Android 端保持一致

@Component
export struct SetupView {
  @Prop initialBase: string = DEFAULT_BASE;
  @Prop offline: string = '';
  onSubmit: (base: string, birthday: string, key: string) => Promise<string> =
    (): Promise<string> => Promise.resolve('');
  @State base: string = '';
  @State birthday: string = '';
  @State key: string = '';
  @State busy: boolean = false;
  @State err: string = '';

  aboutToAppear(): void {
    this.base = this.initialBase;
  }

  private async submit(): Promise<void> {
    if (this.busy) {
      return;
    }
    const b: string = this.base.trim();
    const d: string = this.birthday.trim();
    const k: string = this.key.trim();
    if (b.length === 0 || d.length === 0 || k.length === 0) {
      this.err = '请填写服务端地址、宝宝生日和后台授权密钥';
      return;
    }
    this.busy = true;
    this.err = '';
    const msg: string = await this.onSubmit(b, d, k);
    this.busy = false;
    if (msg.length > 0) {
      this.err = msg;
    }
  }

  private canSubmit(): boolean {
    return !this.busy && this.base.trim().length > 0 && this.birthday.trim().length > 0 &&
      this.key.trim().length > 0;
  }

  @Builder
  Banner(text: string) {
    Text(text)
      .fontSize(15).fontWeight(FontWeight.SemiBold).fontColor('#C94A4A').lineHeight(22)
      .width('100%').padding(14).backgroundColor('#FFF0F0').borderRadius(18).margin({ top: 16 })
  }

  @Builder
  Field(label: string, placeholder: string, value: string, hint: string, isPassword: boolean,
    onInput: (v: string) => void) {
    Text(label)
      .fontSize(16).fontWeight(FontWeight.SemiBold).fontColor(COLOR_INK)
      .width('100%').margin({ top: 18, bottom: 8 })
    TextInput({ placeholder: placeholder, text: value })
      .type(isPassword ? InputType.Password : InputType.Normal)
      .height(56).fontSize(16).fontColor(COLOR_INK).placeholderColor(COLOR_MUTED)
      .backgroundColor(COLOR_FIELD).borderRadius(20).caretColor(COLOR_PRIMARY)
      .width('100%')
      .onChange((v: string) => {
        onInput(v);
      })
    Text(hint)
      .fontSize(14).fontColor(COLOR_SUB).lineHeight(20).width('100%').margin({ top: 6 })
  }

  build() {
    Scroll() {
      Row() {
        Column() {
          Text('👶').fontSize(42).textAlign(TextAlign.Center)
            .width(84).height(84).backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(42)
          Text('宝宝动画')
            .fontSize(30).fontWeight(FontWeight.Bold).fontColor(COLOR_INK).margin({ top: 16 })
          Text('填好宝宝生日，就能看到适合当前年龄的动画啦')
            .fontSize(16).fontColor(COLOR_SUB).lineHeight(24).margin({ top: 6 })

          if (this.offline.length > 0) {
            this.Banner('⚠️ 连接服务端失败：' + this.offline)
          }

          Column() {
            Text('服务端地址')
              .fontSize(16).fontWeight(FontWeight.SemiBold).fontColor(COLOR_INK)
              .width('100%').margin({ top: 2, bottom: 8 })
            TextInput({ placeholder: 'http://10.0.2.2:3000', text: this.base })
              .height(56).fontSize(16).fontColor(COLOR_INK).placeholderColor(COLOR_MUTED)
              .backgroundColor(COLOR_FIELD).borderRadius(20).caretColor(COLOR_PRIMARY)
              .width('100%')
              .onChange((v: string) => {
                this.base = v;
              })
            Text('模拟器用 10.0.2.2 指向电脑；真机填电脑局域网 IP（需与手机同一网络）')
              .fontSize(14).fontColor(COLOR_SUB).lineHeight(20).width('100%').margin({ top: 6 })

            this.Field('宝宝生日', '例如 2024-05-18', this.birthday,
              '格式 YYYY-MM-DD，用于计算年龄与分区（启蒙/探索/进阶）', false, (v: string) => {
                this.birthday = v;
              })

            this.Field('后台授权密钥', '首次启动见服务端 data/admin-key.txt', this.key,
              '粘贴 512-bit 随机授权密钥；验证一次后本机保存令牌', true, (v: string) => {
                this.key = v;
              })
          }
          .width('100%').padding(20).margin({ top: 20 })
          .backgroundColor(COLOR_CARD).borderRadius(28)
          .shadow({ radius: 16, color: '#14263238', offsetX: 0, offsetY: 6 })
          .alignItems(HorizontalAlign.Start)

          if (this.err.length > 0) {
            this.Banner('⚠️ ' + this.err)
          }

          Button(this.busy ? '连接中…' : '保存并进入')
            .width('100%').height(60).borderRadius(20).margin({ top: 24 })
            .backgroundColor(COLOR_PRIMARY).fontColor(Color.White)
            .fontSize(18).fontWeight(FontWeight.SemiBold)
            .enabled(this.canSubmit()).opacity(this.canSubmit() ? 1 : 0.5)
            .onClick(() => {
              this.submit();
            })
          Text('内容保存在家庭服务端，全部终端共享家庭额度')
            .fontSize(14).fontColor(COLOR_MUTED).textAlign(TextAlign.Center).width('100%').margin({ top: 14 })
        }
        .width('100%').constraintSize({ maxWidth: 560 })
        .padding({ left: 20, right: 20, top: 36, bottom: 36 })
        .alignItems(HorizontalAlign.Start)
      }
      .width('100%').justifyContent(FlexAlign.Center)
    }
    .width('100%').height('100%').backgroundColor(COLOR_BG).scrollBar(BarState.Off)
  }
}
