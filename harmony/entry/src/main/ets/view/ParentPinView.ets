import { KidBrand, KidCta, KidRoundBtn, KidSkyBg } from './KidV3';
import {
  K3_CORAL,
  K3_CORAL_DEEP,
  K3_CREAM,
  K3_CREAM_LINE,
  K3_EDGE_SOFT,
  K3_INK,
  K3_INK_MUTED,
  K3_INK_SOFT,
  K3_INK_STRONG,
  K3_ON_CTA,
  K3_PAPER_BOTTOM,
  K3_PAPER_TOP,
  K3_SKY_MID,
  K3_SUN
} from '../common/Theme';

// ============================================================
// 家长 PIN 数字键盘门禁（V3 原型主题）：
// 6 位数字自动验证 · 可切换键盘输入 · 忘记密码用后台授权密钥重设 ·
// 验证通过后进入家长中心（SettingsView，保持 V2 不变）
// ============================================================

@Component
export struct ParentPinView {
  @Prop parentPinConfigured: boolean = true;
  @Prop hasParentToken: boolean = false;
  @State checked: boolean = false;
  @State success: boolean = false;
  @State pin: string = '';
  @State busy: boolean = false;
  @State err: string = '';
  @State kbMode: boolean = false;
  @State recoverMode: boolean = false;
  @State adminKey: string = '';
  @State newPin: string = '';
  @State confirmPin: string = '';
  onBack: () => void = () => {};
  onEnterSettings: () => void = () => {};
  onRefreshGate: () => Promise<void> = (): Promise<void> => Promise.resolve();
  onVerifyPin: (pin: string) => Promise<string> = (pin: string): Promise<string> => Promise.resolve('');
  onRecoverPin: (adminKey: string, newPin: string) => Promise<string> =
    (adminKey: string, newPin: string): Promise<string> => Promise.resolve('');

  async aboutToAppear(): Promise<void> {
    await this.onRefreshGate();
    if (this.hasParentToken) {
      this.success = true;
    }
    this.checked = true;
  }

  private padRows(): string[][] {
    return [
      ['1', '2', '3'],
      ['4', '5', '6'],
      ['7', '8', '9'],
      ['blank', '0', 'del']
    ];
  }

  private dotIndexes(): number[] {
    return [0, 1, 2, 3, 4, 5];
  }

  private press(k: string): void {
    if (this.busy) {
      return;
    }
    this.err = '';
    if (k === 'del') {
      this.pin = this.pin.length > 0 ? this.pin.slice(0, this.pin.length - 1) : '';
      return;
    }
    if (this.pin.length >= 6) {
      return;
    }
    this.pin = this.pin + k;
    if (this.pin.length === 6 && !this.kbMode) {
      this.verify(this.pin);
    }
  }

  private async verify(p: string): Promise<void> {
    if (this.busy) {
      return;
    }
    const v: string = p.trim();
    if (v.length < 6) {
      this.err = '访问密码至少 6 位';
      return;
    }
    this.busy = true;
    this.err = '';
    const msg: string = await this.onVerifyPin(v);
    this.busy = false;
    if (msg.length === 0) {
      this.success = true;
      this.pin = '';
    } else {
      this.err = msg;
      this.pin = '';
    }
  }

  private async doRecover(): Promise<void> {
    if (this.busy) {
      return;
    }
    const np: string = this.newPin.trim();
    if (this.adminKey.trim().length === 0) {
      this.err = '请输入后台授权密钥';
      return;
    }
    if (np.length < 6) {
      this.err = '新访问密码至少 6 位';
      return;
    }
    if (np !== this.confirmPin.trim()) {
      this.err = '两次输入的新密码不一致';
      return;
    }
    this.busy = true;
    this.err = '';
    const msg: string = await this.onRecoverPin(this.adminKey, np);
    this.busy = false;
    if (msg.length === 0) {
      this.success = true;
      this.recoverMode = false;
      this.adminKey = '';
      this.newPin = '';
      this.confirmPin = '';
    } else {
      this.err = msg;
    }
  }

  @Builder
  LockBadge() {
    Row() {
      Text('🔒').fontSize(26)
    }
    .width(64).height(64).borderRadius(32).backgroundColor(K3_CREAM)
    .justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center)
  }

  @Builder
  ErrorLine() {
    if (this.err.length > 0) {
      Text('⚠ ' + this.err)
        .fontSize(12).fontWeight(FontWeight.Bold).fontColor('#C4472B')
        .textAlign(TextAlign.Center).width('100%').margin({ top: 10 })
    }
  }

  @Builder
  LinkLine(label: string, onTap: () => void) {
    Text(label)
      .fontSize(12.5).fontWeight(FontWeight.Bold).fontColor(K3_INK_SOFT)
      .padding({ left: 8, right: 8, top: 7, bottom: 7 })
      .onClick(() => {
        onTap();
      })
  }

  @Builder
  V3Field(placeholder: string, value: string, onChange: (v: string) => void) {
    TextInput({ placeholder: placeholder, text: value })
      .height(52).fontSize(15).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
      .placeholderColor('#B89C80').placeholderFont({ size: 14, weight: FontWeight.Bold })
      .padding({ left: 14, right: 14 })
      .backgroundColor('#FFF7EA').borderRadius(18).caretColor(K3_CORAL)
      .width('100%').margin({ top: 8 })
      .onChange((v: string) => {
        onChange(v);
      })
  }

  @Builder
  SuccessBlock() {
    Column() {
      Row() {
        Text('✓').fontSize(30).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
      }
      .width(72).height(72).borderRadius(36).backgroundColor(K3_SUN)
      .justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center)

      Text('家长验证通过')
        .fontSize(21).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG).margin({ top: 14 })
      Text('输入正确啦，可以进入家长中心查看与修改设置。')
        .fontSize(12.5).fontWeight(600).fontColor(K3_INK_SOFT)
        .textAlign(TextAlign.Center).lineHeight(19).margin({ top: 6 })

      Column() {
        KidCta({
          text: '进入家长中心',
          active: true,
          btnHeight: 54,
          showPlay: false,
          onTap: () => {
            this.onEnterSettings();
          }
        })
      }
      .width('100%').margin({ top: 18 })

      Text('返回宝宝首页')
        .fontSize(13).fontWeight(FontWeight.Bold).fontColor(K3_INK_SOFT)
        .padding({ left: 10, right: 10, top: 10, bottom: 10 }).margin({ top: 8 })
        .onClick(() => {
          this.onBack();
        })
    }
    .width('100%').alignItems(HorizontalAlign.Center)
  }

  @Builder
  RecoverBlock() {
    Column() {
      this.LockBadge()
      Text('用后台授权密钥重设')
        .fontSize(20).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG).margin({ top: 10 })
      Text('忘记访问密码时，输入后台的授权密钥，就能重设一个新的访问密码。')
        .fontSize(12).fontWeight(600).fontColor(K3_INK_SOFT)
        .textAlign(TextAlign.Center).lineHeight(18).margin({ top: 6 })

      this.V3Field('后台授权密钥', this.adminKey, (v: string) => {
        this.adminKey = v.slice(0, 200);
      })
      this.V3Field('新访问密码（6~32 位）', this.newPin, (v: string) => {
        this.newPin = v.slice(0, 32);
      })
      this.V3Field('再输入一次新密码', this.confirmPin, (v: string) => {
        this.confirmPin = v.slice(0, 32);
      })

      this.ErrorLine()

      Column() {
        KidCta({
          text: this.busy ? '正在重设…' : '重设访问密码',
          active: !this.busy,
          btnHeight: 54,
          showPlay: false,
          onTap: () => {
            this.doRecover();
          }
        })
      }
      .width('100%').margin({ top: 14 })

      this.LinkLine('返回输入访问密码', () => {
        this.recoverMode = false;
        this.err = '';
      })
    }
    .width('100%').alignItems(HorizontalAlign.Center)
  }

  @Builder
  NotConfiguredBlock() {
    Column() {
      this.LockBadge()
      Text('还没有设置访问密码')
        .fontSize(20).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG).margin({ top: 10 })
      Text('先进入家长中心设置一个 6 位访问密码，之后这里就会要求输入密码解锁。')
        .fontSize(12.5).fontWeight(600).fontColor(K3_INK_SOFT)
        .textAlign(TextAlign.Center).lineHeight(19).margin({ top: 6 })
      Column() {
        KidCta({
          text: '去设置访问密码',
          active: true,
          btnHeight: 54,
          showPlay: false,
          onTap: () => {
            this.onEnterSettings();
          }
        })
      }
      .width('100%').margin({ top: 18 })
      this.LinkLine('返回宝宝首页', () => {
        this.onBack();
      })
    }
    .width('100%').alignItems(HorizontalAlign.Center)
  }

  @Builder
  PadBlock() {
    Column() {
      this.LockBadge()
      Text('请输入访问密码')
        .fontSize(21).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG).margin({ top: 10 })
      Text('家长中心可以查看与修改宝宝的时间设置，输入 6 位访问密码解锁。')
        .fontSize(12).fontWeight(600).fontColor(K3_INK_SOFT)
        .textAlign(TextAlign.Center).lineHeight(18).margin({ top: 6 })

      if (!this.kbMode) {
        Row({ space: 10 }) {
          ForEach(this.dotIndexes(), (i: number) => {
            Row() {
            }
            .width(14).height(14).borderRadius(7)
            .backgroundColor(i < this.pin.length ? K3_CORAL : '#EFE0CC')
          }, (i: number) => i.toString())
        }
        .justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center).margin({ top: 14 })
      } else {
        Column() {
        }
        .height(14).margin({ top: 14 })
      }

      this.ErrorLine()

      if (this.busy) {
        Text('正在验证…')
          .fontSize(12).fontWeight(FontWeight.Bold).fontColor(K3_INK_MUTED).margin({ top: 6 })
      }

      if (this.kbMode) {
        Row() {
          TextInput({ placeholder: '输入访问密码', text: this.pin })
            .height(52).fontSize(15).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
            .placeholderColor('#B89C80').padding({ left: 14, right: 14 })
            .backgroundColor('#FFF7EA').borderRadius(18).caretColor(K3_CORAL)
            .layoutWeight(1)
            .onChange((v: string) => {
              this.pin = v.slice(0, 32);
            })

          Row() {
            Text('解锁').fontSize(15).fontWeight(FontWeight.Bold).fontColor(K3_ON_CTA)
          }
          .width(84).height(52).borderRadius(18).backgroundColor(K3_CORAL)
          .justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center)
          .margin({ left: 8 })
          .onClick(() => {
            this.verify(this.pin);
          })
        }
        .width('100%').alignItems(VerticalAlign.Center).margin({ top: 12 })
      } else {
        Column() {
          ForEach(this.padRows(), (row: string[], ri: number) => {
            Row({ space: 8 }) {
              ForEach(row, (key: string) => {
                if (key === 'blank') {
                  Column() {
                  }
                  .layoutWeight(1).height(54)
                } else {
                  Row() {
                    if (key === 'del') {
                      Text('⌫').fontSize(20).fontWeight(FontWeight.Bold).fontColor(K3_INK_SOFT)
                    } else {
                      Text(key).fontSize(21).fontWeight(FontWeight.Bold).fontColor(K3_INK_STRONG)
                    }
                  }
                  .layoutWeight(1).height(54).borderRadius(18)
                  .justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center)
                  .linearGradient({
                    angle: 180,
                    colors: key === 'del'
                      ? [['#FFF9EC', 0.0], ['#FFEED8', 1.0]]
                      : [['#FFFEF9', 0.0], ['#FFF2DD', 1.0]]
                  })
                  .shadow({ radius: 4, color: K3_EDGE_SOFT, offsetX: 0, offsetY: 3 })
                  .onClick(() => {
                    this.press(key);
                  })
                }
              }, (key: string) => key)
            }
            .width('100%').alignItems(VerticalAlign.Center).margin({ bottom: 8 })
          }, (row: string[], ri: number) => ri.toString())
        }
        .width('100%').margin({ top: 12 })
      }

      Text(this.kbMode ? '用数字键盘输入' : '用键盘输入密码')
        .fontSize(12.5).fontWeight(FontWeight.Bold).fontColor(K3_INK_SOFT)
        .padding({ left: 8, right: 8, top: 7, bottom: 7 })
        .onClick(() => {
          this.kbMode = !this.kbMode;
          this.err = '';
          this.pin = '';
        })
      this.LinkLine('忘记密码？用后台授权密钥重设', () => {
        this.recoverMode = true;
        this.err = '';
        this.pin = '';
      })
      this.LinkLine('返回儿童端', () => {
        this.onBack();
      })
    }
    .width('100%').alignItems(HorizontalAlign.Center)
  }

  build() {
    Stack({ alignContent: Alignment.Top }) {
      KidSkyBg()

      Column() {
        Row() {
          KidBrand({
            onTap: () => {
              this.onBack();
            }
          })
          Blank()
          KidRoundBtn({
            glyph: '←',
            onTap: () => {
              this.onBack();
            }
          })
        }
        .width('100%').alignItems(VerticalAlign.Center)

        Column() {
          Column() {
            if (!this.checked) {
              LoadingProgress().width(30).height(30).color(K3_CORAL)
              Text('正在确认家长验证…')
                .fontSize(13).fontWeight(FontWeight.Bold).fontColor(K3_INK_SOFT).margin({ top: 12 })
            } else if (this.success) {
              this.SuccessBlock()
            } else if (!this.parentPinConfigured) {
              this.NotConfiguredBlock()
            } else if (this.recoverMode) {
              this.RecoverBlock()
            } else {
              this.PadBlock()
            }
          }
          .width('100%').padding({ left: 18, right: 18, top: 20, bottom: 20 })
          .alignItems(HorizontalAlign.Center)
          .linearGradient({ angle: 180, colors: [[K3_PAPER_TOP, 0.0], [K3_PAPER_BOTTOM, 1.0]] })
          .borderRadius(30)
        }
        .width('100%').layoutWeight(1)
        .justifyContent(FlexAlign.Center).alignItems(HorizontalAlign.Center)
      }
      .width('100%').height('100%').padding({ left: 16, right: 16, top: 8, bottom: 12 })
      .constraintSize({ maxWidth: 560 })
    }
    .width('100%').height('100%').backgroundColor(K3_SKY_MID)
  }
}
