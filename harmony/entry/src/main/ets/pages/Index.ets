import { common, Want, bundleManager, wantConstant } from '@kit.AbilityKit';
import { display, window } from '@kit.ArkUI';
import { BusinessError, request } from '@kit.BasicServicesKit';
import { fileIo, fileUri, hash } from '@kit.CoreFileKit';
import {
  AppLatestRelease,
  AppUpdateInfo,
  BootstrapData,
  CollectionItem,
  EpisodeItem,
  SettingsPatch,
  SettingsProfile,
  ProgressSyncItem,
  UsageResult,
  emptyCollection,
  emptyEpisode,
  emptySettings
} from '../common/Models';
import { BabyApi } from '../common/Api';
import { EpisodeRange, episodeRangeIndex, episodeRanges, visibleEpisode } from '../common/Core';
import {
  collectionResume, entriesForSync, lastPlayedEpisode, mergeRemoteProgress,
  progressRevision, registerProgressSync, ResumeTarget
} from '../common/WatchProgress';
import {
  getActiveRange,
  getAdminToken,
  getParentToken,
  getServerBase,
  initPrefs,
  setActiveRange,
  setAdminToken,
  setParentToken,
  setServerBase
} from '../common/Prefs';
import { SetupView } from '../view/SetupView';
import { HomeView } from '../view/HomeView';
import { CategoriesView, CategoryView, FavoritesView } from '../view/BrowseView';
import { CollectionView } from '../view/CollectionView';
import { PlayerView } from '../view/PlayerView';
import { SettingsView } from '../view/SettingsView';
import { EndView } from '../view/EndView';
import { UpdateView } from '../view/UpdateView';
import { ParentPinView } from '../view/ParentPinView';
import { KpBrand, KpRoot } from '../view/KpUi';
import { KP_CORAL, KP_INK_SOFT } from '../common/Theme';
import {
  COLOR_BG, COLOR_PRIMARY, COLOR_PRIMARY_SOFT, COLOR_SUB,
  K3_SKY_MID
} from '../common/Theme';

// 单页容器：管理启动、页面切换、会话用量与设置同步
// 页面：setup（首次/离线）| home | categories | category | favorites | collection | player | parent | settings | end

@Entry
@Component
struct Index {
  @StorageProp('winWidth') winWidth: number = 360;
  @StorageProp('winHeight') winHeight: number = 640;
  @State ready: boolean = false;
  @State bootError: string = '';
  @State serverBase: string = '';
  @State adminToken: string = '';
  @State parentToken: string = '';
  @State parentPinConfigured: boolean = true;
  @State collections: CollectionItem[] = [];
  @State episodes: EpisodeItem[] = [];
  @State settings: SettingsProfile = emptySettings();
  @State dailyUsedSec: number = 0;
  @State dailyLocked: boolean = false;
  @State remainDailySec: number = 0;
  @Watch('onPageChanged') @State page: string = 'home';
  @State collectionId: string = '';
  @State categoryId: string = '';
  @State episodeId: string = '';
  @State endType: string = 'done';
  @State activeRange: number = 0;
  @State favorites: string[] = [];
  @State progressRevision: number = 0;

  // 在线更新状态
  @State updateInfo: AppUpdateInfo | null = null;
  @State updateDownloading: boolean = false;
  @State updateProgress: number = 0;
  @State updateError: string = '';
  @State updateStatus: string = '';
  @State updateTip: string = '';
  private updateChecked: boolean = false;

  private usageQueue: Promise<void> = Promise.resolve();
  private syncingProgress: boolean = false;
  private win?: window.Window;
  private sizeListener: (size: window.Size) => void = (size: window.Size): void => {
    AppStorage.setOrCreate('winWidth', px2vp(size.width));
    AppStorage.setOrCreate('winHeight', px2vp(size.height));
  };

  aboutToAppear(): void {
    this.watchWindow();
    this.boot();
  }

  aboutToDisappear(): void {
    if (this.win !== undefined) {
      this.win.off('windowSizeChange', this.sizeListener);
    }
  }

  private async watchWindow(): Promise<void> {
    try {
      const ctx: common.UIAbilityContext = getContext(this) as common.UIAbilityContext;
      const win: window.Window = await window.getLastWindow(ctx);
      this.win = win;
      const rect: window.Rect = win.getWindowProperties().windowRect;
      AppStorage.setOrCreate('winWidth', px2vp(rect.width));
      AppStorage.setOrCreate('winHeight', px2vp(rect.height));
      win.on('windowSizeChange', this.sizeListener);
    } catch (e) {
      // 某些预览环境不支持窗口监听时保持默认紧凑断点
    }
  }

  onPageShow(): void {
    if (this.ready && this.page === 'home') {
      void this.syncProgress();
      this.refreshIfDayChanged();
    }
    if (this.page === 'player') {
      void this.setImmersive(true);
    }
    // 回到前台允许再次静默检查，避免首次启动网络失败后永久不再检查
    this.updateChecked = false;
    void this.checkUpdate();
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
    void this.setImmersive(false);
    this.serverBase = getServerBase();
    this.adminToken = getAdminToken();
    this.parentToken = getParentToken();
    registerProgressSync((): void => {
      this.progressRevision += 1;
      void this.syncProgress();
    });
    await this.refresh();
  }

  private async refresh(): Promise<void> {
    try {
      const data: BootstrapData = await BabyApi.bootstrap(this.serverBase);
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
    mergeRemoteProgress(data.progress);
    this.progressRevision = progressRevision();
    if (data.favorites !== undefined) {
      this.favorites = data.favorites;
    }
    this.checkUpdate();
  }

  /** 本机进度变更后同步云端，并以 updatedAt 合并其他终端记录 */
  private async syncProgress(): Promise<void> {
    if (this.syncingProgress || this.serverBase.length === 0) {
      return;
    }
    const entries: ProgressSyncItem[] = entriesForSync();
    if (entries.length === 0) {
      return;
    }
    this.syncingProgress = true;
    try {
      const res = await BabyApi.syncProgress(this.serverBase, entries);
      mergeRemoteProgress(res.progress);
      this.progressRevision = progressRevision();
    } catch (e) {
      // 网络抖动时保留本机记录，下次播放或回到首页再同步
    } finally {
      this.syncingProgress = false;
    }
  }

  private async toggleFavorite(cid: string): Promise<void> {
    if (cid.length === 0) {
      return;
    }
    const favorited: boolean = this.favorites.indexOf(cid) < 0;
    this.favorites = favorited
      ? [...this.favorites, cid]
      : this.favorites.filter((x: string) => x !== cid);
    try {
      const res = await BabyApi.setFavorite(this.serverBase, cid, favorited);
      this.favorites = res.favorites;
    } catch (e) {
      this.favorites = favorited
        ? this.favorites.filter((x: string) => x !== cid)
        : [...this.favorites, cid];
    }
  }

  // ---------- 在线更新 ----------

  private currentVersionCode(): number {
    try {
      const info = bundleManager.getBundleInfoForSelfSync(
        bundleManager.BundleFlag.GET_BUNDLE_INFO_WITH_APPLICATION
      );
      return info.versionCode;
    } catch (e) {
      return 0;
    }
  }

  private currentVersionName(): string {
    try {
      const info = bundleManager.getBundleInfoForSelfSync(
        bundleManager.BundleFlag.GET_BUNDLE_INFO_WITH_APPLICATION
      );
      return info.versionName;
    } catch (e) {
      return '';
    }
  }

  private async checkUpdate(manual: boolean = false): Promise<void> {
    if (!manual && this.updateChecked) {
      return;
    }
    this.updateChecked = true;
    const base: string = this.serverBase;
    if (base.length === 0) {
      if (manual) {
        this.updateTip = '请先设置服务端地址后再检查更新';
      }
      return;
    }
    if (manual) {
      this.updateTip = '正在检查更新…';
    }
    try {
      const res: AppUpdateInfo = await BabyApi.checkUpdate(base, 'harmony', this.currentVersionCode());
      if (res.hasUpdate && res.latest !== null && res.latest.downloadUrl.length > 0) {
        this.updateProgress = 0;
        this.updateError = '';
        this.updateStatus = '';
        this.updateTip = '发现新版本 v' + res.latest.versionName;
        this.updateInfo = res;
      } else if (manual) {
        this.updateTip = '当前已是最新版本';
      }
    } catch (e) {
      if (manual) {
        this.updateTip = '检查更新失败，请检查网络或服务端地址';
      }
    }
  }

  private latestRelease(): AppLatestRelease | null {
    const info = this.updateInfo;
    if (info === null) {
      return null;
    }
    return info.latest;
  }

  private updHasDialog(): boolean {
    return this.updateInfo !== null && this.latestRelease() !== null;
  }

  private updVersionName(): string {
    const l = this.latestRelease();
    return l === null ? '' : l.versionName;
  }

  private updVersionCode(): number {
    const l = this.latestRelease();
    return l === null ? 0 : l.versionCode;
  }

  private updNotes(): string {
    const l = this.latestRelease();
    return l === null ? '' : l.notes;
  }

  private updSizeText(): string {
    const l = this.latestRelease();
    if (l === null || l.size <= 0) {
      return '';
    }
    return (l.size / 1024 / 1024).toFixed(1) + ' MB';
  }

  private updForceUpdate(): boolean {
    const info = this.updateInfo;
    return info !== null && info.forceUpdate;
  }

  private updHasStore(): boolean {
    const l = this.latestRelease();
    return l !== null && l.storeUrl.length > 0;
  }

  private resolveUrl(path: string): string {
    if (path.startsWith('http://') || path.startsWith('https://')) {
      return path;
    }
    const base: string = this.serverBase.replace(/\/+$/, '');
    return base + (path.startsWith('/') ? path : '/' + path);
  }

  private dismissUpdate(): void {
    if (this.updateInfo !== null && !this.updateInfo.forceUpdate && !this.updateDownloading) {
      this.updateInfo = null;
      this.updateProgress = 0;
      this.updateError = '';
      this.updateStatus = '';
    }
  }

  private onUpdatePrimary(): void {
    const l = this.latestRelease();
    if (l === null || this.updateDownloading) {
      return;
    }
    if (l.storeUrl.length > 0) {
      this.openStore(l.storeUrl);
      return;
    }
    this.downloadAndInstall();
  }

  private openStore(url: string): void {
    const ctx: common.UIAbilityContext = getContext(this) as common.UIAbilityContext;
    const want: Want = { uri: url };
    ctx.startAbility(want).then(() => {
      this.updateError = '';
      this.updateStatus = '已打开应用市场，请在其中完成更新';
    }).catch((err: BusinessError) => {
      this.updateError = '无法打开应用市场链接，请尝试直接下载安装包更新';
    });
  }

  private async downloadAndInstall(): Promise<void> {
    const l = this.latestRelease();
    if (l === null || this.updateDownloading) {
      return;
    }
    const ctx: common.UIAbilityContext = getContext(this) as common.UIAbilityContext;
    const dir: string = ctx.filesDir + '/updates';
    const filePath: string = dir + '/babyvideo-' + l.versionCode.toString() + '.hap';
    this.updateDownloading = true;
    this.updateProgress = 0;
    this.updateError = '';
    this.updateStatus = '';
    try {
      if (!fileIo.accessSync(dir)) {
        fileIo.mkdirSync(dir, true);
      }
      if (fileIo.accessSync(filePath)) {
        fileIo.unlinkSync(filePath);
      }
      const config: request.DownloadConfig = {
        url: this.resolveUrl(l.downloadUrl),
        filePath: filePath,
        title: '宝宝动画新版本 ' + l.versionName,
        description: '正在下载更新安装包',
        enableMetered: true,
        enableRoaming: true
      };
      const task: request.DownloadTask = await request.downloadFile(ctx, config);
      const finished: boolean = await new Promise<boolean>((resolve: (ok: boolean) => void) => {
        task.on('progress', (receivedSize: number, totalSize: number) => {
          if (totalSize > 0) {
            const p: number = Math.floor(receivedSize * 100 / totalSize);
            this.updateProgress = p > 100 ? 100 : p;
          }
        });
        task.on('complete', () => {
          this.updateProgress = 100;
          resolve(true);
        });
        task.on('fail', (err: number) => {
          resolve(false);
        });
      });
      if (!finished) {
        this.updateError = '下载失败，请检查网络后重试';
        return;
      }
      if (l.sha256.length > 0) {
        const digest: string = await hash.hash(filePath, 'sha256');
        if (digest.toLowerCase() !== l.sha256.toLowerCase()) {
          this.updateError = '安装包校验失败，请重试';
          return;
        }
      }
      this.updateProgress = 100;
      await this.installPackage(filePath);
    } catch (e) {
      const err = e as Error;
      this.updateError = err.message !== undefined && err.message.length > 0 ? err.message : '更新失败，请稍后重试';
    } finally {
      this.updateDownloading = false;
    }
  }

  /** 尝试拉起系统安装器；受系统安全策略限制失败时给出明确提示 */
  private async installPackage(path: string): Promise<void> {
    const ctx: common.UIAbilityContext = getContext(this) as common.UIAbilityContext;
    try {
      const uri: string = fileUri.getUriFromPath(path);
      const want: Want = {
        action: 'ohos.want.action.viewData',
        uri: uri,
        type: 'application/vnd.harmony.hap',
        flags: wantConstant.Flags.FLAG_AUTH_READ_URI_PERMISSION
      };
      await ctx.startAbility(want);
      this.updateStatus = '安装包已下载完成，已拉起系统安装界面，请按提示完成更新';
    } catch (e) {
      this.updateStatus = '安装包已下载完成。受鸿蒙系统安全策略限制，如未自动进入安装界面，请通过应用市场或管理员提供的安装方式完成更新。';
    }
  }

  // ---------- 首发设置：只需填写宝宝生日，无需服务端地址与授权密钥 ----------

  private async completeSetup(birthday: string): Promise<string> {
    try {
      await BabyApi.firstTimeSetup(this.serverBase, birthday);
      const data: BootstrapData = await BabyApi.bootstrap(this.serverBase);
      this.applyBootstrap(data);
      this.ready = true;
      this.bootError = '';
      return '';
    } catch (e) {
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

  private async refreshParentGate(): Promise<void> {
    try {
      const st = await BabyApi.parentAuthStatus(this.serverBase, this.parentToken);
      this.parentPinConfigured = st.configured;
      if (!st.authenticated && this.parentToken.length > 0) {
        this.parentToken = '';
        setParentToken('');
      }
    } catch (e) {
      // 网络抖动时保留本地解锁状态，避免误锁
    }
  }

  private saveParentToken(token: string): void {
    this.parentToken = token;
    this.parentPinConfigured = true;
    setParentToken(token);
  }

  private async setupParentPin(pin: string): Promise<string> {
    const v: string = pin.trim();
    if (v.length < 6) {
      return '访问密码至少 6 位';
    }
    try {
      const token: string = await BabyApi.parentAuth(this.serverBase, 'setup', v);
      if (token.length === 0) {
        return '访问密码设置失败';
      }
      this.saveParentToken(token);
      return '';
    } catch (e) {
      return (e as Error).message;
    }
  }

  private async verifyParentPin(pin: string): Promise<string> {
    const v: string = pin.trim();
    if (v.length < 6) {
      return '访问密码至少 6 位';
    }
    try {
      const token: string = await BabyApi.parentAuth(this.serverBase, 'verify', v);
      if (token.length === 0) {
        return '访问密码验证失败';
      }
      this.saveParentToken(token);
      return '';
    } catch (e) {
      return (e as Error).message;
    }
  }

  private async changeParentPin(pin: string, newPin: string): Promise<string> {
    const next: string = newPin.trim();
    if (next.length < 6) {
      return '新访问密码至少 6 位';
    }
    try {
      const token: string = await BabyApi.parentAuth(this.serverBase, 'change', pin.trim(), next);
      if (token.length === 0) {
        return '访问密码修改失败';
      }
      this.saveParentToken(token);
      return '';
    } catch (e) {
      return (e as Error).message;
    }
  }

  private async recoverParentPin(adminKey: string, newPin: string): Promise<string> {
    const next: string = newPin.trim();
    if (adminKey.trim().length === 0) {
      return '请输入后台授权密钥';
    }
    if (next.length < 6) {
      return '新访问密码至少 6 位';
    }
    try {
      const token: string = await BabyApi.parentAuth(this.serverBase, 'change', '', next, adminKey.trim());
      if (token.length === 0) {
        return '访问密码重设失败';
      }
      this.saveParentToken(token);
      return '';
    } catch (e) {
      return (e as Error).message;
    }
  }

  private logoutParent(): void {
    this.parentToken = '';
    setParentToken('');
  }

  // 家长入口每次进入都必须重新输入访问密码，不沿用上次解锁状态
  private openParentGate(): void {
    this.logoutParent();
    this.page = 'parent';
  }

  private async patchSettings(patch: SettingsPatch): Promise<string> {
    if (this.adminToken.length === 0) {
      return '请先输入后台授权密钥';
    }
    try {
      const s: SettingsProfile = await BabyApi.patchSettings(
        this.serverBase, patch, this.adminToken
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
    const prevAdmin: string = this.adminToken;
    const prevParent: string = this.parentToken;
    setServerBase(base);
    this.serverBase = getServerBase();
    this.adminToken = '';
    this.parentToken = '';
    setAdminToken('');
    setParentToken('');
    try {
      const data: BootstrapData = await BabyApi.bootstrap(this.serverBase);
      this.applyBootstrap(data);
      this.bootError = '';
      return '';
    } catch (e) {
      setServerBase(prev);
      this.serverBase = getServerBase();
      this.adminToken = prevAdmin;
      this.parentToken = prevParent;
      setAdminToken(prevAdmin);
      setParentToken(prevParent);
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
    // 串行上报，避免并发响应乱序
    this.usageQueue = this.usageQueue.then(async () => {
      try {
        const res: UsageResult = await BabyApi.reportUsage(base, sec, dayKey);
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

  // 平板设备（屏幕短边 ≥ 600vp）：非播放页也跟随设备自动旋转，横屏使用宽屏舞台
  private isTabletDevice(): boolean {
    try {
      const d: display.Display = display.getDefaultDisplaySync();
      const smallestVp: number = Math.min(d.width, d.height) / d.densityPixels;
      return smallestVp >= 600;
    } catch (e) {
      return false;
    }
  }

  // 播放页开启手持感应横竖屏 + 沉浸全屏；平板其余页面也自动旋转；手机其余页面固定竖屏并恢复系统栏
  private async setImmersive(enable: boolean): Promise<void> {
    try {
      if (this.win === undefined) {
        const ctx: common.UIAbilityContext = getContext(this) as common.UIAbilityContext;
        this.win = await window.getLastWindow(ctx);
      }
      if (enable || this.isTabletDevice()) {
        await this.win.setPreferredOrientation(window.Orientation.AUTO_ROTATION);
      } else {
        await this.win.setPreferredOrientation(window.Orientation.PORTRAIT);
      }
      await this.win.setWindowLayoutFullScreen(enable);
      const bars: Array<'status' | 'navigation'> = enable ? [] : ['status', 'navigation'];
      await this.win.setWindowSystemBarEnable(bars);
    } catch (e) {
      // 预览环境不支持窗口方向/系统栏控制时保持默认布局
    }
  }

  private onPageChanged(): void {
    void this.setImmersive(this.page === 'player');
  }

  private openCollection(id: string): void {
    if (this.dailyLocked || this.remainDailySec <= 0) {
      this.endType = 'daily';
      this.page = 'end';
      return;
    }
    this.collectionId = id;
    this.activeRange = this.initialRangeOf(id, this.currentCollection());
    this.page = 'collection';
  }

  /** 分段初始定位：手动选过则恢复；否则按上次播放的续播分集定位，无记录则「全部」 */
  private initialRangeOf(id: string, c: CollectionItem): number {
    const saved: number | null = getActiveRange(id);
    if (saved !== null) {
      return saved;
    }
    const eps: EpisodeItem[] = [];
    for (let i: number = 0; i < this.episodes.length; i++) {
      if (this.episodes[i].collectionId === id) {
        eps.push(this.episodes[i]);
      }
    }
    eps.sort((a: EpisodeItem, b: EpisodeItem) => a.no - b.no);
    if (lastPlayedEpisode(id, eps) === null) {
      return 0;
    }
    const visible: EpisodeItem[] = [];
    for (let i: number = 0; i < eps.length; i++) {
      if (visibleEpisode(eps[i], c, this.settings.age, this.settings.zone,
        this.settings.paceOnly, this.settings.blockExternalLinks === true)) {
        visible.push(eps[i]);
      }
    }
    const r: ResumeTarget | null = collectionResume(id, visible);
    if (r === null) {
      return 0;
    }
    let ep: EpisodeItem | null = null;
    for (let i: number = 0; i < visible.length; i++) {
      if (visible[i].id === r.episodeId) {
        ep = visible[i];
        break;
      }
    }
    if (ep === null) {
      return 0;
    }
    const ranges: EpisodeRange<EpisodeItem>[] = episodeRanges<EpisodeItem>(eps, (e: EpisodeItem) => e.no);
    const idx: number = episodeRangeIndex(ranges, ep.no);
    return idx >= 0 ? idx + 1 : 0;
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
    // 回到首页时同步本机进度并与服务端对齐今日用量
    void this.syncProgress();
    this.refresh();
  }

  @Builder
  LoadingBody(compact: boolean) {
    Column() {
      KpBrand({ compact: compact })
      Stack({ alignContent: Alignment.Center }) {
        Image($r('app.media.kid_bunny'))
          .width('100%')
          .height('100%')
          .objectFit(ImageFit.Cover)
      }
      .width(compact ? 84 : 128)
      .height(compact ? 84 : 128)
      .borderRadius(compact ? 28 : 42)
      .backgroundColor('#FFFDF7')
      .clip(true)
      .margin({ top: compact ? 18 : 26 })
      LoadingProgress()
        .width(compact ? 30 : 40)
        .height(compact ? 30 : 40)
        .color(KP_CORAL)
        .margin({ top: compact ? 16 : 24 })
      Text('正在准备今天的故事…')
        .fontSize(compact ? 14 : 21)
        .fontWeight(700)
        .fontColor(KP_INK_SOFT)
        .margin({ top: compact ? 10 : 14 })
    }
    .width('100%')
    .height('100%')
    .justifyContent(FlexAlign.Center)
    .alignItems(HorizontalAlign.Center)
    .linearGradient({
      angle: 180,
      colors: [['#B8E7FC', 0.0], ['#DDF4FF', 0.34], ['#FFF4E2', 1.0]]
    })
  }

  build() {
    Stack() {
      if (!this.ready && this.bootError.length === 0) {
        KpRoot() {
          if (this.winWidth < 600 && this.winHeight > this.winWidth) {
            this.LoadingBody(true)
          } else {
            this.LoadingBody(false)
          }
        }
      } else if (!this.ready || !this.settings.birthdaySet) {
        SetupView({
          offline: this.bootError,
          onSubmit: (birthday: string): Promise<string> => {
            return this.completeSetup(birthday);
          },
          onRetry: (): void => {
            this.refresh();
          }
        })
      } else if (this.page === 'settings') {
        SettingsView({
          settings: this.settings,
          serverBase: this.serverBase,
          dailyUsedSec: this.dailyUsedSec,
          hasAdminToken: this.adminToken.length > 0,
          hasParentToken: this.parentToken.length > 0,
          parentPinConfigured: this.parentPinConfigured,
          onRefreshGate: (): Promise<void> => {
            return this.refreshParentGate();
          },
          onUnlock: (key: string): Promise<string> => {
            return this.login(key);
          },
          onSetupPin: (pin: string): Promise<string> => {
            return this.setupParentPin(pin);
          },
          onUnlockPin: (pin: string): Promise<string> => {
            return this.verifyParentPin(pin);
          },
          onChangePin: (pin: string, newPin: string): Promise<string> => {
            return this.changeParentPin(pin, newPin);
          },
          onRecoverPin: (adminKey: string, newPin: string): Promise<string> => {
            return this.recoverParentPin(adminKey, newPin);
          },
          onLock: (): void => {
            this.logoutParent();
          },
          onPatch: (patch: SettingsPatch): Promise<string> => {
            return this.patchSettings(patch);
          },
          onChangeBase: (base: string): Promise<string> => {
            return this.changeBase(base);
          },
          versionName: this.currentVersionName(),
          updateTip: this.updateTip,
          collections: this.collections,
          episodes: this.episodes,
          onOpenCollection: (cid: string): void => {
            this.openCollection(cid);
          },
          onOpenBirthday: (): void => {
            this.page = 'birthday';
          },
          onCheckUpdate: (): void => {
            void this.checkUpdate(true);
          },
          onBack: (): void => {
            this.page = 'home';
          }
        })
      } else if (this.page === 'birthday') {
        SetupView({
          offline: '',
          editing: true,
          homeEnabled: true,
          initialBirthday: this.settings.birthday,
          onSubmit: (birthday: string): Promise<string> => {
            return this.patchSettings({ birthday: birthday });
          },
          onRetry: (): void => {},
          onSaved: (): void => {
            this.page = 'settings';
          },
          onHome: (): void => {
            this.page = 'home';
          }
        })
      } else if (this.page === 'categories') {
        CategoriesView({
          onBack: (): void => {
            this.page = 'home';
          },
          onOpenCategory: (id: string): void => {
            this.categoryId = id;
            this.page = 'category';
          },
          onOpenFavorites: (): void => {
            this.page = 'favorites';
          },
          onOpenParent: (): void => {
            this.openParentGate();
          }
        })
      } else if (this.page === 'category') {
        CategoryView({
          serverBase: this.serverBase,
          categoryId: this.categoryId,
          collections: this.collections,
          episodes: this.episodes,
          settings: this.settings,
          dailyLocked: this.dailyLocked,
          remainDailySec: this.remainDailySec,
          progressRevision: this.progressRevision,
          onBack: (): void => {
            this.page = 'home';
          },
          onOpenCollection: (cid: string): void => {
            this.openCollection(cid);
          },
          onEnd: (type: string): void => {
            this.endType = type;
            this.page = 'end';
          },
          onOpenParent: (): void => {
            this.openParentGate();
          }
        })
      } else if (this.page === 'favorites') {
        FavoritesView({
          serverBase: this.serverBase,
          collections: this.collections,
          episodes: this.episodes,
          settings: this.settings,
          favorites: this.favorites,
          dailyLocked: this.dailyLocked,
          progressRevision: this.progressRevision,
          onBack: (): void => {
            this.page = 'home';
          },
          onOpenCollection: (cid: string): void => {
            this.openCollection(cid);
          },
          onEnd: (type: string): void => {
            this.endType = type;
            this.page = 'end';
          },
          onOpenParent: (): void => {
            this.openParentGate();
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
          activeRange: this.activeRange,
          favorites: this.favorites,
          progressRevision: this.progressRevision,
          onSelectRange: (idx: number): void => {
            this.activeRange = idx;
            setActiveRange(this.collectionId, idx);
          },
          onToggleFavorite: (cid: string): void => {
            void this.toggleFavorite(cid);
          },
          onBack: (): void => {
            this.page = 'home';
          },
          onPlay: (eid: string): void => {
            this.openPlayer(eid);
          },
          onEnd: (type: string): void => {
            this.endType = type;
            this.page = 'end';
          },
          onOpenParent: (): void => {
            this.openParentGate();
          }
        })
      } else if (this.page === 'parent') {
        ParentPinView({
          parentPinConfigured: this.parentPinConfigured,
          hasParentToken: this.parentToken.length > 0,
          onBack: (): void => {
            this.page = 'home';
          },
          onEnterSettings: (): void => {
            this.page = 'settings';
          },
          onRefreshGate: (): Promise<number> => {
            return this.refreshParentGate().then((): number => {
              if (!this.parentPinConfigured) {
                return 0;
              }
              return this.parentToken.length > 0 ? 2 : 1;
            });
          },
          onVerifyPin: (pin: string): Promise<string> => {
            return this.verifyParentPin(pin);
          },
          onRecoverPin: (adminKey: string, newPin: string): Promise<string> => {
            return this.recoverParentPin(adminKey, newPin);
          }
        })
      } else if (this.page === 'player') {
        PlayerView({
          episodeId: this.episodeId,
          episode: this.currentEpisode(),
          collection: this.currentCollection(),
          allEpisodes: this.episodes,
          settings: this.settings,
          serverBase: this.serverBase,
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
          onceLimitSec: this.settings.onceLimitSec,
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
          favorites: this.favorites,
          progressRevision: this.progressRevision,
          onOpenParent: (): void => {
            this.openParentGate();
          },
          onOpenCategory: (id: string): void => {
            this.categoryId = id;
            this.page = 'category';
          },
          onOpenFavorites: (): void => {
            this.page = 'favorites';
          },
          onOpenPlayer: (eid: string): void => {
            this.openPlayer(eid);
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

      if (this.updHasDialog()) {
        UpdateView({
          versionName: this.updVersionName(),
          versionCode: this.updVersionCode(),
          notes: this.updNotes(),
          sizeText: this.updSizeText(),
          forceUpdate: this.updForceUpdate(),
          hasStore: this.updHasStore(),
          downloading: this.updateDownloading,
          progress: this.updateProgress,
          errorMsg: this.updateError,
          statusMsg: this.updateStatus,
          onUpdate: (): void => {
            this.onUpdatePrimary();
          },
          onDownload: (): void => {
            this.downloadAndInstall();
          },
          onDismiss: (): void => {
            this.dismissUpdate();
          }
        })
      }
    }
    .width('100%').height('100%').backgroundColor(K3_SKY_MID)
  }
}
