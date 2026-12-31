import {
  CollectionItem, EpisodeItem, PlaybackManifest, PlaybackQuality, SettingsPatch, SettingsProfile,
  emptySettings
} from '../common/Models';
import { ruleOf, visibleCollection } from '../common/Core';
import { BabyApi } from '../common/Api';
import {
  getAutoNext, getPlayerQuality, getPlayerSpeed,
  setAutoNext, setPlayerQuality, setPlayerSpeed
} from '../common/Prefs';
import {
  VSmallButton, VSwitch, VChip, VCtaButton
} from './KidUi';
import { CoverTile } from './Adaptive';
import {
  COLOR_BG,
  COLOR_BLUE_SOFT,
  COLOR_CARD,
  COLOR_ERROR,
  COLOR_ERROR_SOFT,
  COLOR_FIELD,
  COLOR_HINT_BG,
  COLOR_INK,
  COLOR_LILAC_SOFT,
  COLOR_LINE,
  COLOR_MINT_SOFT,
  COLOR_MUTED,
  COLOR_PINK_SOFT,
  COLOR_PRIMARY,
  COLOR_PRIMARY_DEEP,
  COLOR_PRIMARY_SOFT,
  COLOR_SUB,
  COLOR_SUCCESS,
  COLOR_SUCCESS_SOFT,
  COLOR_YELLOW_SOFT
} from '../common/Theme';

// ============================================================
// 家长设置（V2 极简版）：外层访问密码门禁，解锁后分块展示
// 宝宝资料 / 每天看多久 / 每次看多久 / 播放与内容（慢节奏、外链、自动连播）/
// 画面与播放（清晰度、倍速）/ 家长帮忙找动画 / 后台与版本 / 访问密码。
// 写入规则全部沿用 onPatch（服务端 PATCH /api/settings）与本地偏好，不改任何业务规则。
// ============================================================

const DAILY_OPTIONS: number[] = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60];
const ONCE_OPTIONS: number[] = [1, 2, 3, 5, 10, 15, 20, 25, 30];
const SPEED_OPTIONS: number[] = [0.75, 1, 1.25, 1.5, 2];

interface QualOption {
  id: string;
  label: string;
}

function chunkNums(list: number[], size: number): number[][] {
  const out: number[][] = [];
  for (let i: number = 0; i < list.length; i += size) {
    const row: number[] = [];
    for (let j: number = i; j < i + size && j < list.length; j++) {
      row.push(list[j]);
    }
    out.push(row);
  }
  return out;
}

function speedText(v: number): string {
  const i: number = Math.floor(v);
  if (Math.abs(v - i) < 0.001) {
    return i.toString() + 'x';
  }
  return v.toString() + 'x';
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
  @Prop collections: CollectionItem[] = [];
  @Prop episodes: EpisodeItem[] = [];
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
  onOpenCollection: (cid: string) => void = () => {};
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
  @State showAdmin: boolean = false;
  @State query: string = '';
  @State submittedQuery: string = '';
  @State autoNext: boolean = true;
  @State quality: string = 'auto';
  @State speed: number = 1;
  @State qualityOptions: QualOption[] = [{ id: 'auto', label: '自动' }];

  aboutToAppear(): void {
    void this.onRefreshGate();
    this.autoNext = getAutoNext();
    this.quality = getPlayerQuality();
    this.speed = getPlayerSpeed();
    void this.loadQualityOptions();
  }

  private perRow(): number {
    return this.winWidth >= 600 ? 6 : 4;
  }

  private onceOptions(): number[] {
    const limit: number = Math.floor(ruleOf(this.settings.zone).onceSec / 60);
    const out: number[] = [];
    for (let i: number = 0; i < ONCE_OPTIONS.length; i++) {
      if (ONCE_OPTIONS[i] <= limit) {
        out.push(ONCE_OPTIONS[i]);
      }
    }
    return out;
  }

  private sampleEpisodeId(): string {
    for (let i: number = 0; i < this.episodes.length; i++) {
      if (this.episodes[i].file.length > 0 && this.episodes[i].playable) {
        return this.episodes[i].id;
      }
    }
    return '';
  }

  private async loadQualityOptions(): Promise<void> {
    const eid: string = this.sampleEpisodeId();
    if (eid.length === 0 || this.serverBase.length === 0) {
      return;
    }
    try {
      const m: PlaybackManifest = await BabyApi.playbackManifest(this.serverBase, eid);
      const out: QualOption[] = [];
      if (m.sources.length > 0 && m.sources[0].qualities.length > 0) {
        const qs: PlaybackQuality[] = m.sources[0].qualities;
        for (let i: number = 0; i < qs.length; i++) {
          out.push({ id: qs[i].id, label: qs[i].label });
        }
      }
      if (out.length === 0) {
        out.push({ id: 'auto', label: '自动' });
      }
      this.qualityOptions = out;
    } catch (e) {
      // 网络异常时保留「自动」兜底档位
    }
  }

  private setOk(text: string): void {
    this.okMsg = text;
    setTimeout(() => {
      if (this.okMsg === text) {
        this.okMsg = '';
      }
    }, 2200);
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
      this.setOk(okText);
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
      this.setOk('生日已更新');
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
      this.setOk('后台授权成功');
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
      this.setOk('访问密码已设置');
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
      this.setOk('家长设置已解锁');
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
      this.setOk('访问密码已修改');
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
      this.setOk('访问密码已重设');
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
      this.setOk('服务端已更新');
      this.editingBase = false;
    }
  }

  private searchResults(): CollectionItem[] {
    const q: string = this.submittedQuery.trim().toLowerCase();
    if (q.length === 0) {
      return [];
    }
    const out: CollectionItem[] = [];
    for (let i: number = 0; i < this.collections.length; i++) {
      const c: CollectionItem = this.collections[i];
      if (visibleCollection(c, this.settings.age, this.settings.zone, this.settings.paceOnly) &&
        c.title.toLowerCase().indexOf(q) >= 0) {
        out.push(c);
      }
      if (out.length >= 8) {
        break;
      }
    }
    return out;
  }

  private storyCount(cid: string): number {
    let n: number = 0;
    for (let i: number = 0; i < this.episodes.length; i++) {
      if (this.episodes[i].collectionId === cid && this.episodes[i].playable) {
        n++;
      }
    }
    return n;
  }

  private ageText(): string {
    return this.settings.age.years.toString() + '岁' + this.settings.age.months.toString() + '个月';
  }

  private qualityLabel(): string {
    for (let i: number = 0; i < this.qualityOptions.length; i++) {
      if (this.qualityOptions[i].id === this.quality) {
        return this.qualityOptions[i].label;
      }
    }
    return '自动';
  }

  @Builder
  Notices() {
    if (this.errMsg.length > 0) {
      Text('⚠️ ' + this.errMsg)
        .fontSize(14).fontWeight(600).fontColor(COLOR_ERROR).lineHeight(20)
        .width('100%').padding(12).backgroundColor(COLOR_ERROR_SOFT).borderRadius(16)
        .margin({ bottom: 10 })
    }
    if (this.okMsg.length > 0) {
      Text('✓ ' + this.okMsg)
        .fontSize(14).fontWeight(600).fontColor(COLOR_SUCCESS).lineHeight(20)
        .width('100%').padding(12).backgroundColor(COLOR_SUCCESS_SOFT).borderRadius(16)
        .margin({ bottom: 10 })
    }
  }

  @Builder
  SectionHead(icon: string, iconBg: string, title: string, desc: string) {
    Row() {
      Row() {
        Text(icon).fontSize(22)
      }
      .width(48).height(48).justifyContent(FlexAlign.Center)
      .backgroundColor(iconBg).borderRadius(16)

      Column() {
        Text(title)
          .fontSize(18).fontWeight(FontWeight.ExtraBold).fontColor(COLOR_INK)
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        if (desc.length > 0) {
          Text(desc)
            .fontSize(13).fontWeight(600).fontColor(COLOR_SUB).lineHeight(18)
            .margin({ top: 2 })
        }
      }
      .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 12 })
    }
    .width('100%').alignItems(VerticalAlign.Center)
  }

  @Builder
  FieldInput(placeholder: string, text: string, isPassword: boolean, onInput: (v: string) => void) {
    TextInput({ placeholder: placeholder, text: text })
      .type(isPassword ? InputType.Password : InputType.Normal)
      .height(56).fontSize(16).fontWeight(600).fontColor(COLOR_INK)
      .placeholderColor(COLOR_MUTED).placeholderFont({ size: 16, weight: 500 })
      .padding({ left: 18, right: 18 })
      .backgroundColor(COLOR_FIELD).borderRadius(20)
      .border({ width: 1, color: COLOR_LINE })
      .caretColor(COLOR_PRIMARY)
      .width('100%').margin({ top: 10 })
      .onChange((v: string) => {
        onInput(v);
      })
  }

  private fillers(len: number, cols: number): number[] {
    const out: number[] = [];
    for (let i: number = len; i < cols; i++) {
      out.push(i);
    }
    return out;
  }

  @Builder
  ChipRow(options: number[], selectedVal: number, suffix: string, onPick: (m: number) => void) {
    Column({ space: 8 }) {
      ForEach(chunkNums(options, this.perRow()), (row: number[], idx: number) => {
        Row({ space: 8 }) {
          ForEach(row, (m: number) => {
            Column() {
              VChip({
                text: m.toString() + suffix,
                selected: selectedVal === m,
                onTap: () => {
                  onPick(m);
                }
              })
            }
            .layoutWeight(1)
          }, (m: number) => m.toString())
          ForEach(this.fillers(row.length, this.perRow()), (s: number, i: number) => {
            Column() {
            }
            .layoutWeight(1)
          }, (s: number, i: number) => i.toString())
        }
        .width('100%')
      }, (row: number[], idx: number) => idx.toString())
    }
    .width('100%').alignItems(HorizontalAlign.Start)
  }

  @Builder
  SwitchRow(title: string, desc: string, checked: boolean, enabled: boolean, onToggle: () => void) {
    Row() {
      Column() {
        Text(title).fontSize(15).fontWeight(FontWeight.ExtraBold).fontColor(COLOR_INK)
        Text(desc).fontSize(12).fontWeight(600).fontColor(COLOR_SUB).margin({ top: 2 })
      }
      .alignItems(HorizontalAlign.Start).layoutWeight(1)
      VSwitch({
        checked: checked,
        enabled: enabled,
        onToggle: () => {
          onToggle();
        }
      })
    }
    .width('100%').alignItems(VerticalAlign.Center)
    .padding({ top: 4, bottom: 4 })
  }

  @Builder
  SectionDivider() {
    Row() {
    }
    .width('100%').height(1).backgroundColor(COLOR_LINE).margin({ top: 10, bottom: 6 })
  }

  @Builder
  GateBody() {
    Column() {
      Row() {
        Column() {
          Text(this.parentPinConfigured ? '请输入访问密码' : '设置访问密码')
            .fontSize(20).fontWeight(FontWeight.ExtraBold).fontColor(COLOR_INK)
          Text(this.parentPinConfigured
            ? '家长设置仅限大人进入，输入访问密码后才能查看与操作。'
            : '设置 6~32 位访问密码，之后进入家长设置都需要输入；可随时在这里修改。')
            .fontSize(13).fontWeight(600).fontColor(COLOR_SUB).lineHeight(19)
            .margin({ top: 6 })
        }
        .alignItems(HorizontalAlign.Start).layoutWeight(1)
      }
      .width('100%')

      if (this.parentPinConfigured) {
        this.FieldInput('请输入访问密码', this.pinInput, true, (v: string) => {
          this.pinInput = v;
        })
        Column() {
          VCtaButton({
            text: '解锁',
            enabled: !this.busy && this.pinInput.trim().length >= 6,
            onTap: () => {
              this.unlockPin();
            }
          })
        }
        .width('100%').margin({ top: 12 })

        Text(this.showRecover ? '取消重设' : '忘记密码？用后台授权密钥重设')
          .fontSize(14).fontWeight(600)
          .fontColor(this.showRecover ? COLOR_MUTED : COLOR_PRIMARY_DEEP)
          .width('100%').textAlign(TextAlign.Center).margin({ top: 12 })
          .onClick(() => {
            this.showRecover = !this.showRecover;
          })

        if (this.showRecover) {
          this.SectionDivider()
          this.FieldInput('粘贴 data/admin-key.txt 中的密钥', this.keyInput, false, (v: string) => {
            this.keyInput = v;
          })
          this.FieldInput('新访问密码（6~32 位）', this.newPinInput, true, (v: string) => {
            this.newPinInput = v;
          })
          this.FieldInput('确认新访问密码', this.confirmPinInput, true, (v: string) => {
            this.confirmPinInput = v;
          })
          Column() {
            VCtaButton({
              text: '重设访问密码并进入',
              enabled: !this.busy && this.keyInput.trim().length > 0 &&
                this.newPinInput.trim().length >= 6 && this.newPinInput === this.confirmPinInput,
              onTap: () => {
                this.recoverPin();
              }
            })
          }
          .width('100%').margin({ top: 12 })
        }
      } else {
        this.FieldInput('访问密码（6~32 位）', this.newPinInput, true, (v: string) => {
          this.newPinInput = v;
        })
        this.FieldInput('确认访问密码', this.confirmPinInput, true, (v: string) => {
          this.confirmPinInput = v;
        })
        Column() {
          VCtaButton({
            text: '设置密码并进入',
            enabled: !this.busy && this.newPinInput.trim().length >= 6 && this.newPinInput === this.confirmPinInput,
            onTap: () => {
              this.setupPin();
            }
          })
        }
        .width('100%').margin({ top: 12 })
      }

      Text('返回儿童端')
        .fontSize(14).fontWeight(FontWeight.Bold).fontColor(COLOR_MUTED)
        .width('100%').textAlign(TextAlign.Center).margin({ top: 16 })
        .onClick(() => {
          this.onBack();
        })
    }
    .width('100%').padding(18)
    .backgroundColor(COLOR_CARD).borderRadius(24)
    .shadow({ radius: 12, color: '#14434E41', offsetX: 0, offsetY: 5 })
    .alignItems(HorizontalAlign.Start)
  }

  build() {
    Column() {
      Row() {
        Row() {
          Text('←').fontSize(22).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
        }
        .width(56).height(56).justifyContent(FlexAlign.Center)
        .backgroundColor(COLOR_CARD).borderRadius(20)
        .border({ width: 1, color: COLOR_LINE })
        .onClick(() => {
          this.onBack();
        })

        Column() {
          Text('家长设置').fontSize(24).fontWeight(FontWeight.ExtraBold).fontColor(COLOR_INK)
          Text('请勿让孩子单独操作').fontSize(13).fontWeight(600).fontColor(COLOR_SUB).margin({ top: 2 })
        }
        .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 12 })
      }
      .width('100%').alignItems(VerticalAlign.Center)
      .padding({ left: 16, right: 16, top: 14, bottom: 10 })

      Scroll() {
        if (!this.hasParentToken) {
          Column() {
            this.Notices()
            this.GateBody()
          }
          .width('100%').padding({ left: 16, right: 16, bottom: 28 })
        } else {
          Column({ space: 12 }) {
            this.Notices()

            // 宝宝资料
            Column() {
              Row() {
                Column() {
                  this.SectionHead('🎂', COLOR_YELLOW_SOFT, '宝宝资料',
                    this.settings.birthday + ' · ' + this.ageText() + ' · ' + this.settings.zone + '档')
                }
                .layoutWeight(1)
                VSmallButton({
                  text: this.editingBirthday ? '取消' : '修改生日',
                  onTap: () => {
                    this.editingBirthday = !this.editingBirthday;
                    this.birthdayInput = this.settings.birthday;
                  }
                })
              }
              .width('100%').alignItems(VerticalAlign.Center)

              if (this.editingBirthday) {
                this.FieldInput('YYYY-MM-DD', this.birthdayInput, false, (v: string) => {
                  this.birthdayInput = v;
                })
                Column() {
                  VCtaButton({
                    text: '保存生日',
                    enabled: !this.busy,
                    btnHeight: 56,
                    onTap: () => {
                      this.saveBirthday();
                    }
                  })
                }
                .width('100%').margin({ top: 12 })
              }
            }
            .width('100%').padding(16).backgroundColor(COLOR_CARD).borderRadius(24)
            .shadow({ radius: 12, color: '#14434E41', offsetX: 0, offsetY: 5 })
            .alignItems(HorizontalAlign.Start)

            // 每天看多久
            Column() {
              this.SectionHead('📅', COLOR_MINT_SOFT, '每天看多久',
                '今天已看 ' + Math.floor(this.dailyUsedSec / 60).toString() + ' 分钟')
              Column() {
                this.ChipRow(DAILY_OPTIONS, Math.floor(this.settings.dailyLimitSec / 60), ' 分钟', (m: number) => {
                  const p: SettingsPatch = { dailyLimitMin: m };
                  this.patch(p, '每日时长已设为 ' + m.toString() + ' 分钟');
                })
              }
              .width('100%').margin({ top: 14 })
            }
            .width('100%').padding(16).backgroundColor(COLOR_CARD).borderRadius(24)
            .shadow({ radius: 12, color: '#14434E41', offsetX: 0, offsetY: 5 })
            .alignItems(HorizontalAlign.Start)

            // 每次看多久
            Column() {
              this.SectionHead('⏱', COLOR_BLUE_SOFT, '每次看多久',
                this.settings.zone + '档默认 ' +
                  Math.floor(ruleOf(this.settings.zone).onceSec / 60).toString() + ' 分钟')
              Column() {
                this.ChipRow(this.onceOptions(), Math.floor(this.settings.onceLimitSec / 60), ' 分钟', (m: number) => {
                  const p: SettingsPatch = { onceLimitMin: m };
                  this.patch(p, '单次时长已设为 ' + m.toString() + ' 分钟');
                })
              }
              .width('100%').margin({ top: 14 })
            }
            .width('100%').padding(16).backgroundColor(COLOR_CARD).borderRadius(24)
            .shadow({ radius: 12, color: '#14434E41', offsetX: 0, offsetY: 5 })
            .alignItems(HorizontalAlign.Start)

            // 播放与内容
            Column() {
              this.SectionHead('🧸', COLOR_PINK_SOFT, '播放与内容', '按宝宝的情况调整播放范围')
              Column() {
                this.SwitchRow('只看慢节奏', '打开后只显示节奏慢的故事', this.settings.paceOnly,
                  !this.busy, () => {
                    const next: boolean = !this.settings.paceOnly;
                    const p: SettingsPatch = { paceOnly: next };
                    this.patch(p, next ? '已开启只看慢节奏' : '已关闭只看慢节奏');
                  })
                this.SectionDivider()
                this.SwitchRow('限制外部链接', '不打开第三方平台页面，只播放原生视频',
                  this.settings.blockExternalLinks === true, !this.busy, () => {
                    const next: boolean = this.settings.blockExternalLinks !== true;
                    const p: SettingsPatch = { blockExternalLinks: next };
                    this.patch(p, next ? '已开启限制外部链接' : '已关闭限制外部链接');
                  })
                this.SectionDivider()
                this.SwitchRow('自动连播', '看完一集自动播放下一集', this.autoNext, true, () => {
                  this.autoNext = !this.autoNext;
                  setAutoNext(this.autoNext);
                  this.setOk(this.autoNext ? '已开启自动连播' : '已关闭自动连播');
                })
              }
              .width('100%').margin({ top: 8 })
            }
            .width('100%').padding(16).backgroundColor(COLOR_CARD).borderRadius(24)
            .shadow({ radius: 12, color: '#14434E41', offsetX: 0, offsetY: 5 })
            .alignItems(HorizontalAlign.Start)

            // 画面与播放
            Column() {
              this.SectionHead('📺', COLOR_LILAC_SOFT, '画面与播放',
                '清晰度：' + this.qualityLabel() + ' · 倍速：' + speedText(this.speed))
              Text('清晰度')
                .fontSize(15).fontWeight(FontWeight.ExtraBold).fontColor(COLOR_INK)
                .width('100%').margin({ top: 14 })
              Row({ space: 8 }) {
                ForEach(this.qualityOptions, (q: QualOption) => {
                  Column() {
                    VChip({
                      text: q.label,
                      selected: this.quality === q.id,
                      onTap: () => {
                        this.quality = q.id;
                        setPlayerQuality(q.id);
                        this.setOk('清晰度已设为 ' + q.label);
                      }
                    })
                  }
                  .layoutWeight(1)
                }, (q: QualOption) => q.id)
              }
              .width('100%').margin({ top: 8 })
              Text('清晰度以视频源实际提供的档位为准，切换后下次起播生效。')
                .fontSize(12).fontWeight(600).fontColor(COLOR_MUTED).lineHeight(18)
                .width('100%').margin({ top: 8 })

              this.SectionDivider()
              Text('播放速度')
                .fontSize(15).fontWeight(FontWeight.ExtraBold).fontColor(COLOR_INK)
                .width('100%').margin({ top: 4 })
              Row({ space: 6 }) {
                ForEach(SPEED_OPTIONS, (v: number) => {
                  Column() {
                    VChip({
                      text: speedText(v),
                      selected: Math.abs(this.speed - v) < 0.01,
                      onTap: () => {
                        this.speed = v;
                        setPlayerSpeed(v);
                        this.setOk('播放速度已设为 ' + speedText(v));
                      }
                    })
                  }
                  .layoutWeight(1)
                }, (v: number) => v.toString())
              }
              .width('100%').margin({ top: 8 })
              Text('建议保持正常速度；部分平台内嵌视频不支持调整倍速。')
                .fontSize(12).fontWeight(600).fontColor(COLOR_MUTED).lineHeight(18)
                .width('100%').margin({ top: 8 })
            }
            .width('100%').padding(16).backgroundColor(COLOR_CARD).borderRadius(24)
            .shadow({ radius: 12, color: '#14434E41', offsetX: 0, offsetY: 5 })
            .alignItems(HorizontalAlign.Start)

            // 家长帮忙找动画
            Column() {
              this.SectionHead('🔍', COLOR_YELLOW_SOFT, '家长帮忙找动画', '输入动画名称，帮宝宝找到想看的')
              Row() {
                Column() {
                  TextInput({ placeholder: '输入动画名称', text: this.query })
                    .height(56).fontSize(16).fontWeight(600).fontColor(COLOR_INK)
                    .placeholderColor(COLOR_MUTED).placeholderFont({ size: 16, weight: 500 })
                    .padding({ left: 18, right: 18 })
                    .backgroundColor(COLOR_FIELD).borderRadius(20)
                    .border({ width: 1, color: COLOR_LINE })
                    .caretColor(COLOR_PRIMARY)
                    .width('100%')
                    .onChange((v: string) => {
                      this.query = v;
                    })
                }
                .layoutWeight(1)

                Column() {
                  VCtaButton({
                    text: '查找',
                    btnHeight: 56,
                    onTap: () => {
                      this.submittedQuery = this.query.trim();
                    }
                  })
                }
                .width(96).margin({ left: 8 })
              }
              .width('100%').alignItems(VerticalAlign.Center).margin({ top: 12 })

              if (this.submittedQuery.length > 0) {
                if (this.searchResults().length === 0) {
                  Text('没有找到相关动画，换个词试试吧')
                    .fontSize(13).fontWeight(600).fontColor(COLOR_SUB)
                    .width('100%').margin({ top: 12 })
                } else {
                  Column({ space: 8 }) {
                    ForEach(this.searchResults(), (c: CollectionItem) => {
                      Row() {
                        Stack() {
                          CoverTile({
                            serverBase: this.serverBase,
                            cover: c.cover,
                            emoji: c.emoji,
                            from: c.from,
                            to: c.to,
                            orientation: c.orientation,
                            emojiSize: 20,
                            radius: 12,
                            fixedHeight: 48
                          })
                        }
                        .width(62).height(48)

                        Column() {
                          Text(c.title)
                            .fontSize(14).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
                            .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
                          Text('共 ' + this.storyCount(c.id).toString() + ' 集')
                            .fontSize(11).fontWeight(600).fontColor(COLOR_SUB).margin({ top: 2 })
                        }
                        .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 10 })
                      }
                      .width('100%').height(64).padding({ left: 8, right: 8 })
                      .backgroundColor(COLOR_FIELD).borderRadius(16)
                      .alignItems(VerticalAlign.Center)
                      .onClick(() => {
                        this.onOpenCollection(c.id);
                      })
                    }, (c: CollectionItem) => c.id)
                  }
                  .width('100%').margin({ top: 12 })
                }
              }
            }
            .width('100%').padding(16).backgroundColor(COLOR_CARD).borderRadius(24)
            .shadow({ radius: 12, color: '#14434E41', offsetX: 0, offsetY: 5 })
            .alignItems(HorizontalAlign.Start)

            // 后台与版本
            Column() {
              Row() {
                Column() {
                  this.SectionHead('⚙️', COLOR_HINT_BG, '后台与版本',
                    '当前版本 v' + this.versionName + (this.updateTip.length > 0 ? ' · ' + this.updateTip : ''))
                }
                .layoutWeight(1)
                VSmallButton({
                  text: this.showAdmin ? '收起' : '展开',
                  onTap: () => {
                    this.showAdmin = !this.showAdmin;
                  }
                })
              }
              .width('100%').alignItems(VerticalAlign.Center)

              if (this.showAdmin) {
                this.SectionDivider()
                if (this.hasAdminToken) {
                  Text('已授权，可修改生日与观看时长')
                    .fontSize(13).fontWeight(FontWeight.Bold).fontColor(COLOR_SUCCESS)
                    .width('100%').margin({ top: 4 })
                } else {
                  this.FieldInput('粘贴 data/admin-key.txt 中的密钥', this.keyInput, true, (v: string) => {
                    this.keyInput = v;
                  })
                  Column() {
                    VCtaButton({
                      text: '验证授权密钥',
                      enabled: !this.busy && this.keyInput.trim().length > 0,
                      btnHeight: 56,
                      onTap: () => {
                        this.unlock();
                      }
                    })
                  }
                  .width('100%').margin({ top: 12 })
                }

                Row() {
                  Text('🌐').fontSize(16)
                  Text('服务端 ' + this.serverBase)
                    .fontSize(13).fontWeight(600).fontColor(COLOR_SUB).maxLines(1)
                    .textOverflow({ overflow: TextOverflow.Ellipsis })
                    .layoutWeight(1).margin({ left: 8 })
                  VSmallButton({
                    text: this.editingBase ? '取消' : '更改',
                    onTap: () => {
                      this.editingBase = !this.editingBase;
                      this.baseInput = this.serverBase;
                    }
                  })
                }
                .width('100%').alignItems(VerticalAlign.Center).margin({ top: 12 })

                if (this.editingBase) {
                  this.FieldInput('http://47.96.161.5', this.baseInput, false, (v: string) => {
                    this.baseInput = v;
                  })
                  Column() {
                    VCtaButton({
                      text: '保存并重新连接',
                      enabled: !this.busy,
                      btnHeight: 56,
                      onTap: () => {
                        this.saveBase();
                      }
                    })
                  }
                  .width('100%').margin({ top: 12 })
                }

                Row() {
                  Text('检查新版本').fontSize(14).fontWeight(FontWeight.Bold).fontColor(COLOR_SUB)
                    .layoutWeight(1)
                  VSmallButton({
                    text: '检查更新',
                    onTap: () => {
                      this.onCheckUpdate();
                    }
                  })
                }
                .width('100%').alignItems(VerticalAlign.Center).margin({ top: 12 })
              }
            }
            .width('100%').padding(16).backgroundColor(COLOR_CARD).borderRadius(24)
            .shadow({ radius: 12, color: '#14434E41', offsetX: 0, offsetY: 5 })
            .alignItems(HorizontalAlign.Start)

            // 完成，返回宝宝模式
            Column() {
              VCtaButton({
                text: '完成，返回宝宝模式',
                btnHeight: 60,
                onTap: () => {
                  this.onBack();
                }
              })
            }
            .width('100%').margin({ top: 4 })

            Text('设置只对家长开放，请勿让孩子单独操作。')
              .fontSize(12).fontWeight(600).fontColor(COLOR_MUTED)
              .width('100%').textAlign(TextAlign.Center)

            // 访问密码
            Column() {
              Row() {
                Column() {
                  this.SectionHead('🔑', COLOR_BLUE_SOFT, '访问密码', '保护家长设置，防止宝宝误操作')
                }
                .layoutWeight(1)
                Row({ space: 8 }) {
                  VSmallButton({
                    text: this.editingPin ? '取消' : '修改密码',
                    onTap: () => {
                      this.editingPin = !this.editingPin;
                      this.pinInput = '';
                      this.newPinInput = '';
                      this.confirmPinInput = '';
                    }
                  })
                  VSmallButton({
                    text: '锁定',
                    onTap: () => {
                      this.editingPin = false;
                      this.onLock();
                    }
                  })
                }
              }
              .width('100%').alignItems(VerticalAlign.Center)

              if (this.editingPin) {
                this.SectionDivider()
                this.FieldInput('当前访问密码', this.pinInput, true, (v: string) => {
                  this.pinInput = v;
                })
                this.FieldInput('新访问密码（6~32 位）', this.newPinInput, true, (v: string) => {
                  this.newPinInput = v;
                })
                this.FieldInput('确认新密码', this.confirmPinInput, true, (v: string) => {
                  this.confirmPinInput = v;
                })
                Column() {
                  VCtaButton({
                    text: '保存新密码',
                    enabled: !this.busy && this.pinInput.trim().length > 0 &&
                      this.newPinInput.trim().length >= 6 && this.newPinInput === this.confirmPinInput,
                    btnHeight: 56,
                    onTap: () => {
                      this.changePin();
                    }
                  })
                }
                .width('100%').margin({ top: 12 })
              }
            }
            .width('100%').padding(16).backgroundColor(COLOR_CARD).borderRadius(24)
            .shadow({ radius: 12, color: '#14434E41', offsetX: 0, offsetY: 5 })
            .alignItems(HorizontalAlign.Start)
          }
          .width('100%').padding({ left: 16, right: 16, bottom: 28 })
          .alignItems(HorizontalAlign.Start)
        }
      }
      .width('100%').layoutWeight(1).scrollBar(BarState.Off)
    }
    .width('100%').height('100%').backgroundColor(COLOR_BG)
  }
}
