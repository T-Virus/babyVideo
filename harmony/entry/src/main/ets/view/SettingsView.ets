import { SettingsPatch, SettingsProfile, emptySettings } from '../common/Models';
import { ruleOf } from '../common/Core';
import {
  COLOR_BG,
  COLOR_CARD,
  COLOR_ERROR,
  COLOR_ERROR_SOFT,
  COLOR_FIELD,
  COLOR_INK,
  COLOR_LINE,
  COLOR_MUTED,
  COLOR_PRIMARY,
  COLOR_PRIMARY_DEEP,
  COLOR_PRIMARY_SOFT,
  COLOR_SUB,
  COLOR_SUCCESS,
  COLOR_SUCCESS_SOFT
} from '../common/Theme';

// ============================================================
// 家长中心：后台授权 / 生日 / 每日时长 / 单次时长 / 只看慢节奏 / 服务端
// 按《3～5 岁儿童视频 APP 统一设计规范》重构，与 Web、Android 端保持一致
// ============================================================

const DAILY_OPTIONS: number[] = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60];
const ONCE_OPTIONS: number[] = [1, 2, 3, 5, 10, 15, 20, 25, 30];

function chunk(list: number[], size: number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < list.length; i += size) {
    const row: number[] = [];
    for (let j = i; j < i + size && j < list.length; j++) {
      row.push(list[j]);
    }
    out.push(row);
  }
  return out;
}

@Component
export struct SettingsView {
  @StorageProp('winWidth') winWidth: number = 360;
  @Prop settings: SettingsProfile = emptySettings();
  @Prop serverBase: string = '';
  @Prop dailyUsedSec: number = 0;
  @Prop hasAdminToken: boolean = false;
  @Prop hasParentToken: boolean = false;
  @Prop parentPinConfigured: boolean = true;
  @Prop versionName: string = '';
  @Prop updateTip: string = '';
  onRefreshGate: () => Promise<void> = (): Promise<void> => Promise.resolve();
  onUnlock: (key: string) => Promise<string> = (): Promise<string> => Promise.resolve('');
  onSetupPin: (pin: string) => Promise<string> = (): Promise<string> => Promise.resolve('');
  onUnlockPin: (pin: string) => Promise<string> = (): Promise<string> => Promise.resolve('');
  onChangePin: (pin: string, newPin: string) => Promise<string> = (): Promise<string> => Promise.resolve('');
  onRecoverPin: (adminKey: string, newPin: string) => Promise<string> = (): Promise<string> => Promise.resolve('');
  onLock: () => void = () => {};
  onPatch: (patch: SettingsPatch) => Promise<string> = () => Promise.resolve('');
  onChangeBase: (base: string) => Promise<string> = () => Promise.resolve('');
  onCheckUpdate: () => void = () => {};
  onBack: () => void = () => {};

  @State busy: boolean = false;
  @State errMsg: string = '';
  @State okMsg: string = '';
  @State editingBirthday: boolean = false;
  @State birthdayInput: string = '';
  @State editingBase: boolean = false;
  @State baseInput: string = '';
  @State keyInput: string = '';
  @State pinInput: string = '';
  @State newPinInput: string = '';
  @State confirmPinInput: string = '';
  @State editingPin: boolean = false;
  @State showRecover: boolean = false;
  @State showAdminEntry: boolean = false;

  aboutToAppear(): void {
    this.onRefreshGate();
  }

  private perRow(): number {
    return this.winWidth >= 600 ? 6 : 4;
  }

  private onceOptions(): number[] {
    const limit: number = Math.floor(ruleOf(this.settings.zone).onceSec / 60);
    const out: number[] = [];
    for (let i = 0; i < ONCE_OPTIONS.length; i++) {
      if (ONCE_OPTIONS[i] <= limit) {
        out.push(ONCE_OPTIONS[i]);
      }
    }
    return out;
  }

  private async patch(p: SettingsPatch, okText: string): Promise<void> {
    if (this.busy) {
      return;
    }
    this.busy = true;
    this.errMsg = '';
    this.okMsg = '';
    const msg: string = await this.onPatch(p);
    this.busy = false;
    if (msg.length > 0) {
      this.errMsg = msg;
    } else {
      this.okMsg = okText;
    }
  }

  private async saveBirthday(): Promise<void> {
    if (this.busy) {
      return;
    }
    this.busy = true;
    this.errMsg = '';
    this.okMsg = '';
    const p: SettingsPatch = { birthday: this.birthdayInput.trim() };
    const msg: string = await this.onPatch(p);
    this.busy = false;
    if (msg.length > 0) {
      this.errMsg = msg;
    } else {
      this.okMsg = '生日已更新';
      this.editingBirthday = false;
    }
  }

  private async unlock(): Promise<void> {
    if (this.busy || this.keyInput.trim().length === 0) {
      return;
    }
    this.busy = true;
    this.errMsg = '';
    this.okMsg = '';
    const msg: string = await this.onUnlock(this.keyInput);
    this.busy = false;
    if (msg.length > 0) {
      this.errMsg = msg;
    } else {
      this.okMsg = '后台授权成功';
      this.keyInput = '';
    }
  }

  private async setupPin(): Promise<void> {
    if (this.busy || this.newPinInput.trim().length < 6 || this.newPinInput !== this.confirmPinInput) {
      return;
    }
    this.busy = true;
    this.errMsg = '';
    this.okMsg = '';
    const msg: string = await this.onSetupPin(this.newPinInput);
    this.busy = false;
    if (msg.length > 0) {
      this.errMsg = msg;
    } else {
      this.okMsg = '访问密码已设置';
      this.newPinInput = '';
      this.confirmPinInput = '';
    }
  }

  private async unlockPin(): Promise<void> {
    if (this.busy || this.pinInput.trim().length < 6) {
      return;
    }
    this.busy = true;
    this.errMsg = '';
    this.okMsg = '';
    const msg: string = await this.onUnlockPin(this.pinInput);
    this.busy = false;
    if (msg.length > 0) {
      this.errMsg = msg;
    } else {
      this.okMsg = '家长中心已解锁';
      this.pinInput = '';
    }
  }

  private async changePin(): Promise<void> {
    if (this.busy || this.pinInput.trim().length === 0 ||
      this.newPinInput.trim().length < 6 || this.newPinInput !== this.confirmPinInput) {
      return;
    }
    this.busy = true;
    this.errMsg = '';
    this.okMsg = '';
    const msg: string = await this.onChangePin(this.pinInput, this.newPinInput);
    this.busy = false;
    if (msg.length > 0) {
      this.errMsg = msg;
    } else {
      this.okMsg = '访问密码已修改';
      this.editingPin = false;
      this.pinInput = '';
      this.newPinInput = '';
      this.confirmPinInput = '';
    }
  }

  private async recoverPin(): Promise<void> {
    if (this.busy || this.keyInput.trim().length === 0 ||
      this.newPinInput.trim().length < 6 || this.newPinInput !== this.confirmPinInput) {
      return;
    }
    this.busy = true;
    this.errMsg = '';
    this.okMsg = '';
    const msg: string = await this.onRecoverPin(this.keyInput, this.newPinInput);
    this.busy = false;
    if (msg.length > 0) {
      this.errMsg = msg;
    } else {
      this.okMsg = '访问密码已重设';
      this.showRecover = false;
      this.keyInput = '';
      this.newPinInput = '';
      this.confirmPinInput = '';
    }
  }

  private async saveBase(): Promise<void> {
    if (this.busy) {
      return;
    }
    this.busy = true;
    this.errMsg = '';
    this.okMsg = '';
    const msg: string = await this.onChangeBase(this.baseInput.trim());
    this.busy = false;
    if (msg.length > 0) {
      this.errMsg = msg;
    } else {
      this.okMsg = '服务端已更新';
      this.editingBase = false;
    }
  }

  @Builder
  Banner(text: string, bg: string, fg: string) {
    Text(text)
      .fontSize(15).fontWeight(600).fontColor(fg).lineHeight(22)
      .width('100%').padding(14).backgroundColor(bg).borderRadius(18)
  }

  @Builder
  SectionTitle(emoji: string, title: string, trailing: string) {
    Row() {
      Row() {
        Text(emoji).fontSize(20)
      }
      .width(48).height(48).justifyContent(FlexAlign.Center)
      .backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(24)

      Text(title)
        .fontSize(18).fontWeight(600).fontColor(COLOR_INK)
        .layoutWeight(1).margin({ left: 10 })

      if (trailing.length > 0) {
        Text(trailing)
          .fontSize(14).fontWeight(600).fontColor(COLOR_PRIMARY_DEEP)
          .backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(12)
          .padding({ left: 10, right: 10, top: 5, bottom: 5 })
      }
    }
    .width('100%').alignItems(VerticalAlign.Center)
  }

  @Builder
  IconRow(emoji: string, bg: string, title: string, sub: string) {
    Row() {
      Row() {
        Text(emoji).fontSize(20)
      }
      .width(48).height(48).justifyContent(FlexAlign.Center)
      .backgroundColor(bg).borderRadius(24)

      Column() {
        Text(title).fontSize(18).fontWeight(600).fontColor(COLOR_INK)
        Text(sub).fontSize(14).fontColor(COLOR_SUB).maxLines(1)
          .textOverflow({ overflow: TextOverflow.Ellipsis }).margin({ top: 3 })
      }
      .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 10 })
    }
    .layoutWeight(1).alignItems(VerticalAlign.Center)
  }

  /** 三端统一输入框：高 56、圆角 20、字号 16 / 600、占位 500 */
  @Builder
  Field(placeholder: string, text: string, isPassword: boolean, onInput: (v: string) => void) {
    TextInput({ placeholder: placeholder, text: text })
      .type(isPassword ? InputType.Password : InputType.Normal)
      .height(56).fontSize(16).fontWeight(600).fontColor(COLOR_INK)
      .placeholderColor(COLOR_MUTED).placeholderFont({ size: 16, weight: 500 })
      .padding({ left: 18, right: 18 })
      .backgroundColor(COLOR_FIELD).borderRadius(20).caretColor(COLOR_PRIMARY)
      .width('100%').margin({ top: 12 })
      .onChange((v: string) => {
        onInput(v);
      })
  }

  @Builder
  PrimaryButton(text: string, enabled: boolean, onTap: () => void) {
    Button(text)
      .width('100%').height(56).borderRadius(20).margin({ top: 10 })
      .backgroundColor(COLOR_PRIMARY).fontColor(Color.White)
      .fontSize(18).fontWeight(600)
      .enabled(enabled).opacity(enabled ? 1 : 0.5)
      .onClick(() => {
        onTap();
      })
  }

  @Builder
  SmallButton(text: string, onTap: () => void) {
    Row() {
      Text(text).fontSize(15).fontWeight(600).fontColor(COLOR_PRIMARY_DEEP)
    }
    .height(48).padding({ left: 16, right: 16 }).justifyContent(FlexAlign.Center)
    .backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(16).margin({ left: 8 })
    .onClick(() => {
      onTap();
    })
  }

  @Builder
  OptionChip(text: string, selected: boolean, onTap: () => void) {
    Row() {
      Text(text)
        .fontSize(16).fontWeight(600).fontColor(selected ? Color.White : COLOR_SUB)
    }
    .layoutWeight(1).height(52).justifyContent(FlexAlign.Center)
    .backgroundColor(selected ? COLOR_PRIMARY : COLOR_FIELD)
    .border({ width: 1, color: selected ? COLOR_PRIMARY : COLOR_LINE })
    .borderRadius(16)
    .shadow({
      radius: selected ? 10 : 0,
      color: selected ? '#474DA8FF' : '#00000000',
      offsetX: 0,
      offsetY: selected ? 4 : 0
    })
    .onClick(() => {
      if (!selected) {
        onTap();
      }
    })
  }

  @Builder
  SettingSwitch(checked: boolean, enabled: boolean, onToggle: () => void) {
    Row() {
      Row() {
        Row() {
        }
        .width(28).height(28).borderRadius(14).backgroundColor(Color.White)
      }
      .width(58).height(34).borderRadius(17).padding(3)
      .backgroundColor(checked ? COLOR_PRIMARY : '#E8E4DC')
      .justifyContent(checked ? FlexAlign.End : FlexAlign.Start)
      .alignItems(VerticalAlign.Center)
    }
    .width(64).height(48).justifyContent(FlexAlign.End).alignItems(VerticalAlign.Center)
    .onClick(() => {
      if (enabled) {
        onToggle();
      }
    })
  }

  @Builder
  Header() {
    Row() {
      Row() {
        Text('←').fontSize(20).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
      }
      .width(48).height(48).justifyContent(FlexAlign.Center)
      .backgroundColor(COLOR_CARD).borderRadius(16)
      .border({ width: 1, color: COLOR_LINE })
      .onClick(() => {
        this.onBack();
      })

      Column() {
        Text('家长中心').fontSize(26).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
        Text('家长设置 · 请勿让孩子单独操作')
          .fontSize(13).fontWeight(600).fontColor(COLOR_MUTED).margin({ top: 2 })
      }
      .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 12 })
    }
    .width('100%').padding({ left: 16, right: 16, top: 12, bottom: 12 })
    .alignItems(VerticalAlign.Center)
  }

  build() {
    Row() {
      Column() {
        this.Header()

        Scroll() {
          if (!this.hasParentToken) {
            Column({ space: 12 }) {
              if (this.errMsg.length > 0) {
                this.Banner('⚠️ ' + this.errMsg, COLOR_ERROR_SOFT, COLOR_ERROR)
              }
              if (this.okMsg.length > 0) {
                this.Banner('✓ ' + this.okMsg, COLOR_SUCCESS_SOFT, COLOR_SUCCESS)
              }
              Column() {
                if (this.parentPinConfigured) {
                  this.SectionTitle('🔒', '请输入访问密码', '')
                  Text('家长设置仅限大人进入，输入访问密码后才能查看与操作')
                    .fontSize(14).fontColor(COLOR_SUB).lineHeight(20).margin({ top: 10 })
                  this.Field('请输入访问密码', this.pinInput, true, (v: string) => {
                    this.pinInput = v;
                  })
                  this.PrimaryButton('解锁', !this.busy && this.pinInput.trim().length >= 6, () => {
                    this.unlockPin();
                  })
                  Text(this.showRecover ? '取消重设' : '忘记密码？用后台授权密钥重设')
                    .fontSize(14).fontWeight(600)
                    .fontColor(this.showRecover ? COLOR_MUTED : COLOR_PRIMARY_DEEP)
                    .width('100%').textAlign(TextAlign.Center).margin({ top: 12 })
                    .onClick(() => {
                      this.showRecover = !this.showRecover;
                    })
                  if (this.showRecover) {
                    Row() {}.width('100%').height(1).backgroundColor(COLOR_LINE).margin({ top: 12 })
                    Text('后台授权密钥')
                      .fontSize(14).fontWeight(600).fontColor(COLOR_SUB)
                      .width('100%').margin({ top: 12 })
                    this.Field('粘贴 data/admin-key.txt 中的密钥', this.keyInput, false, (v: string) => {
                      this.keyInput = v;
                    })
                    this.Field('新访问密码（6~32 位）', this.newPinInput, true, (v: string) => {
                      this.newPinInput = v;
                    })
                    this.Field('确认新访问密码', this.confirmPinInput, true, (v: string) => {
                      this.confirmPinInput = v;
                    })
                    this.PrimaryButton('重设访问密码并进入',
                      !this.busy && this.keyInput.trim().length > 0 &&
                      this.newPinInput.trim().length >= 6 && this.newPinInput === this.confirmPinInput,
                      () => {
                        this.recoverPin();
                      })
                  }
                } else {
                  this.SectionTitle('🔑', '设置家长中心访问密码', '')
                  Text('设置 6~32 位访问密码，之后进入家长中心都需要输入；可随时在家长中心内修改')
                    .fontSize(14).fontColor(COLOR_SUB).lineHeight(20).margin({ top: 10 })
                  this.Field('访问密码（6~32 位）', this.newPinInput, true, (v: string) => {
                    this.newPinInput = v;
                  })
                  this.Field('确认访问密码', this.confirmPinInput, true, (v: string) => {
                    this.confirmPinInput = v;
                  })
                  this.PrimaryButton('设置密码并进入',
                    !this.busy && this.newPinInput.trim().length >= 6 && this.newPinInput === this.confirmPinInput,
                    () => {
                      this.setupPin();
                    })
                }
                Text('返回儿童端')
                  .fontSize(14).fontWeight(600).fontColor(COLOR_MUTED)
                  .width('100%').textAlign(TextAlign.Center).margin({ top: 12 })
                  .onClick(() => {
                    this.onBack();
                  })
              }
              .width('100%').padding(16).backgroundColor(COLOR_CARD).borderRadius(24)
              .shadow({ radius: 16, color: '#14263238', offsetX: 0, offsetY: 6 })
              .alignItems(HorizontalAlign.Start)
            }
            .width('100%').padding({ left: 16, right: 16, bottom: 28 })
          } else {
          Column({ space: 12 }) {
            if (this.errMsg.length > 0) {
              this.Banner('⚠️ ' + this.errMsg, COLOR_ERROR_SOFT, COLOR_ERROR)
            }
            if (this.okMsg.length > 0) {
              this.Banner('✓ ' + this.okMsg, COLOR_SUCCESS_SOFT, COLOR_SUCCESS)
            }

            // 后台管理：与 Web 端一致，只显示「需后台授权密钥」；原生端按需展开授权与服务端地址
            Column() {
              Row() {
                Row() {
                  Text('🔒').fontSize(20)
                }
                .width(48).height(48).justifyContent(FlexAlign.Center)
                .backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(24)

                Column() {
                  Text('后台管理').fontSize(18).fontWeight(600).fontColor(COLOR_INK)
                  Text(this.hasAdminToken ? '已授权，可修改生日与观看时长' : '需后台授权密钥')
                    .fontSize(14).fontColor(COLOR_SUB).maxLines(1)
                    .textOverflow({ overflow: TextOverflow.Ellipsis }).margin({ top: 3 })
                }
                .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 10 })

                this.SmallButton(this.showAdminEntry ? '收起' : '进入后台', () => {
                  this.showAdminEntry = !this.showAdminEntry;
                })
              }
              .width('100%').alignItems(VerticalAlign.Center)

              if (this.showAdminEntry) {
                Row() {}.width('100%').height(1).backgroundColor(COLOR_LINE).margin({ top: 10 })
                if (this.hasAdminToken) {
                  Text('已授权，可修改生日与观看时长')
                    .fontSize(14).fontWeight(600).fontColor(COLOR_SUCCESS).margin({ top: 10 })
                } else {
                  this.Field('粘贴 data/admin-key.txt 中的密钥', this.keyInput, true, (v: string) => {
                    this.keyInput = v;
                  })
                  this.PrimaryButton('验证授权密钥', !this.busy && this.keyInput.trim().length > 0, () => {
                    this.unlock();
                  })
                }
                Row() {
                  Text('🌐').fontSize(16)
                  Text('服务端 ' + this.serverBase)
                    .fontSize(13).fontColor(COLOR_SUB).maxLines(1)
                    .textOverflow({ overflow: TextOverflow.Ellipsis })
                    .layoutWeight(1).margin({ left: 8 })
                  this.SmallButton(this.editingBase ? '取消' : '更改', () => {
                    this.editingBase = !this.editingBase;
                    this.baseInput = this.serverBase;
                  })
                }
                .width('100%').alignItems(VerticalAlign.Center).margin({ top: 10 })

                if (this.editingBase) {
                  this.Field('http://47.96.161.5', this.baseInput, false, (v: string) => {
                    this.baseInput = v;
                  })
                  this.PrimaryButton('保存并重新连接', !this.busy, () => {
                    this.saveBase();
                  })
                }
              }
            }
            .width('100%').padding(16).backgroundColor(COLOR_CARD).borderRadius(24)
            .shadow({ radius: 16, color: '#14263238', offsetX: 0, offsetY: 6 })
            .alignItems(HorizontalAlign.Start)

            // 宝宝生日
            Column() {
              Row() {
                this.IconRow('🎂', '#FFF4D6', '宝宝生日',
                  this.settings.birthday + ' · ' + this.settings.age.years.toString() + '岁' +
                    this.settings.age.months.toString() + '个月 · ' + this.settings.zone + '档')
                this.SmallButton(this.editingBirthday ? '取消' : '修改', () => {
                  this.editingBirthday = !this.editingBirthday;
                  this.birthdayInput = this.settings.birthday;
                })
              }
              .width('100%').alignItems(VerticalAlign.Center)

              if (this.editingBirthday) {
                this.Field('YYYY-MM-DD', this.birthdayInput, false, (v: string) => {
                  this.birthdayInput = v;
                })
                this.PrimaryButton('保存生日', !this.busy, () => {
                  this.saveBirthday();
                })
              }
            }
            .width('100%').padding(16).backgroundColor(COLOR_CARD).borderRadius(24)
            .shadow({ radius: 16, color: '#14263238', offsetX: 0, offsetY: 6 })
            .alignItems(HorizontalAlign.Start)

            // 每日观看时长
            Column() {
              this.SectionTitle('📅', '每日观看时长',
                Math.floor(this.settings.dailyLimitSec / 60).toString() + ' 分钟')
              Text('今天已看 ' + Math.floor(this.dailyUsedSec / 60).toString() + ' 分钟')
                .fontSize(14).fontColor(COLOR_SUB).width('100%').margin({ top: 8 })

              Column({ space: 8 }) {
                ForEach(chunk(DAILY_OPTIONS, this.perRow()), (row: number[], idx: number) => {
                  Row({ space: 8 }) {
                    ForEach(row, (m: number) => {
                      this.OptionChip(m.toString() + '分', Math.floor(this.settings.dailyLimitSec / 60) === m, () => {
                        const p: SettingsPatch = { dailyLimitMin: m };
                        this.patch(p, '每日时长已设为 ' + m.toString() + ' 分钟');
                      })
                    }, (m: number) => m.toString())
                  }
                  .width('100%')
                }, (row: number[], idx: number) => idx.toString())
              }
              .width('100%').margin({ top: 14 }).alignItems(HorizontalAlign.Start)
            }
            .width('100%').padding(16).backgroundColor(COLOR_CARD).borderRadius(24)
            .shadow({ radius: 16, color: '#14263238', offsetX: 0, offsetY: 6 })
            .alignItems(HorizontalAlign.Start)

            // 单次观看时长
            Column() {
              this.SectionTitle('⏱', '单次观看时长',
                Math.floor(this.settings.onceLimitSec / 60).toString() + ' 分钟')
              Text(this.settings.zone + '档默认 ' +
                Math.floor(ruleOf(this.settings.zone).onceSec / 60).toString() +
                ' 分钟')
                .fontSize(14).fontColor(COLOR_SUB).width('100%').margin({ top: 8 })

              Column({ space: 8 }) {
                ForEach(chunk(this.onceOptions(), this.perRow()), (row: number[], idx: number) => {
                  Row({ space: 8 }) {
                    ForEach(row, (m: number) => {
                      this.OptionChip(m.toString() + '分', Math.floor(this.settings.onceLimitSec / 60) === m, () => {
                        const p: SettingsPatch = { onceLimitMin: m };
                        this.patch(p, '单次时长已设为 ' + m.toString() + ' 分钟');
                      })
                    }, (m: number) => m.toString())
                  }
                  .width('100%')
                }, (row: number[], idx: number) => idx.toString())
              }
              .width('100%').margin({ top: 14 }).alignItems(HorizontalAlign.Start)
            }
            .width('100%').padding(16).backgroundColor(COLOR_CARD).borderRadius(24)
            .shadow({ radius: 16, color: '#14263238', offsetX: 0, offsetY: 6 })
            .alignItems(HorizontalAlign.Start)

            // 只看慢节奏
            Row() {
              this.IconRow('🐢', '#E8F7EE', '只看慢节奏', this.settings.paceOnly ? '已开启' : '已关闭')
              this.SettingSwitch(this.settings.paceOnly, !this.busy, () => {
                const p: SettingsPatch = { paceOnly: !this.settings.paceOnly };
                this.patch(p, !this.settings.paceOnly ? '已开启只看慢节奏' : '已关闭只看慢节奏');
              })
            }
            .width('100%').padding(16).backgroundColor(COLOR_CARD).borderRadius(24)
            .shadow({ radius: 16, color: '#14263238', offsetX: 0, offsetY: 6 })
            .alignItems(VerticalAlign.Center)

            // 限制外部链接：禁止打开第三方平台内嵌页面
            Row() {
              this.IconRow('🔗', '#FFF4E5', '限制外部链接',
                this.settings.blockExternalLinks === true ? '已开启：仅播放已解析的原生视频' : '已关闭')
              this.SettingSwitch(this.settings.blockExternalLinks === true, !this.busy, () => {
                const next: boolean = this.settings.blockExternalLinks !== true;
                const p: SettingsPatch = { blockExternalLinks: next };
                this.patch(p, next ? '已开启限制外部链接' : '已关闭限制外部链接');
              })
            }
            .width('100%').padding(16).backgroundColor(COLOR_CARD).borderRadius(24)
            .shadow({ radius: 16, color: '#14263238', offsetX: 0, offsetY: 6 })
            .alignItems(VerticalAlign.Center)
            .margin({ top: 12 })

            Text('时长调小后不会补回，也不会退回已看时长；每天 0 点自动重新开始。')
              .fontSize(14).fontColor(COLOR_MUTED).width('100%').textAlign(TextAlign.Center)
              .lineHeight(20).padding({ left: 16, right: 16 }).margin({ top: 14 })

            // 访问密码：与 Web ParentPinGate 底部卡片一致，置于末尾
            Column() {
              Row() {
                Row() {
                  Text('🔑').fontSize(20)
                }
                .width(48).height(48).justifyContent(FlexAlign.Center)
                .backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(24)

                Text('访问密码')
                  .fontSize(18).fontWeight(600).fontColor(COLOR_INK)
                  .layoutWeight(1).margin({ left: 10 })

                Row({ space: 8 }) {
                  this.SmallButton(this.editingPin ? '取消' : '修改密码', () => {
                    this.editingPin = !this.editingPin;
                    this.pinInput = '';
                    this.newPinInput = '';
                    this.confirmPinInput = '';
                  })
                  this.SmallButton('锁定', () => {
                    this.onLock();
                    this.editingPin = false;
                  })
                }
              }
              .width('100%').alignItems(VerticalAlign.Center)

              if (this.editingPin) {
                Row() {}.width('100%').height(1).backgroundColor(COLOR_LINE).margin({ top: 10 })
                this.Field('当前访问密码', this.pinInput, true, (v: string) => {
                  this.pinInput = v;
                })
                this.Field('新访问密码（6~32 位）', this.newPinInput, true, (v: string) => {
                  this.newPinInput = v;
                })
                this.Field('确认新密码', this.confirmPinInput, true, (v: string) => {
                  this.confirmPinInput = v;
                })
                this.PrimaryButton('保存新密码',
                  !this.busy && this.pinInput.trim().length > 0 &&
                  this.newPinInput.trim().length >= 6 && this.newPinInput === this.confirmPinInput,
                  () => {
                    this.changePin();
                  })
              }
            }
            .width('100%').padding(16).backgroundColor(COLOR_CARD).borderRadius(24)
            .shadow({ radius: 16, color: '#14263238', offsetX: 0, offsetY: 6 })
            .alignItems(HorizontalAlign.Start)

            // 关于：整卡点击即可主动检查更新
            Column() {
              Row() {
                Row() {
                  Text('ℹ️').fontSize(20)
                }
                .width(48).height(48).justifyContent(FlexAlign.Center)
                .backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(24)

                Column() {
                  Text('关于')
                    .fontSize(18).fontWeight(600).fontColor(COLOR_INK)
                  Text(this.updateTip.length > 0 ? this.updateTip : '当前版本 v' + this.versionName)
                    .fontSize(14).fontColor(COLOR_SUB).maxLines(2)
                    .textOverflow({ overflow: TextOverflow.Ellipsis }).margin({ top: 3 })
                }
                .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 10 })

                Text('检查更新')
                  .fontSize(14).fontWeight(600).fontColor(COLOR_PRIMARY_DEEP)
                  .padding({ left: 12, right: 12, top: 8, bottom: 8 })
                  .backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(12)
              }
              .width('100%').alignItems(VerticalAlign.Center)
            }
            .width('100%').padding(16).backgroundColor(COLOR_CARD).borderRadius(24)
            .shadow({ radius: 16, color: '#14263238', offsetX: 0, offsetY: 6 })
            .alignItems(HorizontalAlign.Start)
            .onClick(() => {
              this.onCheckUpdate();
            })
          }
          .width('100%').padding({ left: 16, right: 16, bottom: 28 })
          }
        }
        .width('100%').layoutWeight(1).scrollBar(BarState.Off)
      }
      .width('100%').constraintSize({ maxWidth: 880 }).height('100%')
    }
    .width('100%').height('100%').backgroundColor(COLOR_BG).justifyContent(FlexAlign.Center)
  }
}
