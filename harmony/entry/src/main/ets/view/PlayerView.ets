import webview from '@ohos.web.webview';
import {
  CollectionItem, EpisodeItem, GateContext, GateData, PlaybackManifest,
  PlaybackQuality, PLAYBACK_SPEEDS, SettingsProfile, emptySettings
} from '../common/Models';
import {
  fmtClock, fmtMinutesCn, isStreamable, isBlockedExternalEmbed,
  episodeRanges, episodeRangeIndex, EpisodeRange
} from '../common/Core';
import { ApiError, BabyApi } from '../common/Api';
import {
  getAutoNext,
  getWatchProgress,
  isProgressCompleted,
  nextPlayableEpisode,
  prevPlayableEpisode,
  RESUME_MIN_SEC,
  saveWatchProgress,
  setAutoNext
} from '../common/WatchProgress';
import {
  getPlayerQuality, setPlayerQuality, getPlayerSpeed, setPlayerSpeed
} from '../common/Prefs';
import {
  COLOR_CARD,
  COLOR_DARK_STAGE,
  COLOR_INK,
  COLOR_LINE,
  COLOR_MUTED,
  COLOR_PRIMARY,
  COLOR_PRIMARY_DEEP,
  COLOR_PRIMARY_SOFT,
  COLOR_SUB
} from '../common/Theme';

// ============================================================
// 播放页：
// 1) 进入先调用 /api/gate/evaluate 做权威判定（Allow / DailyLock / OnceLimit / NotVisible）
// 2) 已上传视频（/api/media/ 或 http(s)）走 Video 组件真实播放，演示数据走封面动效模拟
// 3) 只统计真实播放推进的时间（暂停/缓冲/跳转不计），实时回调 onUsage 上报
// 4) 拖动进度 / 本地断点续播 / 自动下一集；每日与单次到点始终优先
// 界面按《3～5 岁儿童视频 APP 统一设计规范》重构，与 Web、Android 端保持一致
// ============================================================

interface VideoTimeEvent {
  time: number;
}

interface PreparedTimeEvent {
  duration: number;
}

const EMBED_DESKTOP_UA: string =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

@Component
export struct PlayerView {
  @Prop @Watch('onEpisodeIdChanged') episodeId: string = '';
  @Prop episode: EpisodeItem = {
    id: '', collectionId: '', no: 1, title: '', duration: 0, pace: '慢', file: '', source: '', playable: false
  };
  @Prop collection: CollectionItem = {
    id: '', title: '', desc: '', cat: [], zones: [], minAge: 0, maxAge: 0, pace: '慢',
    orientation: 'landscape', cover: '', emoji: '🎬', from: '#FFF4D6', to: '#D3E8FF', source: '', playable: false
  };
  @Prop allEpisodes: EpisodeItem[] = [];
  @Prop settings: SettingsProfile = emptySettings();
  @Prop serverBase: string = '';
  onUsage: (sec: number) => void = () => {};
  onGateSync: (usedSec: number, dailyLimitSec: number, onceLimitSec: number, dailyLocked: boolean) => void = () => {};
  onBack: () => void = () => {};
  onSwitch: (eid: string) => void = () => {};
  onEnd: (type: string) => void = () => {};

  @State gate: string = 'checking'; // checking | allow | invisible | failed | blocked
  @State gateError: string = '';
  @State gateReason: string = 'daily';
  @State playing: boolean = true;
  @State progressSec: number = 0;
  @State mediaReady: boolean = false;
  @State mediaError: string = '';
  @State videoSrc: string = '';
  @State directFallback: boolean = false;
  @State embedFallback: boolean = false;
  @State localDailyUsed: number = 0;
  @State localSessionUsed: number = 0;
  @State dailyLimitSec: number = 0;
  @State onceLimitSec: number = 0;
  @State showEpisodes: boolean = false;
  @State sheetRange: number = 0;
  @State autoNext: boolean = true;
  @State seeking: boolean = false;
  @State resumeHint: string = '';
  @State mediaDurationSec: number = 0;
  @State controlsVisible: boolean = true;
  @State embedPosterStage: number = 0;
  @State manifest: PlaybackManifest | null = null;
  @State qualityId: string = 'auto';
  @State speed: number = 1;
  @State showMore: boolean = false;
  @State moreExpanded: string = '';

  private hideTimerId: number = -1;
  private timerId: number = -1;
  private hintTimerId: number = -1;
  private lastPos: number = 0;
  private accum: number = 0;
  private lastSave: number = 0;
  private pendingResumeSec: number = 0;
  private resumed: boolean = false;
  private finished: boolean = false;
  private videoController: VideoController = new VideoController();
  private webController: webview.WebviewController = new webview.WebviewController();

  aboutToAppear(): void {
    // 先复位回退标记，避免上一集的内嵌回退状态影响本集的续播与起播判断
    this.embedFallback = false;
    this.directFallback = false;
    this.autoNext = getAutoNext();
    this.qualityId = getPlayerQuality();
    this.speed = getPlayerSpeed();
    this.manifest = null;
    this.showMore = false;
    this.moreExpanded = '';
    void this.loadManifest();
    // 本机上次观看位置：仅未完成且超过 3 秒时续播；平台内嵌无法定位，跳过续播
    const saved = this.isEmbed() ? null : getWatchProgress(this.episode.id);
    this.pendingResumeSec = saved !== null && !isProgressCompleted(saved) &&
      saved.posSec >= RESUME_MIN_SEC ? saved.posSec : 0;
    this.progressSec = this.pendingResumeSec;
    this.lastPos = this.pendingResumeSec;
    this.resumed = false;
    this.seeking = false;
    this.lastSave = 0;
    // 内嵌播放器需用户点击起播（与 Web 端一致）
    this.playing = !this.isEmbed();
    this.videoSrc = this.withSpeed(this.activeQualityUrl(), this.speed);
    this.showControls();
    this.evaluate();
  }

  // 自动连播切换分集时，父组件 episodeId 变更会触发这里重新走闸门与起播流程
  private onEpisodeIdChanged(): void {
    this.clearTimer();
    this.embedPosterStage = 0;
    if (this.isReal()) {
      this.videoController.pause();
    }
    this.aboutToAppear();
  }

  aboutToDisappear(): void {
    this.clearTimer();
    if (this.hideTimerId >= 0) {
      clearTimeout(this.hideTimerId);
      this.hideTimerId = -1;
    }
    if (this.hintTimerId >= 0) {
      clearTimeout(this.hintTimerId);
      this.hintTimerId = -1;
    }
    // 播完 / 到点已保存过完成或到点状态，离开时不要再写回未完成进度
    if (!this.finished) {
      this.saveProgress(false);
    }
    if (this.isReal()) {
      this.videoController.pause();
    }
  }

  private durationSec(): number {
    return this.mediaDurationSec > 0 ? this.mediaDurationSec : this.episode.duration;
  }

  private canSeek(): boolean {
    return !this.isEmbed() && (this.isReal() || this.episode.duration > 0);
  }

  private saveProgress(completed: boolean): void {
    if (this.episode.id.length === 0) {
      return;
    }
    // 平台内嵌无法观测 / 控制播放位置：不记录中途位置，仅在播完时标记已看完
    if (this.isEmbed() && !completed) {
      return;
    }
    saveWatchProgress(
      this.episode.id,
      this.collection.id,
      Math.round(this.progressSec),
      Math.round(this.durationSec()),
      completed
    );
  }

  private showResumeHint(text: string): void {
    this.resumeHint = text;
    if (this.hintTimerId >= 0) {
      clearTimeout(this.hintTimerId);
    }
    this.hintTimerId = setTimeout(() => {
      this.resumeHint = '';
      this.hintTimerId = -1;
    }, 2400);
  }

  // 平台内嵌视频（B站 / YouTube / 腾讯 / 优酷 / 土豆 / 抖音等）走纯净 WebView，与 Web / Android 端一致
  // 代理与直连均失败时同样回退到纯净内嵌
  private isEmbed(): boolean {
    const kind: string | undefined = this.episode.videoKind;
    const embed: string | undefined = this.episode.videoEmbed;
    if (embed === undefined || embed.length === 0) {
      return false;
    }
    // B 站由服务端解析真实视频流并代理输出，不走 player.bilibili.com 跨域内嵌
    // （其 mbplayer.html 在非 bilibili.com 域名下会向父窗口写 window.player 抛 SecurityError）
    const platform: string = this.episode.videoPlatform ?? '';
    const url: string = this.episode.videoUrl ?? '';
    if (platform === 'bilibili' || url.includes('bilibili.com')) {
      return false;
    }
    if (this.settings.blockExternalLinks === true && isBlockedExternalEmbed(this.episode)) {
      return false;
    }
    return kind === 'embed' || this.embedFallback;
  }

  private isReal(): boolean {
    return isStreamable(this.episode.file) && !this.isEmbed();
  }

  // 与 Web 端 withEmbedAutoplay / Android embedPlayUrl 保持一致
  private embedUrl(): string {
    const raw: string = this.episode.videoEmbed ?? '';
    if (raw.length === 0) {
      return raw;
    }
    const q: number = raw.indexOf('?');
    const base: string = q >= 0 ? raw.slice(0, q) : raw;
    const rawParams: string[] = q >= 0 ? raw.slice(q + 1).split('&') : [];
    const params: string[] = [];
    for (let i = 0; i < rawParams.length; i++) {
      const p: string = rawParams[i];
      if (p.length > 0 && !p.startsWith('autoplay=')) {
        params.push(p);
      }
    }
    params.push('autoplay=' + (this.playing ? '1' : '0'));
    const lower: string = base.toLowerCase();
    if (lower.includes('youtube')) {
      params.push('rel=0', 'modestbranding=1', 'iv_load_policy=3', 'controls=0', 'disablekb=1', 'playsinline=1', 'fs=1');
    }
    if (lower.includes('bilibili')) {
      params.push('danmaku=0', 'high_quality=1');
    }
    return base + '?' + params.join('&');
  }

  private hostOf(raw: string): string {
    const m: RegExpMatchArray | null = raw.match(/^https?:\/\/([^/?#]+)/i);
    return m !== null ? m[1].toLowerCase() : '';
  }

  // 仅允许初始内嵌页同注册域的导航，阻止跳转平台主页 / 应用商店 / 下载页
  private sameSite(base: string, target: string): boolean {
    const a: string = this.hostOf(base);
    const b: string = this.hostOf(target);
    if (a.length === 0 || b.length === 0) {
      return false;
    }
    const pa: string[] = a.split('.');
    const pb: string[] = b.split('.');
    const ra: string = pa.length >= 2 ? pa.slice(pa.length - 2).join('.') : a;
    const rb: string = pb.length >= 2 ? pb.slice(pb.length - 2).join('.') : b;
    return ra === rb;
  }

  // 与 Web / Android 一致：分集为 HLS 时使用带 .m3u8 后缀的代理地址，
  // 便于 ArkUI Video（AVPlayer）按后缀识别 HLS，而不是依赖直连回退
  private isHlsSource(): boolean {
    const kind: string | undefined = this.episode.videoKind;
    const stream: string | undefined = this.episode.videoStream;
    const url: string | undefined = this.episode.videoUrl;
    const file: string = this.episode.file;
    return kind === 'hls' ||
      (stream !== undefined && stream.toLowerCase().indexOf('.m3u8') >= 0) ||
      (url !== undefined && url.toLowerCase().indexOf('.m3u8') >= 0) ||
      file.toLowerCase().indexOf('.m3u8') >= 0;
  }

  private realUrl(): string {
    const file: string = this.episode.file;
    if (file.startsWith('http://') || file.startsWith('https://')) {
      return file;
    }
    const full: string = this.serverBase.replace(/\/+$/, '') + (file.startsWith('/') ? file : '/' + file);
    if (file.startsWith('/api/video/') && this.isHlsSource() &&
      full.toLowerCase().indexOf('.m3u8') < 0) {
      return full + '/index.m3u8';
    }
    return full;
  }

  /** 把倍速写进代理地址查询参数：ArkUI Video 仅在构造时应用 currentProgressRate，
   *  变更 src 可让 Video 以新倍速重新装载，并在 onPrepared 续播到原位置 */
  private withSpeed(raw: string, v: number): string {
    if (raw.length === 0) {
      return raw;
    }
    const qi: number = raw.indexOf('?');
    const base: string = qi >= 0 ? raw.slice(0, qi) : raw;
    const rawParts: string[] = qi >= 0 ? raw.slice(qi + 1).split('&') : [];
    const parts: string[] = [];
    for (let i = 0; i < rawParts.length; i++) {
      if (rawParts[i].length > 0 && !rawParts[i].startsWith('speed=')) {
        parts.push(rawParts[i]);
      }
    }
    parts.push('speed=' + v.toString());
    return base + '?' + parts.join('&');
  }

  private absoluteUrl(raw: string): string {
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
      return raw;
    }
    return this.serverBase.replace(/\/+$/, '') + (raw.startsWith('/') ? raw : '/' + raw);
  }

  /** 清单中指定清晰度的签名代理地址；auto 仍走服务端定档 */
  private activeQualityUrl(): string {
    const m: PlaybackManifest | null = this.manifest;
    if (m === null || this.qualityId === 'auto' || m.sources.length === 0) {
      return this.realUrl();
    }
    const list: PlaybackQuality[] = m.sources[0].qualities;
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === this.qualityId && list[i].url.length > 0) {
        return this.absoluteUrl(list[i].url);
      }
    }
    return this.realUrl();
  }

  private async loadManifest(): Promise<void> {
    if (this.episode.id.length === 0 || this.serverBase.length === 0) {
      return;
    }
    try {
      const m: PlaybackManifest = await BabyApi.playbackManifest(this.serverBase, this.episode.id);
      if (this.episode.id !== m.videoId) {
        return;
      }
      this.manifest = m;
      if (!this.hasQuality(m, this.qualityId)) {
        this.qualityId = 'auto';
        setPlayerQuality('auto');
      }
      this.applySourceSwitch();
    } catch (e) {
      this.manifest = null;
    }
  }

  private hasQuality(m: PlaybackManifest, id: string): boolean {
    if (m.sources.length === 0) {
      return false;
    }
    const list: PlaybackQuality[] = m.sources[0].qualities;
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        return true;
      }
    }
    return false;
  }

  private applySourceSwitch(): void {
    if (!this.isReal() || this.gate !== 'allow') {
      return;
    }
    const next: string = this.withSpeed(this.activeQualityUrl(), this.speed);
    if (next === this.videoSrc) {
      return;
    }
    // 切换清晰度前保存当前进度，重新装载后按原位置续播
    if (!this.finished) {
      this.saveProgress(false);
      this.pendingResumeSec = Math.round(this.progressSec);
    }
    this.resumed = false;
    this.seeking = false;
    this.mediaReady = false;
    this.mediaError = '';
    this.directFallback = false;
    this.videoSrc = next;
    if (this.playing) {
      this.videoController.start();
    }
  }

  private selectQuality(id: string): void {
    this.showMore = false;
    this.moreExpanded = '';
    this.showControls();
    if (id === this.qualityId) {
      return;
    }
    this.qualityId = id;
    setPlayerQuality(id);
    this.applySourceSwitch();
  }

  private selectSpeed(v: number): void {
    this.showMore = false;
    this.moreExpanded = '';
    this.showControls();
    if (Math.abs(this.speed - v) < 0.01) {
      return;
    }
    this.speed = v;
    setPlayerSpeed(v);
    if (this.isReal() && this.gate === 'allow') {
      if (!this.finished) {
        this.saveProgress(false);
        this.pendingResumeSec = Math.round(this.progressSec);
      }
      this.resumed = false;
      this.seeking = false;
      this.mediaReady = false;
      this.mediaError = '';
      this.videoSrc = this.withSpeed(this.activeQualityUrl(), v);
      if (this.playing) {
        this.videoController.start();
      }
    }
    this.showResumeHint('播放速度 ' + v.toString() + 'x');
  }

  // 服务端代理彻底失败时的客户端直连源（如央视 CDN，公网主机出口 IP 可能被拒）
  private directStream(): string {
    const s: string | undefined = this.episode.videoStream;
    if (s !== undefined && (s.startsWith('http://') || s.startsWith('https://'))) {
      return s;
    }
    return '';
  }

  private stageFrom(): string {
    const f: string | undefined = this.episode.from;
    return (f !== undefined && f.length > 0) ? f : this.collection.from;
  }

  private stageTo(): string {
    const t: string | undefined = this.episode.to;
    return (t !== undefined && t.length > 0) ? t : this.collection.to;
  }

  private stageEmoji(): string {
    const e: string | undefined = this.episode.emoji;
    return (e !== undefined && e.length > 0) ? e : this.collection.emoji;
  }

  private remainSec(): number {
    const r: number = this.dailyLimitSec - this.localDailyUsed;
    return r > 0 ? r : 0;
  }

  private onceRemainSec(): number {
    const r: number = this.onceLimitSec - this.localSessionUsed;
    return r > 0 ? r : 0;
  }

  private timeTipText(): string {
    return '单次还能看 ' + fmtMinutesCn(this.onceRemainSec()) +
      '\n今日剩余 ' + fmtMinutesCn(this.remainSec());
  }

  private showControls(): void {
    this.controlsVisible = true;
    if (this.hideTimerId >= 0) {
      clearTimeout(this.hideTimerId);
    }
    this.hideTimerId = setTimeout(() => {
      if (!this.showMore && !this.showEpisodes) {
        this.controlsVisible = false;
      }
      this.hideTimerId = -1;
    }, 3000);
  }

  private toggleControls(): void {
    if (this.controlsVisible) {
      this.controlsVisible = false;
      if (this.hideTimerId >= 0) {
        clearTimeout(this.hideTimerId);
        this.hideTimerId = -1;
      }
    } else {
      this.showControls();
    }
  }

  // ---------- 闸门判定 ----------

  private async evaluate(): Promise<void> {
    this.gate = 'checking';
    this.gateError = '';
    this.finished = false;
    this.progressSec = this.pendingResumeSec;
    this.lastPos = this.pendingResumeSec;
    this.accum = 0;
    this.lastSave = 0;
    this.localSessionUsed = 0;
    this.mediaReady = false;
    this.mediaError = '';
    this.mediaDurationSec = 0;
    this.directFallback = false;
    this.embedFallback = false;
    this.resumed = false;
    this.seeking = false;
    this.resumeHint = '';
    this.videoSrc = this.withSpeed(this.activeQualityUrl(), this.speed);
    try {
      const res: GateData = await BabyApi.evaluateGate(
        this.serverBase,
        this.episode.id,
        0,
        this.settings.dayKey
      );
      const ctx: GateContext = res.context;
      this.localDailyUsed = ctx.dailyUsedSec;
      this.localSessionUsed = ctx.sessionUsedSec;
      this.dailyLimitSec = ctx.dailyLimitSec;
      this.onceLimitSec = ctx.onceLimitSec;
      this.onGateSync(ctx.dailyUsedSec, ctx.dailyLimitSec, ctx.onceLimitSec, ctx.dailyLocked);
      if (res.result === 'Allow') {
        this.gate = 'allow';
        this.playing = !this.isEmbed();
        this.startTimer();
      } else if (res.result === 'DailyLock') {
        this.gate = 'blocked';
        this.gateReason = 'daily';
        this.finish('daily');
      } else if (res.result === 'OnceLimit') {
        this.gate = 'blocked';
        this.gateReason = 'rest';
        this.finish('rest');
      } else {
        this.gate = 'invisible';
      }
    } catch (e) {
      const err: ApiError = e as ApiError;
      this.gateError = err.message;
      this.gate = 'failed';
    }
  }

  // ---------- 计时与上报 ----------

  private clearTimer(): void {
    if (this.timerId >= 0) {
      clearInterval(this.timerId);
      this.timerId = -1;
    }
  }

  private startTimer(): void {
    this.clearTimer();
    if (this.isReal()) {
      this.timerId = setInterval(() => {
        this.realTick();
      }, 500);
    } else {
      this.timerId = setInterval(() => {
        this.simTick();
      }, 1000);
    }
  }

  // 真实视频：progressSec 由 Video onUpdate 回调更新，按进度增量计时；拖动期间不计入时长
  private realTick(): void {
    if (this.finished) {
      return;
    }
    const cur: number = this.progressSec;
    if (this.seeking) {
      this.lastPos = cur;
      return;
    }
    const delta: number = cur - this.lastPos;
    this.lastPos = cur;
    if (delta <= 0 || delta > 2.0) {
      return;
    }
    this.accum += delta;
    const whole: number = Math.floor(this.accum);
    if (whole >= 1) {
      this.accum -= whole;
      this.addUsage(whole);
    }
    const now: number = Date.now();
    if (now - this.lastSave >= 3000) {
      this.lastSave = now;
      this.saveProgress(false);
    }
  }

  // 模拟播放（演示数据）：每秒推进 1 秒
  private simTick(): void {
    if (this.finished || !this.playing) {
      return;
    }
    if (this.episode.duration > 0 && this.progressSec >= this.episode.duration) {
      this.finish('done');
      return;
    }
    this.progressSec += 1;
    this.addUsage(1);
    const now: number = Date.now();
    if (now - this.lastSave >= 3000) {
      this.lastSave = now;
      this.saveProgress(false);
    }
    if (this.episode.duration > 0 && this.progressSec >= this.episode.duration) {
      this.finish('done');
    }
  }

  private addUsage(sec: number): void {
    if (this.finished || sec <= 0) {
      return;
    }
    this.localDailyUsed += sec;
    this.localSessionUsed += sec;
    this.onUsage(sec);
    if (this.dailyLimitSec > 0 && this.localDailyUsed >= this.dailyLimitSec) {
      this.finish('daily');
    } else if (this.onceLimitSec > 0 && this.localSessionUsed >= this.onceLimitSec) {
      this.finish('rest');
    }
  }

  private limitReached(): string {
    if (this.dailyLimitSec > 0 && this.localDailyUsed >= this.dailyLimitSec) {
      return 'daily';
    }
    if (this.onceLimitSec > 0 && this.localSessionUsed >= this.onceLimitSec) {
      return 'rest';
    }
    return '';
  }

  // 单集正常播完：标记已看完，每日/单次到点优先，否则按开关自动下一集
  private onEpisodeDone(): void {
    if (this.finished) {
      return;
    }
    this.finished = true;
    this.playing = false;
    this.clearTimer();
    this.saveProgress(true);
    if (this.isReal()) {
      this.videoController.pause();
    }
    const next: EpisodeItem | null = nextPlayableEpisode(this.allEpisodes, this.episode.id);
    const limit: string = this.limitReached();
    if (limit.length > 0) {
      this.onEnd(limit);
    } else if (this.autoNext && next !== null) {
      this.onSwitch(next.id);
    } else {
      this.onEnd('done');
    }
  }

  private finish(type: string): void {
    if (this.finished) {
      return;
    }
    if (type === 'done') {
      this.onEpisodeDone();
      return;
    }
    this.finished = true;
    this.playing = false;
    this.clearTimer();
    this.saveProgress(false);
    // 真实播放：结算不足 1 秒的尾数
    if (this.isReal() && this.accum > 0) {
      const tail: number = Math.round(this.accum);
      this.accum = 0;
      if (tail > 0) {
        this.localDailyUsed += tail;
        this.localSessionUsed += tail;
        this.onUsage(tail);
      }
    }
    if (this.isReal()) {
      this.videoController.pause();
    }
    this.onEnd(type);
  }

  private toggle(): void {
    if (this.finished) {
      return;
    }
    if (this.isReal() && this.mediaError.length > 0) {
      this.mediaError = '';
      this.mediaReady = false;
      // 重试前保存当前位置，重新装载后在 onPrepared 里按断点续播跳回
      this.saveProgress(false);
      const saved = getWatchProgress(this.episode.id);
      this.pendingResumeSec = saved !== null && !isProgressCompleted(saved) &&
        saved.posSec >= RESUME_MIN_SEC ? saved.posSec : 0;
      this.resumed = false;
      this.seeking = false;
      // 直连也失败时重试先回到服务端代理（服务端可能已恢复）
      this.directFallback = false;
      this.embedFallback = false;
      const base: string = this.withSpeed(this.activeQualityUrl(), this.speed);
      const sep: string = base.indexOf('?') >= 0 ? '&' : '?';
      this.videoSrc = base + sep + 'r=' + Date.now().toString();
      this.playing = true;
      return;
    }
    this.playing = !this.playing;
    if (this.isReal()) {
      if (this.playing) {
        this.videoController.start();
      } else {
        this.videoController.pause();
        this.saveProgress(false);
      }
    } else {
      this.saveProgress(false);
    }
  }

  private handleVideoError(): void {
    const fallback: string = this.directStream();
    if (!this.directFallback && this.episode.file.startsWith('/api/video/') && fallback.length > 0) {
      this.directFallback = true;
      this.mediaError = '';
      this.mediaReady = false;
      this.videoSrc = fallback;
      if (this.playing) {
        this.videoController.start();
      }
      return;
    }
    // 代理与直连均失败：有内嵌地址则回退纯净内嵌（与 Web / Android 端一致）
    // B 站例外：签名过期由服务端重解析，不回退跨域内嵌播放器
    const embed: string = this.episode.videoEmbed ?? '';
    const isBili: boolean = (this.episode.videoPlatform ?? '') === 'bilibili' ||
      (this.episode.videoUrl ?? '').includes('bilibili.com');
    if (!isBili && !this.embedFallback && (this.episode.videoKind ?? '') !== 'embed' && embed.length > 0) {
      this.embedFallback = true;
      this.playing = false;
      this.mediaError = '';
      this.mediaReady = false;
      this.seeking = false;
      // 切换到内嵌后改为每秒模拟计时（与 Web / Android 一致），否则回退内嵌后观看时长不再累计
      this.clearTimer();
      this.startTimer();
      return;
    }
    this.mediaError = '视频加载失败';
  }

  // ---------- 界面 ----------

  @Builder
  GateOverlay() {
    Column() {
      if (this.gate === 'checking' || this.gate === 'blocked') {
        LoadingProgress().width(40).height(40).color(COLOR_PRIMARY)
        Text(this.gate === 'blocked'
          ? (this.gateReason === 'daily' ? '今天的时间用完啦' : '这一集的时间到啦')
          : '正在确认今天能不能看…')
          .fontSize(20).fontWeight(600).fontColor(Color.White)
          .textAlign(TextAlign.Center).margin({ top: 18 })
      } else if (this.gate === 'failed') {
        Text('📡').fontSize(56)
        Text('暂时无法连接服务端')
          .fontSize(20).fontWeight(600).fontColor(Color.White)
          .textAlign(TextAlign.Center).margin({ top: 16 })
        Text(this.gateError)
          .fontSize(15).fontColor('#B3FFFFFF').textAlign(TextAlign.Center).margin({ top: 8 })
        Row({ space: 12 }) {
          Button('重试')
            .width(120).height(56).borderRadius(20)
            .backgroundColor(COLOR_PRIMARY).fontColor(Color.White)
            .fontSize(18).fontWeight(600)
            .onClick(() => {
              this.evaluate();
            })
          Button('返回')
            .width(120).height(56).borderRadius(20)
            .backgroundColor('#2EFFFFFF').fontColor(Color.White)
            .fontSize(18).fontWeight(600)
            .onClick(() => {
              this.onBack();
            })
        }
        .margin({ top: 22 })
      } else if (this.gate === 'invisible') {
        Text('🙈').fontSize(56)
        Text('这个视频现在看不了哦')
          .fontSize(20).fontWeight(600).fontColor(Color.White)
          .textAlign(TextAlign.Center).margin({ top: 16 })
        Text('可能不在宝宝的年龄分区或节奏范围里')
          .fontSize(15).fontColor('#B3FFFFFF').textAlign(TextAlign.Center).margin({ top: 8 })
        Button('返回')
          .width(144).height(56).borderRadius(20).backgroundColor(COLOR_PRIMARY).fontColor(Color.White)
          .fontSize(18).fontWeight(600).margin({ top: 22 })
          .onClick(() => {
            this.onBack();
          })
      }
    }
    .width('100%').height('100%').padding(24).justifyContent(FlexAlign.Center)
  }

  @Builder
  MediaErrorOverlay() {
    Column() {
      Text('😢').fontSize(44)
      Text('视频加载失败').fontSize(18).fontWeight(FontWeight.Bold).fontColor(Color.White).margin({ top: 12 })
      Text('可检查网络或稍后重试').fontSize(14).fontColor('#B3FFFFFF').margin({ top: 4 })
      Button('↻ 重试')
        .width(144).height(56).borderRadius(20).backgroundColor(COLOR_PRIMARY).fontColor(Color.White)
        .fontSize(18).fontWeight(600).margin({ top: 18 })
        .onClick(() => {
          this.toggle();
        })
    }
    .width('100%').height('100%').justifyContent(FlexAlign.Center).backgroundColor('#B8000000')
  }

  @Builder
  SimStage() {
    Stack({ alignContent: Alignment.Center }) {
      Row() {
      }
      .width(120).height(120).borderRadius(60).backgroundColor('#38FFFFFF').align(Alignment.BottomStart)
      Row() {
      }
      .width(92).height(92).borderRadius(46).backgroundColor('#2EFFFFFF').align(Alignment.TopEnd)

      Text(this.stageEmoji()).fontSize(96).opacity(this.playing ? 1 : 0.55)
      if (this.playing) {
        Text('✨').fontSize(26).opacity(0.65).align(Alignment.TopStart).margin({ left: 26, top: 22 })
        Text('⭐').fontSize(24).opacity(0.65).align(Alignment.BottomEnd).margin({ right: 28, bottom: 26 })
      } else {
        Column() {
          Row() {
            Text('▶').fontSize(20).fontWeight(FontWeight.Bold).fontColor(Color.White)
          }
          .width(48).height(48).justifyContent(FlexAlign.Center)
          .backgroundColor('#73000000').borderRadius(24)
        }
        .width('100%').height('100%').justifyContent(FlexAlign.Center)
        .backgroundColor('#40000000')
      }
    }
    .width('100%')
    .height('100%')
    .linearGradient({ angle: 135, colors: [[this.stageFrom(), 0.0], [this.stageTo(), 1.0]] })
    .onClick(() => {
      this.toggleControls();
    })
  }

  private embedPoster(): string {
    const epCover: string = this.episode.cover ?? '';
    const colCover: string = this.collection.cover ?? '';
    const chain: string[] = [];
    if (epCover.length > 0) {
      chain.push(epCover);
    }
    if (colCover.length > 0 && colCover !== epCover) {
      chain.push(colCover);
    }
    const raw: string = chain[this.embedPosterStage] ?? '';
    if (raw.length === 0) {
      return '';
    }
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
      return raw;
    }
    return this.serverBase.replace(/\/+$/, '') + (raw.startsWith('/') ? raw : '/' + raw);
  }

  @Builder
  EmbedStage() {
    Stack({ alignContent: Alignment.Center }) {
      if (this.playing && this.gate === 'allow') {
        Web({
          src: this.embedUrl(),
          controller: this.webController
        })
          .javaScriptAccess(true)
          .domStorageAccess(true)
          .fileAccess(false)
          .zoomAccess(false)
          .geolocationAccess(false)
          .allowWindowOpenMethod(false)
          .onControllerAttached(() => {
            this.webController.setCustomUserAgent(EMBED_DESKTOP_UA);
          })
          .onLoadIntercept((event: OnLoadInterceptEvent) => {
            return !this.sameSite(this.embedUrl(), event.data.getRequestUrl());
          })
          .width('100%')
          .height('100%')

        // 上下渐变遮罩覆盖平台标题与底栏（与 Web strictMask 一致）
        Column() {}
          .width('100%').height(44)
          .align(Alignment.Top)
          .linearGradient({ angle: 180, colors: [['#E6000000', 1], ['#00000000', 0]] })
        Column() {}
          .width('100%').height(56)
          .align(Alignment.Bottom)
          .linearGradient({ angle: 180, colors: [['#00000000', 0], ['#E6000000', 1]] })

        // 透明点击层：禁止操作平台 UI，点击画面仅切换暂停/继续
        Column() {}
          .width('100%').height('100%')
          .onClick(() => {
            this.toggle();
          })
      } else {
        if (this.embedPoster().length > 0) {
          Image(this.embedPoster())
            .width('100%').height('100%').objectFit(ImageFit.Cover)
            .onError(() => {
              this.embedPosterStage += 1;
            })
        } else {
          Column() {}
            .width('100%').height('100%')
            .linearGradient({ angle: 135, colors: [[this.stageFrom(), 0.0], [this.stageTo(), 1.0]] })
          Text(this.stageEmoji()).fontSize(72).fontColor(Color.White)
        }
        Column() {
          Row() {
            Text('▶').fontSize(20).fontWeight(FontWeight.Bold).fontColor(Color.White)
          }
          .width(48).height(48).justifyContent(FlexAlign.Center)
          .backgroundColor('#73000000').borderRadius(24)
        }
        .width('100%').height('100%').justifyContent(FlexAlign.Center)
        .backgroundColor('#40000000')
      }
    }
    .width('100%')
    .height('100%')
    .onClick(() => {
      this.toggleControls();
    })
  }

  @Builder
  Stage() {
    Stack({ alignContent: Alignment.Center }) {
      if (this.gate === 'allow') {
        if (this.isEmbed()) {
          this.EmbedStage()
        } else if (this.isReal()) {
          Column() {
            Video({
              src: this.videoSrc,
              currentProgressRate: this.speed,
              controller: this.videoController
            })
              .width('100%')
              .height('100%')
              .autoPlay(true)
              .controls(false)
              .loop(false)
              .objectFit(ImageFit.Contain)
              .onPrepared((event?: PreparedTimeEvent) => {
                this.mediaReady = true;
                if (event !== undefined && event.duration > 0) {
                  this.mediaDurationSec = event.duration / 1000;
                }
                // 元数据就绪后跳到本机上次观看位置（仅一次）
                if (!this.resumed) {
                  this.resumed = true;
                  if (this.pendingResumeSec > 0 && this.durationSec() > 0) {
                    const targetMs: number = Math.round(
                      Math.min(this.pendingResumeSec, Math.max(0, this.durationSec() - 2)) * 1000
                    );
                    if (targetMs > 0) {
                      this.videoController.setCurrentTime(targetMs, SeekMode.Accurate);
                      this.progressSec = targetMs / 1000;
                      this.lastPos = targetMs / 1000;
                      this.showResumeHint('已从上次位置 ' + fmtClock(this.pendingResumeSec) + ' 继续');
                    }
                  }
                }
              })
              .onSeeking(() => {
                this.seeking = true;
              })
              .onSeeked(() => {
                this.seeking = false;
                this.lastPos = this.progressSec;
                this.saveProgress(false);
              })
              .onUpdate((event?: VideoTimeEvent) => {
                if (event !== undefined && !this.seeking) {
                  this.progressSec = event.time;
                }
              })
              .onFinish(() => {
                this.finish('done');
              })
              .onError(() => {
                this.handleVideoError();
              })
              .onClick(() => {
                this.toggleControls();
              })
          }
          .width('100%').height('100%')

          if (this.mediaError.length > 0) {
            this.MediaErrorOverlay()
          } else if (this.playing && !this.mediaReady) {
            LoadingProgress().width(44).height(44).color(COLOR_PRIMARY)
          }
        } else {
          this.SimStage()
        }
      } else if (this.gate !== 'allow') {
        this.GateOverlay()
      }
    }
    .width('100%').height('100%')
  }

  private prevEpisode(): EpisodeItem | null {
    return prevPlayableEpisode(this.collectionEpisodes(), this.episode.id);
  }

  private nextEpisode(): EpisodeItem | null {
    return nextPlayableEpisode(this.collectionEpisodes(), this.episode.id);
  }

  private switchToEpisode(eid: string): void {
    if (!this.finished) {
      this.saveProgress(false);
    }
    this.showEpisodes = false;
    this.showMore = false;
    this.moreExpanded = '';
    this.onSwitch(eid);
  }

  private collectionEpisodes(): EpisodeItem[] {
    const out: EpisodeItem[] = [];
    for (let i = 0; i < this.allEpisodes.length; i++) {
      if (this.allEpisodes[i].collectionId === this.collection.id) {
        out.push(this.allEpisodes[i]);
      }
    }
    out.sort((a: EpisodeItem, b: EpisodeItem) => a.no - b.no);
    return out;
  }

  private sheetCanPlay(e: EpisodeItem): boolean {
    return e.playable && e.file.length > 0;
  }

  private sheetRanges(): EpisodeRange<EpisodeItem>[] {
    return episodeRanges<EpisodeItem>(this.collectionEpisodes(), (e: EpisodeItem) => e.no);
  }

  private safeSheetRange(): number {
    const rs: EpisodeRange<EpisodeItem>[] = this.sheetRanges();
    if (rs.length === 0) {
      return 0;
    }
    return Math.min(Math.max(0, this.sheetRange), rs.length - 1);
  }

  @Builder
  SheetRangeTabs() {
    Scroll() {
      Row({ space: 8 }) {
        ForEach(this.sheetRanges(), (r: EpisodeRange<EpisodeItem>, idx: number) => {
          Row() {
            Text(r.label)
              .fontSize(16).fontWeight(800)
              .fontColor(idx === this.safeSheetRange() ? Color.White : COLOR_PRIMARY_DEEP)
          }
          .height(48).padding({ left: 18, right: 18 })
          .justifyContent(FlexAlign.Center)
          .backgroundColor(idx === this.safeSheetRange() ? COLOR_PRIMARY : COLOR_CARD)
          .borderRadius(16)
          .border({
            width: 2,
            color: idx === this.safeSheetRange() ? COLOR_PRIMARY : '#D3E8FF'
          })
          .onClick(() => {
            this.sheetRange = idx;
          })
        }, (r: EpisodeRange<EpisodeItem>) => r.label)
      }
    }
    .scrollable(ScrollDirection.Horizontal)
    .scrollBar(BarState.Off)
    .width('100%')
  }

  @Builder
  EpisodeSheet() {
    Column() {
      Column() {
        Row() {
          Column() {
            Row() {
              Text('分集').fontSize(20).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
              Blank()
              Text('共 ' + this.collectionEpisodes().length.toString() + ' 集')
                .fontSize(14).fontWeight(600).fontColor(COLOR_SUB)
            }
            .width('100%').alignItems(VerticalAlign.Bottom)
            Text(this.collection.title).fontSize(14).fontWeight(600).fontColor(COLOR_MUTED)
              .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis }).margin({ top: 4 })
          }
          .alignItems(HorizontalAlign.Start).layoutWeight(1)

          Row() {
            Text('✕').fontSize(18).fontWeight(FontWeight.Bold).fontColor(COLOR_SUB)
          }
          .width(48).height(48).justifyContent(FlexAlign.Center)
          .backgroundColor('#E6F2FF').borderRadius(24)
          .onClick(() => {
            this.showEpisodes = false;
          })
        }
        .width('100%').alignItems(VerticalAlign.Center)

        if (this.collectionEpisodes().length > 0) {
          Column() {
            this.SheetRangeTabs()
          }
          .width('100%').margin({ top: 12, bottom: 10 })
        }
        Scroll() {
          if (this.collectionEpisodes().length === 0) {
            Text('📼 这个合集还没有分集')
              .fontSize(16).fontColor(COLOR_SUB).padding({ top: 24, bottom: 24 })
          } else {
            // 数字方块卡片：按可用宽度自动换行，全尺寸适配不溢出
            Flex({ direction: FlexDirection.Row, wrap: FlexWrap.Wrap, alignItems: ItemAlign.Start }) {
              ForEach(this.sheetRanges()[this.safeSheetRange()].items, (e: EpisodeItem) => {
                Stack({ alignContent: Alignment.Center }) {
                  Text(e.no < 10 ? '0' + e.no.toString() : e.no.toString())
                    .fontSize(26).fontWeight(800)
                    .fontColor(e.id === this.episode.id ? Color.White :
                      (this.sheetCanPlay(e) ? COLOR_PRIMARY_DEEP : COLOR_MUTED))
                  if (e.id === this.episode.id) {
                    Row() {}
                      .width(6).height(6).borderRadius(3).backgroundColor(Color.White)
                      .align(Alignment.Bottom).margin({ bottom: 6 })
                  }
                  if (!this.sheetCanPlay(e)) {
                    Text('🔒').fontSize(10).align(Alignment.TopEnd).margin({ top: 4, right: 4 })
                  }
                }
                .width(78).height(78).borderRadius(20)
                .backgroundColor(e.id === this.episode.id ? COLOR_PRIMARY :
                  (this.sheetCanPlay(e) ? COLOR_PRIMARY_SOFT : '#E6F2FF'))
                .border({
                  width: 2,
                  color: e.id === this.episode.id ? COLOR_PRIMARY_DEEP :
                    (this.sheetCanPlay(e) ? '#D3E8FF' : COLOR_LINE)
                })
                .opacity(this.sheetCanPlay(e) || e.id === this.episode.id ? 1 : 0.7)
                .margin({ right: 12, bottom: 12 })
                .onClick(() => {
                  if (this.sheetCanPlay(e) && e.id !== this.episode.id) {
                    this.showEpisodes = false;
                    // 手动切集前先保存本集当前进度，避免丢失最近几秒
                    if (!this.finished) {
                      this.saveProgress(false);
                    }
                    this.onSwitch(e.id);
                  }
                })
              }, (e: EpisodeItem) => e.id)
            }
            .width('100%')
          }
        }
        .width('100%').height(360).scrollBar(BarState.Off).margin({ top: 12 })
      }
      .width('100%').constraintSize({ maxWidth: 720 })
      .padding({ left: 16, right: 16, top: 18, bottom: 24 })
      .backgroundColor(COLOR_CARD)
      .borderRadius({ topLeft: 28, topRight: 28 })
      .onClick(() => {})
    }
    .width('100%').height('100%').backgroundColor('#A6000000')
    .justifyContent(FlexAlign.End)
    .onClick(() => {
      this.showEpisodes = false;
    })
  }

  private qualityOptions(): PlaybackQuality[] {
    const m: PlaybackManifest | null = this.manifest;
    if (m !== null && m.sources.length > 0 && m.sources[0].qualities.length > 0) {
      return m.sources[0].qualities;
    }
    return [{ id: 'auto', label: '自动', height: 0, bandwidth: 0, url: '' }];
  }

  private qualityLabel(): string {
    const qs: PlaybackQuality[] = this.qualityOptions();
    for (let i = 0; i < qs.length; i++) {
      if (qs[i].id === this.qualityId) {
        return qs[i].label;
      }
    }
    return '自动';
  }

  /** 非常用功能合并点选列表：自动连播 / 清晰度 / 播放速度 / 观看时长 */
  @Builder
  PlaybackMoreSheet() {
    Column() {
      Row() {
        Text('播放设置').fontSize(20).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
        Blank()
        Row() {
          Text('✕').fontSize(16).fontWeight(FontWeight.Bold).fontColor(COLOR_SUB)
        }
        .width(40).height(40).justifyContent(FlexAlign.Center)
        .backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(20)
        .onClick(() => {
          this.showMore = false;
          this.moreExpanded = '';
          this.showControls();
        })
      }
      .width('100%').alignItems(VerticalAlign.Center)

      this.MoreListRow('自动连播', this.autoNext ? '已开启' : '已关闭', false, () => {
        this.autoNext = !this.autoNext;
        setAutoNext(this.autoNext);
      })
      this.MoreListRow('清晰度', this.qualityLabel(), this.moreExpanded === 'quality', () => {
        this.moreExpanded = this.moreExpanded === 'quality' ? '' : 'quality';
      })
      if (this.moreExpanded === 'quality') {
        Scroll() {
          Row({ space: 10 }) {
            ForEach(this.qualityOptions(), (q: PlaybackQuality) => {
              Row() {
                Text(q.label)
                  .fontSize(16).fontWeight(FontWeight.Bold)
                  .fontColor(q.id === this.qualityId ? Color.White : COLOR_PRIMARY_DEEP)
              }
              .height(48).padding({ left: 14, right: 14 })
              .justifyContent(FlexAlign.Center)
              .backgroundColor(q.id === this.qualityId ? COLOR_PRIMARY : COLOR_PRIMARY_SOFT)
              .borderRadius(14)
              .onClick(() => {
                this.selectQuality(q.id);
              })
            }, (q: PlaybackQuality) => q.id)
          }
        }
        .scrollable(ScrollDirection.Horizontal).scrollBar(BarState.Off).width('100%')
        .margin({ bottom: 10 })
      }
      if (this.manifest === null || this.manifest.supportsSpeed) {
        this.MoreListRow('播放速度', this.speed.toString() + 'x', this.moreExpanded === 'speed', () => {
          this.moreExpanded = this.moreExpanded === 'speed' ? '' : 'speed';
        })
        if (this.moreExpanded === 'speed') {
          Row({ space: 10 }) {
            ForEach(PLAYBACK_SPEEDS, (v: number) => {
              Row() {
                Text(v.toString() + 'x')
                  .fontSize(16).fontWeight(FontWeight.Bold)
                  .fontColor(Math.abs(this.speed - v) < 0.01 ? Color.White : COLOR_PRIMARY_DEEP)
              }
              .height(48).padding({ left: 12, right: 12 })
              .justifyContent(FlexAlign.Center)
              .backgroundColor(Math.abs(this.speed - v) < 0.01 ? COLOR_PRIMARY : COLOR_PRIMARY_SOFT)
              .borderRadius(14)
              .onClick(() => {
                this.selectSpeed(v);
              })
            }, (v: number) => v.toString())
          }
          .width('100%').margin({ bottom: 10 })
        }
      }
      this.MoreListRow('观看时长', this.timeTipText().replace('\n', ' · '), false, () => {
        this.showMore = false;
        this.moreExpanded = '';
        this.showControls();
      })
    }
    .width('100%').constraintSize({ maxWidth: 720 })
    .padding({ left: 16, right: 16, top: 16, bottom: 24 })
    .backgroundColor(COLOR_CARD)
    .borderRadius({ topLeft: 28, topRight: 28 })
    .onClick(() => {})
  }

  @Builder
  MoreListRow(title: string, value: string, active: boolean, onClick: () => void) {
    Row() {
      Text(title).fontSize(16).fontWeight(600).fontColor(COLOR_INK).layoutWeight(1)
      Text(value).fontSize(14).fontWeight(500)
        .fontColor(active ? COLOR_PRIMARY : COLOR_MUTED)
        .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        .constraintSize({ maxWidth: 190 })
    }
    .width('100%').minHeight(56)
    .padding({ left: 10, right: 10, top: 8, bottom: 8 })
    .backgroundColor(active ? '#FFF0F7FF' : Color.Transparent)
    .borderRadius(12)
    .onClick(() => {
      onClick();
    })
  }

  @Builder
  IconButton(icon: Resource, active: boolean, onClick: () => void) {
    Row() {
      Image(icon).width(24).height(24)
    }
    .width(48).height(48).justifyContent(FlexAlign.Center)
    .backgroundColor(active ? COLOR_PRIMARY : '#29FFFFFF')
    .borderRadius(24)
    .onClick(() => {
      this.showControls();
      onClick();
    })
  }

  @Builder
  Controls() {
    Column() {
      // 纯图标进度条：全宽细轨，不展示时间数字，小朋友只需看进度
      Row() {
        if (this.canSeek()) {
          Slider({
            value: Math.min(this.progressSec, Math.max(this.durationSec(), 1)),
            min: 0,
            max: Math.max(this.durationSec(), 1),
            step: 1,
            style: SliderStyle.OutSet
          })
            .blockColor(Color.White)
            .trackColor('#47FFFFFF')
            .selectedColor(COLOR_PRIMARY)
            .layoutWeight(1)
            .height(28)
            .onChange((value: number, mode: SliderChangeMode) => {
              const maxSec: number = Math.max(this.durationSec(), 1);
              if (mode === SliderChangeMode.Begin || mode === SliderChangeMode.Moving) {
                this.seeking = true;
              }
              this.progressSec = Math.min(value, maxSec);
              this.lastPos = this.progressSec;
              if (this.isReal() && mode !== SliderChangeMode.Begin) {
                this.videoController.setCurrentTime(
                  Math.round(this.progressSec * 1000), SeekMode.Accurate
                );
              }
              if (mode === SliderChangeMode.End || mode === SliderChangeMode.Click) {
                this.seeking = false;
                this.saveProgress(false);
              }
            })
        } else {
          Progress({
            value: this.progressSec,
            total: this.episode.duration > 0 ? this.episode.duration : 1,
            type: ProgressType.Linear
          })
            .layoutWeight(1).height(4).color(COLOR_PRIMARY).backgroundColor('#47FFFFFF')
        }
      }
      .width('100%').alignItems(VerticalAlign.Center)

      // 常用按钮固定 48×48，横竖屏均为「播放控制 | 分集与更多」两组，
      // 非常用功能收进「更多」点选列表；SVG 图标统一 24×24，避免字形大小不一
      Row() {
        Row({ space: 10 }) {
          if (this.prevEpisode() !== null) {
            this.IconButton($r('app.media.player_ic_prev'), false, () => {
              const p: EpisodeItem = this.prevEpisode() as EpisodeItem;
              this.switchToEpisode(p.id);
            })
          }
          this.IconButton(
            this.isReal() && this.mediaError.length > 0
              ? $r('app.media.player_ic_retry')
              : (this.playing ? $r('app.media.player_ic_pause') : $r('app.media.player_ic_play')),
            true,
            () => {
              this.toggle();
            }
          )
          if (this.nextEpisode() !== null) {
            this.IconButton($r('app.media.player_ic_next'), false, () => {
              const n: EpisodeItem = this.nextEpisode() as EpisodeItem;
              this.switchToEpisode(n.id);
            })
          }
        }
        Row({ space: 10 }) {
          this.IconButton($r('app.media.player_ic_episodes'), false, () => {
            this.sheetRange = episodeRangeIndex(this.sheetRanges(), this.episode.no);
            this.showEpisodes = true;
          })
          this.IconButton($r('app.media.player_ic_more'), false, () => {
            this.showMore = true;
          })
        }
      }
      .width('100%').justifyContent(FlexAlign.SpaceBetween).margin({ top: 6 })
    }
    .width('100%')
    .linearGradient({ angle: 180, colors: [['#00000000', 0], ['#E6000000', 1]] })
    .padding({ left: 16, right: 16, top: 56, bottom: 16 })
  }

  build() {
    Stack() {
      if (this.episode.id.length === 0) {
        Column() {
          Text('😶').fontSize(48)
          Text('内容不存在或已被删除')
            .fontSize(16).fontWeight(FontWeight.Bold).fontColor(Color.White).margin({ top: 12 })
          Button('返回')
            .width(160).height(56).borderRadius(20).backgroundColor(COLOR_PRIMARY).fontColor(Color.White)
            .fontSize(18).fontWeight(600).margin({ top: 18 })
            .onClick(() => {
              this.onBack();
            })
        }
        .width('100%').height('100%').justifyContent(FlexAlign.Center)
      } else {
        Stack() {
          Column() {
            this.Stage()
          }
          .width('100%').height('100%')

          // 顶部与底部渐变悬浮控制层，3 秒后自动隐藏，轻点画面唤出；方向随手持方向自动感知
          if (this.controlsVisible) {
            Row() {
              Row() {
                Image($r('app.media.player_ic_back')).width(24).height(24)
              }
              .width(48).height(48).justifyContent(FlexAlign.Center)
              .backgroundColor('#29FFFFFF').borderRadius(24)
              .onClick(() => {
                this.onBack();
              })

              Column() {
                Text(this.collection.title)
                  .fontSize(12).fontWeight(600).fontColor('#A6FFFFFF')
                  .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
                Text('第 ' + this.episode.no.toString() + ' 集')
                  .fontSize(16).fontWeight(FontWeight.Bold).fontColor(Color.White).maxLines(1)
                  .textOverflow({ overflow: TextOverflow.Ellipsis }).margin({ top: 2 })
              }
              .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 12 })
            }
            .align(Alignment.TopStart)
            .width('100%')
            .height(88)
            .padding({ left: 16, right: 16, top: 12, bottom: 12 })
            .linearGradient({ angle: 180, colors: [['#CC000000', 1], ['#00000000', 0]] })
            .alignItems(VerticalAlign.Center)

            Column() {
              this.Controls()
            }
            .align(Alignment.Bottom)
            .width('100%')
          }

          if (this.resumeHint.length > 0) {
            Text(this.resumeHint)
              .fontSize(15).fontWeight(600).fontColor(Color.White)
              .textAlign(TextAlign.Center).lineHeight(22)
              .backgroundColor('#BF000000').borderRadius(18)
              .padding({ left: 20, right: 20, top: 12, bottom: 12 })
          }
          if (this.showEpisodes) {
            this.EpisodeSheet()
          }
          if (this.showMore) {
            this.PlaybackMoreSheet()
          }
        }
        .width('100%').height('100%')
      }
    }
    .width('100%').height('100%').backgroundColor(COLOR_DARK_STAGE)
  }
}
