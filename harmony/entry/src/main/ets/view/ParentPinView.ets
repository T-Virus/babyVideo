import { KpCloud, KpCta, KpIcon, KpRoot, KpRoundButton, KpSunGlow } from './KpUi';
import {
  KP_CORAL,
  KP_INK_MUTED,
  KP_INK_SOFT,
  KP_INK_STRONG
} from '../common/Theme';

// ============================================================
// 家长 PIN 数字键盘门禁（严格对齐 Web app/parent/page.tsx +
// app/kid-proto.css 2327~2557 与 Android ui/KidParentPin.kt）：
// 无外框排版：天空渐变 + 云朵 + 太阳光晕；居中 PIN 区（锁图标 / 标题 /
// 说明 / 提示胶囊 / 6 位圆点 / 3×4 数字键盘或键盘输入 / 链接）；
// 支持后台授权密钥重设与验证通过态。
// ============================================================

@Component
struct PinLockBadge {
  @Prop compact: boolean = false;

  build() {
    Stack({ alignContent: Alignment.Center }) {
      // 白色外环 rgba(255,255,255,.55) 7px
      Stack()
        .width(this.compact ? 98 : 118)
        .height(this.compact ? 98 : 118)
        .borderRadius(this.compact ? 35 : 41)
        .backgroundColor('#8CFFFFFF')
      // 底部硬边 0 10px 0 rgba(160,90,50,.12)
      Stack()
        .width(this.compact ? 84 : 104)
        .height(this.compact ? 84 : 104)
        .borderRadius(this.compact ? 28 : 34)
        .backgroundColor('#1FA05A32')
        .offset({ x: 0, y: 10 })
      // 锁面
      Stack({ alignContent: Alignment.Center }) {
        KpIcon({ kind: 'lock', iconColor: '#A45A2E', iconSize: this.compact ? 38 : 46 })
      }
      .width(this.compact ? 84 : 104)
      .height(this.compact ? 84 : 104)
      .borderRadius(this.compact ? 28 : 34)
      .linearGradient({ angle: 180, colors: [['#FFE7D6', 0.0], ['#FFD5BC', 1.0]] })
      .shadow({ radius: 34, color: '#2E785028', offsetX: 0, offsetY: 20 })
    }
    .width(this.compact ? 84 : 104)
    .height(this.compact ? 84 : 104)
  }
}

@Component
struct PinHintPill {
  @Prop compact: boolean = false;
  @Prop hintText: string = '';
  @Prop isError: boolean = false;

  build() {
    Row() {
      Text(this.hintText)
        .fontSize(this.compact ? 13 : 15)
        .fontWeight(800)
        .fontColor(this.isError ? '#B3472A' : '#9B6A25')
        .lineHeight(this.compact ? 18 : 21)
        .maxLines(1)
        .textOverflow({ overflow: TextOverflow.Ellipsis })
    }
    .height(this.compact ? 34 : 40)
    .padding({ left: this.compact ? 16 : 20, right: this.compact ? 16 : 20 })
    .justifyContent(FlexAlign.Center)
    .alignItems(VerticalAlign.Center)
    .constraintSize({ maxWidth: '100%' })
    .borderRadius(999)
    .backgroundColor(this.isError ? '#FFE4DC' : '#F0FFF6E2')
    .shadow({ radius: 3, color: '#29BE965A', offsetX: 0, offsetY: 3 })
  }
}

@Component
struct PinKeyBtn {
  @Prop compact: boolean = false;
  @Prop label: string = '';
  @Prop isSoft: boolean = false;
  @Prop keyW: number = 100;
  @Prop ctaEnabled: boolean = true;
  onTap: () => void = () => {};

  build() {
    Stack({ alignContent: Alignment.Center }) {
      // 底部硬边：0 4px 0 / 0 6px 0
      Stack()
        .width(this.keyW)
        .height(this.compact ? 56 : 76)
        .borderRadius(this.compact ? 18 : 26)
        .backgroundColor(this.isSoft ? '#DDD0BC' : '#E7D6BE')
        .offset({ x: 0, y: this.compact ? 4 : 6 })
      // 键帽
      Stack({ alignContent: Alignment.Center }) {
        if (this.isSoft) {
          KpIcon({ kind: 'del', iconColor: KP_INK_STRONG, iconSize: this.compact ? 22 : 30 })
        } else {
          Text(this.label)
            .fontSize(this.compact ? 28 : 36)
            .fontWeight(800)
            .fontColor(KP_INK_STRONG)
        }
      }
      .width(this.keyW)
      .height(this.compact ? 56 : 76)
      .borderRadius(this.compact ? 18 : 26)
      .backgroundColor(this.isSoft ? '#F4EEE4' : '#FFF7EA')
    }
    .width(this.keyW)
    .height(this.compact ? 56 : 76)
    .shadow({
      radius: this.compact ? 11 : 16,
      color: this.isSoft ? '#146E5028' : '#1A6E5028',
      offsetX: 0,
      offsetY: this.compact ? 7 : 10
    })
    .onClick(() => {
      if (this.ctaEnabled) {
        this.onTap();
      }
    })
  }
}

@Component
struct PinLinkText {
  @Prop linkText: string = '';
  @Prop compact: boolean = false;
  @Prop soft: boolean = false;
  onTap: () => void = () => {};

  private linkColor(): string {
    return this.soft ? KP_INK_MUTED : '#8C6A4B';
  }

  build() {
    Text(this.linkText)
      .fontSize(this.soft ? (this.compact ? 13 : 16) : (this.compact ? 14 : 17))
      .fontWeight(800)
      .fontColor(this.linkColor())
      .decoration({
        type: this.soft ? TextDecorationType.None : TextDecorationType.Underline,
        color: this.linkColor()
      })
      .padding({
        left: 6,
        right: 6,
        top: this.compact ? 4 : 5,
        bottom: this.compact ? 4 : 5
      })
      .onClick(() => {
        this.onTap();
      })
  }
}

@Component
struct KpPinField {
  @Prop compact: boolean = false;
  @Prop fieldValue: string = '';
  @Prop placeholder: string = '';
  @Prop isPwd: boolean = false;
  @Prop fieldW: number = 470;
  onFieldChange: (v: string) => void = (v: string) => {};

  build() {
    TextInput({ placeholder: this.placeholder, text: this.fieldValue })
      .type(this.isPwd ? InputType.Password : InputType.Normal)
      .showPasswordIcon(false)
      .width(this.fieldW)
      .height(this.compact ? 44 : 56)
      .fontSize(this.compact ? 15 : 19)
      .fontWeight(800)
      .fontColor(KP_INK_STRONG)
      .placeholderColor('#B89C80')
      .placeholderFont({ size: this.compact ? 15 : 19, weight: FontWeight.Bold })
      .padding({ left: this.compact ? 13 : 18, right: this.compact ? 13 : 18 })
      .backgroundColor('#FFF7EA')
      .borderRadius(this.compact ? 14 : 20)
      .caretColor(KP_CORAL)
      .onChange((v: string) => {
        this.onFieldChange(v);
      })
  }
}

@Component
export struct ParentPinView {
  @StorageProp('winWidth') winWidth: number = 360;
  @StorageProp('winHeight') winHeight: number = 640;
  @Prop parentPinConfigured: boolean = true;
  @Prop hasParentToken: boolean = false;
  @State checked: boolean = false;
  @State success: boolean = false;
  @State pin: string = '';
  @State busy: boolean = false;
  @State err: string = '';
  @State lockedLeft: number = 0;
  @State kbMode: boolean = false;
  @State recoverMode: boolean = false;
  @State adminKey: string = '';
  @State newPin: string = '';
  @State confirmPin: string = '';
  onBack: () => void = () => {};
  onEnterSettings: () => void = () => {};
  // 返回门禁状态：0 未设置访问密码 · 1 已设置未解锁 · 2 已解锁
  onRefreshGate: () => Promise<number> = (): Promise<number> => Promise.resolve(1);
  onVerifyPin: (pin: string) => Promise<string> = (pin: string): Promise<string> => Promise.resolve('');
  onRecoverPin: (adminKey: string, newPin: string) => Promise<string> =
    (adminKey: string, newPin: string): Promise<string> => Promise.resolve('');
  private lockTimer: number = -1;

  private isCompact(): boolean {
    return this.winWidth < 600 && this.winHeight > this.winWidth;
  }

  private cardW(): number {
    if (this.isCompact()) {
      const w: number = this.winWidth - 38;
      if (w > 440) {
        return 440;
      }
      return w < 200 ? 200 : w;
    }
    return 560;
  }

  private fieldW(): number {
    const cw: number = this.cardW();
    return cw < 470 ? cw : 470;
  }

  private keyW(): number {
    const gap: number = this.isCompact() ? 11 : 16;
    return (this.fieldW() - gap * 2) / 3;
  }

  async aboutToAppear(): Promise<void> {
    const st: number = await this.onRefreshGate();
    if (st === 0) {
      this.onEnterSettings();
      return;
    }
    if (st === 2) {
      this.success = true;
    }
    this.checked = true;
  }

  aboutToDisappear(): void {
    if (this.lockTimer >= 0) {
      clearInterval(this.lockTimer);
      this.lockTimer = -1;
    }
  }

  private startLockTimer(): void {
    if (this.lockTimer >= 0) {
      clearInterval(this.lockTimer);
      this.lockTimer = -1;
    }
    if (this.lockedLeft <= 0) {
      return;
    }
    this.lockTimer = setInterval(() => {
      this.lockedLeft = this.lockedLeft > 0 ? this.lockedLeft - 1 : 0;
      if (this.lockedLeft <= 0 && this.lockTimer >= 0) {
        clearInterval(this.lockTimer);
        this.lockTimer = -1;
      }
    }, 1000);
  }

  private parseLockSec(msg: string): number {
    const idx: number = msg.indexOf('秒');
    if (idx <= 0) {
      return 0;
    }
    let i: number = idx - 1;
    let digits: string = '';
    while (i >= 0) {
      const ch: string = msg.charAt(i);
      if (ch >= '0' && ch <= '9') {
        digits = ch + digits;
        i--;
      } else {
        break;
      }
    }
    if (digits.length === 0) {
      return 0;
    }
    const n: number = Number.parseInt(digits);
    return Number.isNaN(n) ? 0 : n;
  }

  private hintText(): string {
    if (this.busy) {
      return '正在验证…';
    }
    if (this.lockedLeft > 0) {
      return '请 ' + this.lockedLeft.toString() + ' 秒后重试';
    }
    if (this.err.length > 0) {
      return this.err;
    }
    if (this.kbMode) {
      return '请输入访问密码';
    }
    return '请输入 6 位访问密码';
  }

  private press(k: string): void {
    if (this.busy || this.success || this.lockedLeft > 0 || this.kbMode) {
      return;
    }
    if (k === 'del') {
      this.pin = this.pin.length > 0 ? this.pin.slice(0, this.pin.length - 1) : '';
      return;
    }
    if (k === 'blank' || this.pin.length >= 6) {
      return;
    }
    const next: string = this.pin + k;
    this.pin = next;
    if (next.length === 6) {
      this.verify(next);
    }
  }

  private async verify(p: string): Promise<void> {
    if (this.busy) {
      return;
    }
    if (p.length === 0) {
      return;
    }
    if (this.lockedLeft > 0) {
      return;
    }
    this.busy = true;
    this.err = '';
    const msg: string = await this.onVerifyPin(p);
    this.busy = false;
    if (msg.length === 0) {
      this.pin = '';
      this.success = true;
    } else {
      this.err = msg;
      this.pin = '';
      const sec: number = this.parseLockSec(msg);
      if (sec > 0) {
        this.lockedLeft = sec;
        this.startLockTimer();
      }
    }
  }

  private async doRecover(): Promise<void> {
    if (this.busy) {
      return;
    }
    const np: string = this.newPin.trim();
    if (np.length < 6 || np.length > 32) {
      this.err = '新访问密码需为 6~32 位字符';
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
      this.adminKey = '';
      this.newPin = '';
      this.confirmPin = '';
      this.recoverMode = false;
      this.success = true;
    } else {
      this.err = msg;
    }
  }

  // ---------- 通用片段 ----------

  @Builder Sky(compact: boolean) {
    Stack() {
      Stack() {
        KpSunGlow({ glowSize: 560 })
      }
      .width(560).height(560)
      .position({ x: (compact ? this.winWidth : 1536) - 460, y: -190 })

      Stack() {
        KpCloud({ alpha: 0.72, cloudScale: 0.9 })
      }
      .position({ x: 120, y: 86 })

      if (!compact) {
        Stack() {
          KpCloud({ alpha: 0.6, cloudScale: 0.7 })
        }
        .position({ x: 1240, y: 120 })
      }

      Stack() {
        KpCloud({ alpha: 0.5, cloudScale: 0.8 })
      }
      .position({ x: 200, y: 760 })
    }
    .width('100%').height('100%')
    .hitTestBehavior(HitTestMode.None)
  }

  @Builder BackBtn(compact: boolean) {
    Row() {
      KpRoundButton({
        compact: compact,
        kind: 'back',
        onTap: () => {
          this.onBack();
        }
      })
    }
    .position({ x: compact ? 16 : 40, y: compact ? 14 : 32 })
  }

  @Builder CheckBadge(compact: boolean) {
    Stack({ alignContent: Alignment.Center }) {
      // 白色外环 rgba(255,255,255,.55) 10px / 7px
      Stack()
        .width(compact ? 112 : 152)
        .height(compact ? 112 : 152)
        .borderRadius(999)
        .backgroundColor('#8CFFFFFF')
      // 底部硬边 0 10px 0 / 0 8px 0 #6FBF76
      Stack()
        .width(compact ? 98 : 132)
        .height(compact ? 98 : 132)
        .borderRadius(999)
        .backgroundColor('#6FBF76')
        .offset({ x: 0, y: compact ? 8 : 10 })
      // 勾
      Stack({ alignContent: Alignment.Center }) {
        KpIcon({ kind: 'check', iconColor: '#234E2B', iconSize: compact ? 46 : 64 })
      }
      .width(compact ? 98 : 132)
      .height(compact ? 98 : 132)
      .borderRadius(999)
      .linearGradient({ angle: 180, colors: [['#BFE9AF', 0.0], ['#8FD58A', 1.0]] })
      .shadow({
        radius: compact ? 26 : 36,
        color: '#478C5A47',
        offsetX: 0,
        offsetY: compact ? 16 : 22
      })
    }
    .width(compact ? 98 : 132)
    .height(compact ? 98 : 132)
  }

  @Builder SuccessBody(compact: boolean) {
    Column() {
      this.CheckBadge(compact)
      Text('家长验证通过')
        .fontSize(compact ? 27 : 42)
        .fontWeight(900)
        .fontColor(KP_INK_STRONG)
        .letterSpacing(-0.4)
        .textAlign(TextAlign.Center)
        .margin({ top: compact ? 20 : 28 })
      Text('输入正确啦，可以进入家长中心查看与修改设置。')
        .fontSize(compact ? 14 : 20)
        .fontWeight(700)
        .fontColor(KP_INK_SOFT)
        .lineHeight(compact ? 23.1 : 33)
        .textAlign(TextAlign.Center)
        .constraintSize({ maxWidth: compact ? 300 : 480 })
        .margin({ top: compact ? 8 : 12 })
      Row() {
        KpCta({
          text: '进入家长中心',
          compact: compact,
          showPlay: false,
          minWidth: compact ? 230 : 320,
          onTap: () => {
            this.onEnterSettings();
          }
        })
      }
      .margin({ top: compact ? 22 : 28 })
      Row() {
        PinLinkText({
          linkText: '返回宝宝首页',
          compact: compact,
          soft: true,
          onTap: () => {
            this.onBack();
          }
        })
      }
      .margin({ top: 8 })
    }
    .width('100%')
    .alignItems(HorizontalAlign.Center)
    .padding({ top: compact ? 4 : 6, bottom: compact ? 4 : 6 })
  }

  @Builder RecoverBody(compact: boolean) {
    Column() {
      PinLockBadge({ compact: compact })
      Text('用后台授权密钥重设')
        .fontSize(compact ? 27 : 40)
        .fontWeight(900)
        .fontColor(KP_INK_STRONG)
        .letterSpacing(-0.4)
        .textAlign(TextAlign.Center)
        .margin({ top: compact ? 16 : 20 })
      Text('粘贴 data/admin-key.txt 中的后台授权密钥，设置新的访问密码')
        .fontSize(compact ? 14 : 19)
        .fontWeight(700)
        .fontColor(KP_INK_SOFT)
        .lineHeight(compact ? 21.7 : 29.45)
        .textAlign(TextAlign.Center)
        .constraintSize({ maxWidth: compact ? this.cardW() : 520 })
        .margin({ top: compact ? 8 : 10 })

      Column({ space: compact ? 8 : 10 }) {
        KpPinField({
          compact: compact,
          fieldValue: this.adminKey,
          placeholder: '后台授权密钥',
          isPwd: false,
          fieldW: this.fieldW(),
          onFieldChange: (v: string) => {
            this.adminKey = v.slice(0, 200);
          }
        })
        KpPinField({
          compact: compact,
          fieldValue: this.newPin,
          placeholder: '新访问密码（6~32 位）',
          isPwd: true,
          fieldW: this.fieldW(),
          onFieldChange: (v: string) => {
            this.newPin = v.slice(0, 32);
          }
        })
        KpPinField({
          compact: compact,
          fieldValue: this.confirmPin,
          placeholder: '确认新访问密码',
          isPwd: true,
          fieldW: this.fieldW(),
          onFieldChange: (v: string) => {
            this.confirmPin = v.slice(0, 32);
          }
        })
      }
      .margin({ top: compact ? 10 : 14 })
      .alignItems(HorizontalAlign.Start)

      if (this.err.length > 0) {
        Row() {
          PinHintPill({ compact: compact, hintText: '⚠️ ' + this.err, isError: true })
        }
        .margin({ top: compact ? 12 : 16 })
      }

      Row() {
        KpCta({
          text: this.busy ? '正在重设…' : '重设访问密码',
          compact: compact,
          showPlay: false,
          ctaEnabled: !this.busy,
          fillWidth: true,
          onTap: () => {
            this.doRecover();
          }
        })
      }
      .width('100%')
      .margin({ top: compact ? 10 : 14 })

      Row() {
        PinLinkText({
          linkText: '返回输入访问密码',
          compact: compact,
          soft: false,
          onTap: () => {
            this.recoverMode = false;
            this.err = '';
          }
        })
      }
      .margin({ top: compact ? 12 : 14 })
    }
    .width('100%')
    .alignItems(HorizontalAlign.Center)
  }

  @Builder PinDot(i: number, compact: boolean) {
    Stack({ alignContent: Alignment.Center }) {
      Stack()
        .width(compact ? 20 : 26)
        .height(compact ? 20 : 26)
        .borderRadius(999)
        .backgroundColor('#8CFFFFFF')
      if (i < this.pin.length) {
        Stack()
          .width(compact ? 14 : 20)
          .height(compact ? 14 : 20)
          .borderRadius(999)
          .linearGradient({ angle: 180, colors: [['#FFB184', 0.0], ['#FF8C60', 1.0]] })
          .scale({ x: 1.12, y: 1.12 })
          .shadow({ radius: 8, color: '#40DC6E46', offsetX: 0, offsetY: 4 })
      } else {
        Stack()
          .width(compact ? 14 : 20)
          .height(compact ? 14 : 20)
          .borderRadius(999)
          .backgroundColor('#EFE1CD')
      }
    }
    .width(compact ? 14 : 20)
    .height(compact ? 18 : 24)
  }

  @Builder PadRow(keys: string[], compact: boolean) {
    Row({ space: compact ? 11 : 16 }) {
      ForEach(keys, (k: string) => {
        if (k === 'blank') {
          Stack()
            .width(this.keyW())
            .height(compact ? 56 : 76)
        } else {
          PinKeyBtn({
            compact: compact,
            label: k === 'del' ? '' : k,
            isSoft: k === 'del',
            keyW: this.keyW(),
            ctaEnabled: this.lockedLeft <= 0,
            onTap: () => {
              this.press(k);
            }
          })
        }
      }, (k: string) => k)
    }
    .width(this.fieldW())
    .alignItems(VerticalAlign.Center)
  }

  @Builder PadBody(compact: boolean) {
    Column() {
      PinLockBadge({ compact: compact })
      Text('请输入访问密码')
        .fontSize(compact ? 27 : 40)
        .fontWeight(900)
        .fontColor(KP_INK_STRONG)
        .letterSpacing(-0.4)
        .textAlign(TextAlign.Center)
        .margin({ top: compact ? 16 : 20 })
      Text('家长设置仅限大人进入，输入访问密码后才能查看与操作')
        .fontSize(compact ? 14 : 19)
        .fontWeight(700)
        .fontColor(KP_INK_SOFT)
        .lineHeight(compact ? 21.7 : 29.45)
        .textAlign(TextAlign.Center)
        .constraintSize({ maxWidth: compact ? this.cardW() : 520 })
        .margin({ top: compact ? 8 : 10 })

      Row() {
        PinHintPill({
          compact: compact,
          hintText: this.hintText(),
          isError: this.err.length > 0 || this.lockedLeft > 0
        })
      }
      .margin({ top: compact ? 12 : 16 })

      Row({ space: compact ? 13 : 18 }) {
        ForEach([0, 1, 2, 3, 4, 5], (i: number) => {
          this.PinDot(i, compact)
        }, (i: number) => i.toString())
      }
      .height(compact ? 18 : 24)
      .alignItems(VerticalAlign.Center)
      .margin({ top: compact ? 14 : 18, bottom: compact ? 14 : 16 })

      if (this.kbMode) {
        Column({ space: compact ? 8 : 10 }) {
          KpPinField({
            compact: compact,
            fieldValue: this.pin,
            placeholder: '请输入访问密码',
            isPwd: true,
            fieldW: this.fieldW(),
            onFieldChange: (v: string) => {
              this.pin = v.slice(0, 32);
            }
          })
          KpCta({
            text: this.busy ? '正在验证…' : '解锁',
            compact: compact,
            showPlay: false,
            ctaEnabled: !this.busy && this.lockedLeft <= 0 && this.pin.length > 0,
            fillWidth: true,
            onTap: () => {
              this.verify(this.pin);
            }
          })
        }
        .width(this.fieldW())
        .alignItems(HorizontalAlign.Start)
        .margin({ top: 4 })
      } else {
        Column({ space: compact ? 10 : 14 }) {
          this.PadRow(['1', '2', '3'], compact)
          this.PadRow(['4', '5', '6'], compact)
          this.PadRow(['7', '8', '9'], compact)
          this.PadRow(['blank', '0', 'del'], compact)
        }
        .width(this.fieldW())
        .alignItems(HorizontalAlign.Center)
      }

      Row() {
        PinLinkText({
          linkText: this.kbMode ? '用数字键盘输入' : '用键盘输入密码',
          compact: compact,
          soft: false,
          onTap: () => {
            this.kbMode = !this.kbMode;
            this.err = '';
            this.pin = '';
          }
        })
      }
      .margin({ top: compact ? 12 : 14 })

      Row() {
        PinLinkText({
          linkText: '忘记密码？用后台授权密钥重设',
          compact: compact,
          soft: false,
          onTap: () => {
            this.recoverMode = true;
            this.err = '';
            this.pin = '';
          }
        })
      }
      .margin({ top: compact ? 12 : 14 })

      Row() {
        PinLinkText({
          linkText: '返回儿童端',
          compact: compact,
          soft: true,
          onTap: () => {
            this.onBack();
          }
        })
      }
      .margin({ top: 8 })
    }
    .width('100%')
    .alignItems(HorizontalAlign.Center)
  }

  @Builder CardBody(compact: boolean) {
    Column() {
      if (!this.checked) {
        Text('正在确认家长验证…')
          .fontSize(compact ? 13 : 19)
          .fontWeight(700)
          .fontColor(KP_INK_SOFT)
      } else if (this.success) {
        this.SuccessBody(compact)
      } else if (this.recoverMode) {
        this.RecoverBody(compact)
      } else {
        this.PadBody(compact)
      }
    }
    .width('100%')
    .alignItems(HorizontalAlign.Center)
  }

  @Builder CompactBody() {
    Stack({ alignContent: Alignment.TopStart }) {
      this.Sky(true)
      Scroll() {
        Column() {
          Column() {
            this.CardBody(true)
          }
          .width('100%')
          .constraintSize({ maxWidth: 440 })
        }
        .width('100%')
        .padding({ left: 19, right: 19, top: 76, bottom: 32 })
        .alignItems(HorizontalAlign.Center)
      }
      .width('100%')
      .height('100%')
      .align(Alignment.Top)
      .scrollBar(BarState.Off)
      .edgeEffect(EdgeEffect.None)

      this.BackBtn(true)
    }
    .width('100%')
    .height('100%')
    .clip(true)
    .linearGradient({
      angle: 180,
      colors: [['#B7E6FC', 0.0], ['#DFF4FF', 0.42], ['#FFF3DE', 1.0]]
    })
  }

  @Builder WideBody() {
    Stack({ alignContent: Alignment.TopStart }) {
      this.Sky(false)
      Column() {
        Column() {
          this.CardBody(false)
        }
        .width('100%')
        .constraintSize({ maxWidth: 560 })
      }
      .width('100%')
      .height('100%')
      .padding({ left: 28, right: 28, top: 84, bottom: 44 })
      .justifyContent(FlexAlign.Center)
      .alignItems(HorizontalAlign.Center)

      this.BackBtn(false)
    }
    .width(1536)
    .height(1024)
    .clip(true)
    .linearGradient({
      angle: 180,
      colors: [['#B7E6FC', 0.0], ['#DFF4FF', 0.42], ['#FFF3DE', 1.0]]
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
