import { DEFAULT_BASE } from '../common/Prefs';

// 首次设置 / 服务端不可达时的连接与生日设置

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

  build() {
    Scroll() {
      Column() {
        Text('👶').fontSize(56)
        Text('宝宝动画').fontSize(28).fontWeight(800).fontColor('#2D2A26').margin({ top: 12 })
        Text('填好宝宝生日，就能看到适合当前年龄的动画啦')
          .fontSize(14).fontColor('#9A9388').margin({ top: 6 })

        if (this.offline.length > 0) {
          Text('连接服务端失败：' + this.offline)
            .fontSize(13).fontWeight(FontWeight.Bold).fontColor('#D9534F')
            .width('100%').padding(12).borderRadius(16).backgroundColor('#FFF0F0').margin({ top: 16 })
        }

        Text('服务端地址')
          .fontSize(14).fontWeight(800).fontColor('#2D2A26')
          .width('100%').margin({ top: 24, bottom: 8 })
        TextInput({ placeholder: 'http://10.0.2.2:3000', text: this.base })
          .height(52).fontSize(15).backgroundColor('#F7F5F2').borderRadius(16)
          .onChange((v: string) => {
            this.base = v;
          })
        Text('模拟器用 10.0.2.2 指向电脑；真机填电脑局域网 IP（需与手机同一网络）')
          .fontSize(12).fontColor('#9A9388').width('100%').margin({ top: 6 })

        Text('宝宝生日')
          .fontSize(14).fontWeight(800).fontColor('#2D2A26')
          .width('100%').margin({ top: 20, bottom: 8 })
        TextInput({ placeholder: '例如 2024-05-18', text: this.birthday })
          .height(52).fontSize(15).backgroundColor('#F7F5F2').borderRadius(16)
          .onChange((v: string) => {
            this.birthday = v;
          })
        Text('格式 YYYY-MM-DD，用于计算年龄与分区（启蒙/探索/进阶）')
          .fontSize(12).fontColor('#9A9388').width('100%').margin({ top: 6 })

        Text('后台授权密钥')
          .fontSize(14).fontWeight(800).fontColor('#2D2A26')
          .width('100%').margin({ top: 20, bottom: 8 })
        TextInput({ placeholder: '首次启动见服务端 data/admin-key.txt', text: this.key })
          .type(InputType.Password)
          .height(52).fontSize(15).backgroundColor('#F7F5F2').borderRadius(16)
          .onChange((v: string) => {
            this.key = v;
          })
        Text('粘贴 512-bit 随机授权密钥；验证一次后本机保存令牌')
          .fontSize(12).fontColor('#9A9388').width('100%').margin({ top: 6 })

        if (this.err.length > 0) {
          Text(this.err)
            .fontSize(13).fontWeight(FontWeight.Bold).fontColor('#D9534F')
            .width('100%').margin({ top: 14 })
        }

        Button(this.busy ? '连接中…' : '保存并进入')
          .width('100%').height(52).borderRadius(18)
          .backgroundColor('#FF9F43').fontColor(Color.White).fontSize(16).fontWeight(FontWeight.Bold)
          .enabled(!this.busy && this.base.trim().length > 0 && this.birthday.trim().length > 0 &&
            this.key.trim().length > 0)
          .margin({ top: 28 })
          .onClick(() => {
            this.submit();
          })
        Text('内容保存在家庭服务端，本机只保留设备凭证')
          .fontSize(12).fontColor('#9A9388').textAlign(TextAlign.Center).width('100%').margin({ top: 14 })
      }
      .width('100%').padding({ left: 20, right: 20, top: 32, bottom: 32 })
      .alignItems(HorizontalAlign.Start)
    }
    .width('100%').height('100%').backgroundColor('#FDF7EF').scrollBar(BarState.Off)
  }
}
