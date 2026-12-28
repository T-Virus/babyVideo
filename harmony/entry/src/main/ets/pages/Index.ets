import { common } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import {
  BootstrapData,
  CollectionItem,
  EpisodeItem,
  SettingsPatch,
  SettingsProfile,
  UsageResult,
  emptyCollection,
  emptyEpisode,
  emptySettings
} from '../common/Models';
import { BabyApi } from '../common/Api';
import {
  getAdminToken,
  getDeviceId,
  getDeviceToken,
  getServerBase,
  initPrefs,
  setAdminToken,
  setDeviceToken,
  setServerBase
} from '../common/Prefs';
import { SetupView } from '../view/SetupView';
import { HomeView } from '../view/HomeView';
import { CollectionView } from '../view/CollectionView';
import { PlayerView } from '../view/PlayerView';
import { SettingsView } from '../view/SettingsView';
import { EndView } from '../view/EndView';
import { COLOR_BG, COLOR_PRIMARY, COLOR_PRIMARY_SOFT, COLOR_SUB } from '../common/Theme';

// 单页容器：管理启动、页面切换、会话用量与设置同步
// 页面：setup（首次/离线）| home | collection | player | settings | end

@Entry
@Component
struct Index {
  @State ready: boolean = false;
  @State bootError: string = '';
  @State serverBase: string = '';
  @State deviceId: string = '';
  @State adminToken: string = '';
  @State deviceToken: string = '';
  @State collections: CollectionItem[] = [];
  @State episodes: EpisodeItem[] = [];
  @State settings: SettingsProfile = emptySettings();
  @State dailyUsedSec: number = 0;
  @State dailyLocked: boolean = false;
  @State remainDailySec: number = 0;
  @State page: string = 'home';
  @State collectionId: string = '';
  @State episodeId: string = '';
  @State endType: string = 'done';

  private usageQueue: Promise<void> = Promise.resolve();
  private win?: window.Window;
  private onSizeChange: (size: window.Size) => void = (size: window.Size): void => {
    AppStorage.setOrCreate('winWidth', size.width);
  };

  aboutToAppear(): void {
    this.watchWindow();
    this.boot();
  }

  aboutToDisappear(): void {
    if (this.win !== undefined) {
      this.win.off('windowSizeChange', this.onSizeChange);
    }
  }

  private async watchWindow(): Promise<void> {
    try {
      const ctx: common.UIAbilityContext = getContext(this) as common.UIAbilityContext;
      const win: window.Window = await window.getLastWindow(ctx);
      this.win = win;
      AppStorage.setOrCreate('winWidth', win.getWindowProperties().windowRect.width);
      win.on('windowSizeChange', this.onSizeChange);
    } catch (e) {
      // 某些预览环境不支持窗口监听时保持默认紧凑断点
    }
  }

  onPageShow(): void {
    if (this.ready && this.page === 'home') {
      this.refreshIfDayChanged();
    }
  }

  private todayKey(): string {
    const d: Date = new Date();
    const m: number = d.getMonth() + 1;
    const day: number = d.getDate();
    const ms: string = m < 10 ? '0' + m.toString() : m.toString();
    const ds: string = day < 10 ? '0' + day.toString() : day.toString();
    return d.getFullYear().toString() + '-' + ms + '-' + ds;
  }

  // ---------- 启动与刷新 ----------

  private async boot(): Promise<void> {
    const ctx: common.UIAbilityContext = getContext(this) as common.UIAbilityContext;
    await initPrefs(ctx);
    this.serverBase = getServerBase();
    this.deviceId = getDeviceId();
    this.adminToken = getAdminToken();
    this.deviceToken = getDeviceToken();
    await this.refresh();
  }

  private async refresh(): Promise<void> {
    try {
      const data: BootstrapData = await BabyApi.bootstrap(this.serverBase, this.deviceId, this.deviceToken);
      this.applyBootstrap(data);
      this.ready = true;
      this.bootError = '';
    } catch (e) {
      this.bootError = (e as Error).message;
      if (this.collections.length === 0) {
        this.ready = false;
      }
    }
  }

  private refreshIfDayChanged(): void {
    const dk: string = this.settings.dayKey;
    if (dk.length > 0 && dk !== this.todayKey()) {
      this.refresh();
    }
  }

  private applyBootstrap(data: BootstrapData): void {
    this.collections = data.collections;
    this.episodes = data.episodes;
    this.settings = data.settings;
    this.dailyUsedSec = data.settings.dailyUsedSec;
    this.dailyLocked = data.settings.dailyLocked;
    this.remainDailySec = data.settings.remainDailySec;
  }

  // ---------- 首次设置：保存服务端地址与生日 ----------

  private async completeSetup(base: string, birthday: string, key: string): Promise<string> {
    const prev: string = this.serverBase;
    setServerBase(base);
    this.serverBase = getServerBase();
    // 切换服务端地址后旧令牌失效
    this.adminToken = '';
    this.deviceToken = '';
    setAdminToken('');
    setDeviceToken('');
    try {
      const token: string = await BabyApi.login(this.serverBase, key);
      this.adminToken = token;
      setAdminToken(token);
      const patch: SettingsPatch = { birthday: birthday };
      await BabyApi.patchSettings(this.serverBase, this.deviceId, patch, this.adminToken, this.deviceToken);
      const data: BootstrapData = await BabyApi.bootstrap(this.serverBase, this.deviceId, this.deviceToken);
      this.applyBootstrap(data);
      this.ready = true;
      this.bootError = '';
      return '';
    } catch (e) {
      // 地址或授权密钥失败时回滚，避免卡在不可达的新地址上
      setServerBase(prev);
      this.serverBase = getServerBase();
      return (e as Error).message;
    }
  }

  // ---------- 后台设置 ----------

  private async login(key: string): Promise<string> {
    try {
      const token: string = await BabyApi.login(this.serverBase, key.trim());
      this.adminToken = token;
      setAdminToken(token);
      return '';
    } catch (e) {
      return (e as Error).message;
    }
  }

  private async verifyParentPin(pin: string): Promise<string> {
    const v: string = pin.trim();
    if (v.length < 6) {
      return '家长密码至少 6 位';
    }
    try {
      const token: string = await BabyApi.parentAuth(this.serverBase, 'verify', v);
      if (token.length === 0) {
        return '家长密码验证失败';
      }
      this.adminToken = token;
      setAdminToken(token);
      return '';
    } catch (e) {
      return (e as Error).message;
    }
  }

  private logoutParent(): void {
    this.adminToken = '';
    setAdminToken('');
  }

  private saveDeviceToken(token: string): string {
    const v: string = token.trim();
    if (v.length === 0) {
      return '设备凭证不能为空';
    }
    this.deviceToken = v;
    setDeviceToken(v);
    this.refresh();
    return '';
  }

  private async patchSettings(patch: SettingsPatch): Promise<string> {
    if (this.adminToken.length === 0) {
      return '请先输入家长密码或后台授权密钥';
    }
    try {
      const s: SettingsProfile = await BabyApi.patchSettings(
        this.serverBase, this.deviceId, patch, this.adminToken, this.deviceToken
      );
      this.settings = s;
      this.dailyUsedSec = s.dailyUsedSec;
      this.dailyLocked = s.dailyLocked;
      this.remainDailySec = s.remainDailySec;
      return '';
    } catch (e) {
      return (e as Error).message;
    }
  }

  private async changeBase(base: string): Promise<string> {
    const prev: string = this.serverBase;
    setServerBase(base);
    this.serverBase = getServerBase();
    this.adminToken = '';
    this.deviceToken = '';
    setAdminToken('');
    setDeviceToken('');
    try {
      const data: BootstrapData = await BabyApi.bootstrap(this.serverBase, this.deviceId, this.deviceToken);
      this.applyBootstrap(data);
      this.bootError = '';
      return '';
    } catch (e) {
      setServerBase(prev);
      this.serverBase = getServerBase();
      return (e as Error).message;
    }
  }

  // ---------- 会话用量 ----------

  private calcRemain(): number {
    const r: number = this.settings.dailyLimitSec - this.dailyUsedSec;
    return r > 0 ? r : 0;
  }

  private onUsage(sec: number): void {
    if (sec <= 0) {
      return;
    }
    this.dailyUsedSec += sec;
    this.remainDailySec = this.calcRemain();
    if (this.settings.dailyLimitSec > 0 && this.remainDailySec <= 0) {
      this.dailyLocked = true;
    }
    const dayKey: string = this.settings.dayKey;
    const base: string = this.serverBase;
    const dev: string = this.deviceId;
    // 串行上报，避免并发响应乱序
    this.usageQueue = this.usageQueue.then(async () => {
      try {
        const res: UsageResult = await BabyApi.reportUsage(base, dev, sec, dayKey, this.deviceToken);
        if (res.dailyLocked) {
          this.dailyLocked = true;
        }
      } catch (e) {
        // 网络抖动：保留本地计数，不中断播放
      }
    });
  }

  private onGateSync(usedSec: number, dailyLimitSec: number, onceLimitSec: number, locked: boolean): void {
    this.dailyUsedSec = usedSec;
    this.dailyLocked = locked;
    this.remainDailySec = dailyLimitSec > usedSec ? dailyLimitSec - usedSec : 0;
  }

  // ---------- 内容查找与跳转 ----------

  private findEpisode(id: string): EpisodeItem {
    for (let i = 0; i < this.episodes.length; i++) {
      if (this.episodes[i].id === id) {
        return this.episodes[i];
      }
    }
    return emptyEpisode();
  }

  private findCollection(id: string): CollectionItem {
    for (let i = 0; i < this.collections.length; i++) {
      if (this.collections[i].id === id) {
        return this.collections[i];
      }
    }
    return emptyCollection();
  }

  private currentEpisode(): EpisodeItem {
    return this.findEpisode(this.episodeId);
  }

  private currentCollection(): CollectionItem {
    return this.findCollection(this.collectionId);
  }

  private openCollection(id: string): void {
    if (this.dailyLocked || this.remainDailySec <= 0) {
      this.endType = 'daily';
      this.page = 'end';
      return;
    }
    this.collectionId = id;
    this.page = 'collection';
  }

  private openPlayer(eid: string): void {
    if (this.dailyLocked || this.remainDailySec <= 0) {
      this.endType = 'daily';
      this.page = 'end';
      return;
    }
    const ep: EpisodeItem = this.findEpisode(eid);
    if (ep.id.length === 0) {
      return;
    }
    this.collectionId = ep.collectionId;
    this.episodeId = eid;
    this.page = 'player';
  }

  private onPlayerEnd(type: string): void {
    this.endType = type;
    this.page = 'end';
  }

  private goHome(): void {
    this.page = 'home';
    // 回到首页时与服务端对齐一次今日用量
    this.refresh();
  }

  build() {
    Stack() {
      if (!this.ready && this.bootError.length === 0) {
        Column() {
          Text('👶').fontSize(44).textAlign(TextAlign.Center)
            .width(92).height(92).backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(46)
          LoadingProgress().width(36).height(36).color(COLOR_PRIMARY).margin({ top: 18 })
          Text('正在连接服务端…')
            .fontSize(16).fontWeight(FontWeight.SemiBold).fontColor(COLOR_SUB).margin({ top: 12 })
        }
        .width('100%').height('100%').justifyContent(FlexAlign.Center)
      } else if (!this.ready || this.settings.birthday.length === 0) {
        SetupView({
          initialBase: this.serverBase,
          offline: this.bootError,
          onSubmit: (base: string, birthday: string, key: string): Promise<string> => {
            return this.completeSetup(base, birthday, key);
          }
        })
      } else if (this.page === 'settings') {
        SettingsView({
          settings: this.settings,
          serverBase: this.serverBase,
          deviceId: this.deviceId,
          dailyUsedSec: this.dailyUsedSec,
          hasAdminToken: this.adminToken.length > 0,
          hasDeviceToken: this.deviceToken.length > 0,
          onUnlock: (key: string): Promise<string> => {
            return this.login(key);
          },
          onUnlockPin: (pin: string): Promise<string> => {
            return this.verifyParentPin(pin);
          },
          onLock: (): void => {
            this.logoutParent();
          },
          onSaveDeviceToken: (token: string): string => {
            return this.saveDeviceToken(token);
          },
          onPatch: (patch: SettingsPatch): Promise<string> => {
            return this.patchSettings(patch);
          },
          onChangeBase: (base: string): Promise<string> => {
            return this.changeBase(base);
          },
          onBack: (): void => {
            this.page = 'home';
          }
        })
      } else if (this.page === 'collection') {
        CollectionView({
          serverBase: this.serverBase,
          collection: this.currentCollection(),
          allEpisodes: this.episodes,
          settings: this.settings,
          dailyLocked: this.dailyLocked,
          remainDailySec: this.remainDailySec,
          onBack: (): void => {
            this.page = 'home';
          },
          onPlay: (eid: string): void => {
            this.openPlayer(eid);
          },
          onEnd: (type: string): void => {
            this.endType = type;
            this.page = 'end';
          }
        })
      } else if (this.page === 'player') {
        PlayerView({
          episode: this.currentEpisode(),
          collection: this.currentCollection(),
          allEpisodes: this.episodes,
          settings: this.settings,
          serverBase: this.serverBase,
          deviceId: this.deviceId,
          deviceToken: this.deviceToken,
          onUsage: (sec: number): void => {
            this.onUsage(sec);
          },
          onGateSync: (usedSec: number, dailyLimitSec: number, onceLimitSec: number, locked: boolean): void => {
            this.onGateSync(usedSec, dailyLimitSec, onceLimitSec, locked);
          },
          onBack: (): void => {
            this.page = 'collection';
          },
          onSwitch: (eid: string): void => {
            this.openPlayer(eid);
          },
          onEnd: (type: string): void => {
            this.onPlayerEnd(type);
          }
        })
      } else if (this.page === 'end') {
        EndView({
          endType: this.endType,
          dailyUsedSec: this.dailyUsedSec,
          remainDailySec: this.remainDailySec,
          onHome: (): void => {
            this.goHome();
          }
        })
      } else {
        HomeView({
          serverBase: this.serverBase,
          collections: this.collections,
          episodes: this.episodes,
          settings: this.settings,
          dailyUsedSec: this.dailyUsedSec,
          dailyLocked: this.dailyLocked,
          remainDailySec: this.remainDailySec,
          onOpenSettings: (): void => {
            this.page = 'settings';
          },
          onOpenCollection: (cid: string): void => {
            this.openCollection(cid);
          },
          onRefresh: (): void => {
            this.refresh();
          },
          onEnd: (type: string): void => {
            this.endType = type;
            this.page = 'end';
          }
        })
      }
    }
    .width('100%').height('100%').backgroundColor(COLOR_BG)
  }
}
