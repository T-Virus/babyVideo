import { SettingsPatch, SettingsProfile, emptySettings } from '../common/Models';
import { ruleOf } from '../common/Core';

// 后台设置：生日 / 每日时长 / 单次时长 / 只看慢节奏 / 服务端地址

const DAILY_OPTIONS: number[] = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60];
const ONCE_OPTIONS: number[] = [1, 2, 3, 5, 10, 15, 20];

function chunk4(list: number[]): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < list.length; i += 4) {
    const row: number[] = [];
    for (let j = i; j < i + 4 && j < list.length; j++) {
      row.push(list[j]);
    }
    out.push(row);
  }
  return out;
}

@Component
export struct SettingsView {
  @Prop settings: SettingsProfile = emptySettings();
  @Prop serverBase: string = '';
  @Prop deviceId: string = '';
  @Prop dailyUsedSec: number = 0;
  @Prop hasAdminToken: boolean = false;
  @Prop hasDeviceToken: boolean = false;
  onUnlock: (key: string) => Promise<string> = (): Promise<string> => Promise.resolve('');
  onSaveDeviceToken: (token: string) => string = (): string => '';
  onPatch: (patch: SettingsPatch) => Promise<string> = () => Promise.resolve('');
  onChangeBase: (base: string) => Promise<string> = () => Promise.resolve('');
  onBack: () => void = () => {};

  @State busy: boolean = false;
  @State errMsg: string = '';
  @State okMsg: string = '';
  @State editingBirthday: boolean = false;
  @State birthdayInput: string = '';
  @State editingBase: boolean = false;
  @State baseInput: string = '';
  @State keyInput: string = '';
  @State deviceTokenInput: string = '';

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

  private saveDeviceToken(): void {
    const msg: string = this.onSaveDeviceToken(this.deviceTokenInput);
    if (msg.length > 0) {
      this.errMsg = msg;
    } else {
      this.okMsg = '设备凭证已保存';
      this.deviceTokenInput = '';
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
  Chip(text: string, selected: boolean, color: string, onTap: () => void) {
    Row() {
      Text(text).fontSize(14).fontWeight(FontWeight.Bold).fontColor(selected ? Color.White : '#7A7469')
    }
    .width(72).height(40).justifyContent(FlexAlign.Center)
    .backgroundColor(selected ? color : '#F1F0EE')
    .borderRadius(14)
    .onClick(() => {
      if (!selected) {
        onTap();
      }
    })
  }

  build() {
    Column() {
      // 顶部栏
      Row() {
        Row() {
          Text('←').fontSize(19).fontWeight(FontWeight.Bold).fontColor('#2D2A26')
        }
        .width(42).height(42).justifyContent(FlexAlign.Center).backgroundColor(Color.White).borderRadius(14)
        .onClick(() => {
          this.onBack();
        })
        Text('设置').fontSize(22).fontWeight(800).fontColor('#2D2A26').margin({ left: 12 })
      }
      .width('100%').padding({ left: 16, right: 16, top: 12, bottom: 12 }).alignItems(VerticalAlign.Center)

      Scroll() {
        Column({ space: 12 }) {
          if (this.errMsg.length > 0) {
            Text(this.errMsg)
              .fontSize(13).fontWeight(FontWeight.Bold).fontColor('#D9534F')
              .width('100%').padding(12).backgroundColor('#FFF0F0').borderRadius(16)
          }
          if (this.okMsg.length > 0) {
            Text(this.okMsg)
              .fontSize(13).fontWeight(FontWeight.Bold).fontColor('#0E9F7E')
              .width('100%').padding(12).backgroundColor('#EAF9F4').borderRadius(16)
          }

          // 后台授权
          Column() {
            Text('🔑 后台授权').fontSize(16).fontWeight(800).fontColor('#2D2A26')
            if (this.hasAdminToken) {
              Text('已授权，可修改生日与观看时长')
                .fontSize(12).fontColor('#0E9F7E').margin({ top: 4 })
            } else {
              Text('修改设置前请粘贴后台授权密钥（见服务端 data/admin-key.txt）')
                .fontSize(12).fontColor('#9A9388').margin({ top: 4 })
              TextInput({ placeholder: '粘贴后台授权密钥', text: this.keyInput })
                .type(InputType.Password)
                .height(52).fontSize(15).backgroundColor('#F7F5F2').borderRadius(16).margin({ top: 12 })
                .onChange((v: string) => {
                  this.keyInput = v;
                })
              Button('验证授权密钥')
                .width('100%').height(52).borderRadius(18).margin({ top: 10 })
                .backgroundColor('#FF9F43').fontColor(Color.White).fontSize(16).fontWeight(FontWeight.Bold)
                .enabled(!this.busy && this.keyInput.trim().length > 0)
                .onClick(() => {
                  this.unlock();
                })
            }
          }
          .width('100%').padding(16).backgroundColor(Color.White).borderRadius(24).alignItems(HorizontalAlign.Start)

          // 宝宝生日
          Column() {
            Row() {
              Column() {
                Text('🎂 宝宝生日').fontSize(16).fontWeight(800).fontColor('#2D2A26')
                Text(this.settings.birthday + ' · ' + this.settings.age.years.toString() + '岁' +
                  this.settings.age.months.toString() + '个月 · ' + this.settings.zone + '档')
                  .fontSize(13).fontColor('#9A9388').margin({ top: 4 })
              }
              .alignItems(HorizontalAlign.Start).layoutWeight(1)

              Button(this.editingBirthday ? '取消' : '修改')
                .height(36).fontSize(13).fontWeight(FontWeight.Bold)
                .fontColor('#FF7F2A').backgroundColor('#FFF3E4').borderRadius(12)
                .onClick(() => {
                  this.editingBirthday = !this.editingBirthday;
                  this.birthdayInput = this.settings.birthday;
                })
            }
            .width('100%').alignItems(VerticalAlign.Center)

            if (this.editingBirthday) {
              TextInput({ placeholder: 'YYYY-MM-DD', text: this.birthdayInput })
                .height(52).fontSize(15).backgroundColor('#F7F5F2').borderRadius(16).margin({ top: 12 })
                .onChange((v: string) => {
                  this.birthdayInput = v;
                })
              Button('保存生日')
                .width('100%').height(52).borderRadius(18).margin({ top: 10 })
                .backgroundColor('#FF9F43').fontColor(Color.White).fontSize(16).fontWeight(FontWeight.Bold)
                .enabled(!this.busy)
                .onClick(() => {
                  this.saveBirthday();
                })
            }
          }
          .width('100%').padding(16).backgroundColor(Color.White).borderRadius(24).alignItems(HorizontalAlign.Start)

          // 每日观看时长
          Column() {
            Row() {
              Text('📅 每日观看时长').fontSize(16).fontWeight(800).fontColor('#2D2A26')
              Blank()
              Text(Math.floor(this.settings.dailyLimitSec / 60).toString() + ' 分钟')
                .fontSize(13).fontWeight(FontWeight.Bold).fontColor('#FF7F2A')
            }
            .width('100%')
            Text('今天已看 ' + Math.floor(this.dailyUsedSec / 60).toString() + ' 分钟 · 最高 60 分钟')
              .fontSize(12).fontColor('#9A9388').width('100%').margin({ top: 4 })

            Column({ space: 8 }) {
              ForEach(chunk4(DAILY_OPTIONS), (row: number[], idx: number) => {
                Row({ space: 8 }) {
                  ForEach(row, (m: number) => {
                    this.Chip(m.toString() + '分', Math.floor(this.settings.dailyLimitSec / 60) === m, '#FF9F43', () => {
                      const p: SettingsPatch = { dailyLimitMin: m };
                      this.patch(p, '每日时长已设为 ' + m.toString() + ' 分钟');
                    })
                  }, (m: number) => m.toString())
                }
              }, (row: number[], idx: number) => idx.toString())
            }
            .width('100%').margin({ top: 12 }).alignItems(HorizontalAlign.Start)
          }
          .width('100%').padding(16).backgroundColor(Color.White).borderRadius(24).alignItems(HorizontalAlign.Start)

          // 单次观看时长
          Column() {
            Row() {
              Text('⏱ 单次观看时长').fontSize(16).fontWeight(800).fontColor('#2D2A26')
              Blank()
              Text(Math.floor(this.settings.onceLimitSec / 60).toString() + ' 分钟')
                .fontSize(13).fontWeight(FontWeight.Bold).fontColor('#54A0FF')
            }
            .width('100%')
            Text(this.settings.zone + '档默认 ' + Math.floor(ruleOf(this.settings.zone).onceSec / 60).toString() +
              ' 分钟，最多不超过档位上限')
              .fontSize(12).fontColor('#9A9388').width('100%').margin({ top: 4 })

            Column({ space: 8 }) {
              ForEach(chunk4(this.onceOptions()), (row: number[], idx: number) => {
                Row({ space: 8 }) {
                  ForEach(row, (m: number) => {
                    this.Chip(m.toString() + '分', Math.floor(this.settings.onceLimitSec / 60) === m, '#54A0FF', () => {
                      const p: SettingsPatch = { onceLimitMin: m };
                      this.patch(p, '单次时长已设为 ' + m.toString() + ' 分钟');
                    })
                  }, (m: number) => m.toString())
                }
              }, (row: number[], idx: number) => idx.toString())
            }
            .width('100%').margin({ top: 12 }).alignItems(HorizontalAlign.Start)
          }
          .width('100%').padding(16).backgroundColor(Color.White).borderRadius(24).alignItems(HorizontalAlign.Start)

          // 只看慢节奏
          Row() {
            Column() {
              Text('🐢 只看慢节奏').fontSize(16).fontWeight(800).fontColor('#2D2A26')
              Text('仅显示「极慢 / 慢」的动画').fontSize(12).fontColor('#9A9388').margin({ top: 4 })
            }
            .alignItems(HorizontalAlign.Start).layoutWeight(1)

            Toggle({ type: ToggleType.Switch, isOn: this.settings.paceOnly })
              .selectedColor('#34D399')
              .enabled(!this.busy)
              .onChange((isOn: boolean) => {
                if (isOn !== this.settings.paceOnly && !this.busy) {
                  const p: SettingsPatch = { paceOnly: isOn };
                  this.patch(p, isOn ? '已开启只看慢节奏' : '已关闭只看慢节奏');
                }
              })
          }
          .width('100%').padding(16).backgroundColor(Color.White).borderRadius(24).alignItems(VerticalAlign.Center)

          // 服务端地址
          Column() {
            Row() {
              Column() {
                Text('🌐 服务端地址').fontSize(16).fontWeight(800).fontColor('#2D2A26')
                Text(this.serverBase).fontSize(12).fontColor('#9A9388').margin({ top: 4 })
                  .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
              }
              .alignItems(HorizontalAlign.Start).layoutWeight(1)

              Button(this.editingBase ? '取消' : '更改')
                .height(36).fontSize(13).fontWeight(FontWeight.Bold)
                .fontColor('#FF7F2A').backgroundColor('#FFF3E4').borderRadius(12)
                .onClick(() => {
                  this.editingBase = !this.editingBase;
                  this.baseInput = this.serverBase;
                })
            }
            .width('100%').alignItems(VerticalAlign.Center)

            if (this.editingBase) {
              TextInput({ placeholder: 'http://192.168.1.10:3000', text: this.baseInput })
                .height(52).fontSize(15).backgroundColor('#F7F5F2').borderRadius(16).margin({ top: 12 })
                .onChange((v: string) => {
                  this.baseInput = v;
                })
              Button('保存并重新连接')
                .width('100%').height(52).borderRadius(18).margin({ top: 10 })
                .backgroundColor('#FF9F43').fontColor(Color.White).fontSize(16).fontWeight(FontWeight.Bold)
                .enabled(!this.busy)
                .onClick(() => {
                  this.saveBase();
                })
            }
          }
          .width('100%').padding(16).backgroundColor(Color.White).borderRadius(24).alignItems(HorizontalAlign.Start)

          // 专属设备凭证
          Column() {
            Text('📱 专属设备凭证').fontSize(16).fontWeight(800).fontColor('#2D2A26')
            Text(this.hasDeviceToken ? '已绑定独立每日额度（无法自行重置）' : '未绑定，使用家庭默认额度')
              .fontSize(12).fontColor('#9A9388').margin({ top: 4 })
            TextInput({ placeholder: '在管理后台「设备管理」签发的 deviceToken', text: this.deviceTokenInput })
              .height(52).fontSize(15).backgroundColor('#F7F5F2').borderRadius(16).margin({ top: 12 })
              .onChange((v: string) => {
                this.deviceTokenInput = v;
              })
            Button('绑定凭证')
              .width('100%').height(52).borderRadius(18).margin({ top: 10 })
              .backgroundColor('#FF9F43').fontColor(Color.White).fontSize(16).fontWeight(FontWeight.Bold)
              .enabled(this.deviceTokenInput.trim().length > 0)
              .onClick(() => {
                this.saveDeviceToken();
              })
          }
          .width('100%').padding(16).backgroundColor(Color.White).borderRadius(24).alignItems(HorizontalAlign.Start)

          Text('时长调小后不会补回，也不会退回已看时长；每天 0 点自动重新开始。')
            .fontSize(12).fontColor('#9A9388').width('100%').textAlign(TextAlign.Center)
          Text(this.hasDeviceToken ? '设备凭证：已绑定独立额度' : '设备凭证：未绑定（使用家庭默认额度）')
            .fontSize(11).fontColor('#9A9388').width('100%').textAlign(TextAlign.Center)
        }
        .width('100%').padding({ left: 16, right: 16, bottom: 24 })
      }
      .width('100%').layoutWeight(1).scrollBar(BarState.Off)
    }
    .width('100%').height('100%').backgroundColor('#FDF7EF')
  }
}
