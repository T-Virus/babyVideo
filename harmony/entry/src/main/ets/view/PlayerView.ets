import webview from '@ohos.web.webview';
import {
  CollectionItem, EpisodeItem, GateContext, GateData, PlaybackManifest,
  PlaybackQuality, SettingsProfile, emptySettings
} from '../common/Models';
import {
  fmtClock, isStreamable, isBlockedExternalEmbed,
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
  saveWatchProgress
} from '../common/WatchProgress';
import {
  getPlayerQuality, setPlayerQuality, getPlayerSpeed
} from '../common/Prefs';
import { KpCover, KpIcon, KpRoot, KpStateCard, KpSubSky, KpSubTop, kpFmtDur } from './KpUi';
import { kidCatOfCollection } from './KidV3';
import { KP_INK_MUTED, KP_INK_SOFT, KP_INK_STRONG } from '../common/Theme';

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
  @StorageProp('winWidth') winWidth: number = 360;
  @StorageProp('winHeight') winHeight: number = 640;
  @Prop @Watch('onEpisodeIdChanged') episodeId: string = '';
  @Prop episode: EpisodeItem = {
    id: '', collectionId: '', no: 1, title: '', duration: 0, pace: '慢', file: '', source: '', playable: false
  };
  @Prop collection: CollectionItem = {
    id: '', title: '', desc: '', cat: [], zones: [], minAge: 0, maxAge: 0, pace: '慢',
    orientation: 'landscape', cover: '', emoji: '🎬', from: '#FFEFB9', to: '#F6CFBB', source: '', playable: false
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
  @State autoNext: boolean = true;
  @State seeking: boolean = false;
  @State resumeHint: string = '';
  @State mediaDurationSec: number = 0;
  @State controlsVisible: boolean = true;
  @State embedPosterStage: number = 0;
  @State buffering: boolean = false;
  @State manifest: PlaybackManifest | null = null;
  @State qualityId: string = 'auto';
  @State speed: number = 1;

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
    this.showEpisodes = false;
    void this.loadManifest();
    // 本机上次观看位置：仅未完成且超过 3 秒时续播；平台内嵌无法定位，跳过续播
    const saved = this.isEmbed() ? null : getWatchProgress(this.episode.id);
    this.pendingResumeSec = saved !== null && !isProgressCompleted(saved) &&
      saved.posSec >= RESUME_MIN_SEC ? saved.posSec : 0;
    this.progressSec = this.pendingResumeSec;
    this.lastPos = this.pendingResumeSec;
    this.resumed = false;
    this.seeking = false;
    this.buffering = false;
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

  // 服务端代理彻底失败时的客户端直连源（如央视 CDN，公网主机出口 IP 可能被拒）；
  // 与 Web lib/playback-source.ts、Android Core.cctvClientFallback 一致，
  // 央视坏流/被拒线路先改写为腾讯云 /asp/hls/850/ 稳定线路再直连，避免网宿 enc/enc2 花屏
  private cctvClientFallback(stream: string): string {
    if (stream.length === 0) {
      return '';
    }
    const mh: RegExpMatchArray | null = stream.match(/^https?:\/\/([^/?#]+)([^?#]*)(\?[^#]*)?/i);
    if (mh === null) {
      return stream;
    }
    const host: string = mh[1].toLowerCase();
    const suffixes: string[] = ['cntv.cn', 'cntv.com', 'cctv.cn', 'cdn20.com', 'lxdns.com', 'qcloudcdn.com', 'kcdnvip.com'];
    let hostMatch: boolean = false;
    for (let i = 0; i < suffixes.length; i++) {
      const s: string = suffixes[i];
      if (host === s || host.endsWith('.' + s)) {
        hostMatch = true;
        break;
      }
    }
    if (!hostMatch) {
      return stream;
    }
    const path: string = mh[2];
    const mp: RegExpMatchArray | null = path.match(/\/asp\/(?:(?:h5e|enc|enc2|hlsaudio)\/hls|hls)\/(.+)$/i);
    if (mp === null) {
      return stream;
    }
    const brokenPath: boolean = /\/asp\/(?:h5e|enc|enc2|hlsaudio)\/hls\//i.test(path);
    if (!brokenPath && !host.endsWith('cdn20.com')) {
      return stream;
    }
    const tail: string = mp[1];
    const mainMatch: RegExpMatchArray | null = tail.match(/^main\/(.+)\/main\.m3u8$/i);
    if (mainMatch !== null) {
      return 'https://newcntv.qcloudcdn.com/asp/hls/850/' + mainMatch[1] + '/850.m3u8';
    }
    const query: string = mh[3] !== undefined ? mh[3] : '';
    return 'https://newcntv.qcloudcdn.com/asp/hls/' + tail + query;
  }

  private directStream(): string {
    const s: string | undefined = this.episode.videoStream;
    if (s !== undefined && (s.startsWith('http://') || s.startsWith('https://'))) {
      return this.cctvClientFallback(s);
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

  private showControls(): void {
    this.controlsVisible = true;
    if (this.hideTimerId >= 0) {
      clearTimeout(this.hideTimerId);
    }
    this.hideTimerId = setTimeout(() => {
      if (!this.showEpisodes) {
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

  private initialSheetRange(): number {
    const rs: EpisodeRange<EpisodeItem>[] = episodeRanges<EpisodeItem>(
      this.collectionEpisodes(), (e: EpisodeItem) => e.no);
    if (rs.length === 0) {
      return 0;
    }
    const idx: number = episodeRangeIndex(rs, this.episode.no);
    return idx >= 0 ? idx + 1 : 0;
  }

  private progressPct(): number {
    const total: number = this.durationSec();
    if (total <= 0) {
      return 0;
    }
    const p: number = Math.round(this.progressSec * 100 / total);
    if (p < 0) {
      return 0;
    }
    return p > 100 ? 100 : p;
  }

  // ---------- 界面 ----------

  private isCompact(): boolean {
    // 播放页始终全屏铺满（手机/平板、横屏/竖屏），不再套进 1536×1024 缩放舞台
    return true;
  }

  // 横屏播放（手机与平板通用）：底部左侧上一集/播放/下一集，右侧选故事，选集从右侧抽屉滑出
  private isCompactLandscape(): boolean {
    return this.winWidth > this.winHeight;
  }

  // 手机横屏控制栏：全宽进度条 + 时间，底部一行左控制按钮、右「选故事」
  @Builder LandscapeControls() {
    Column() {
      // 进度条
      Stack({ alignContent: Alignment.Start }) {
        Stack()
          .width('100%')
          .height(6)
          .borderRadius(99)
          .backgroundColor('#3DFFFFFF')
          .align(Alignment.Start)
        Stack()
          .width(this.fillWidth())
          .height(6)
          .borderRadius(99)
          .linearGradient({ angle: 90, colors: [['#FFD47E', 0.0], ['#FF9366', 1.0]] })
          .align(Alignment.Start)
        Stack()
          .width(14)
          .height(14)
          .borderRadius(999)
          .backgroundColor('#FFF9EF')
          .shadow({ radius: 10, color: '#59000000', offsetX: 0, offsetY: 3 })
          .align(Alignment.Start)
          .offset({ x: this.knobX(true, true), y: 0 })
      }
      .width('100%')
      .height(20)

      Row() {
        Text(fmtClock(Math.round(this.progressSec)))
          .fontSize(11.5)
          .fontWeight(800)
          .fontColor('#D1FFFFFF')
        Blank()
        Text(fmtClock(Math.round(this.durationSec())))
          .fontSize(11.5)
          .fontWeight(800)
          .fontColor('#D1FFFFFF')
      }
      .width('100%')

      Row() {
        // 左侧：上一集 / 播放 / 下一集
        Row() {
          Stack({ alignContent: Alignment.Center }) {
            KpIcon({ kind: 'prev', iconColor: '#FFFFFF', iconSize: 20 })
          }
          .width(42)
          .height(42)
          .borderRadius(999)
          .backgroundColor('#24FFFFFF')
          .border({ width: 1, color: '#33FFFFFF' })
          .opacity(this.prevEpisode() !== null ? 1 : 0.32)
          .onClick(() => {
            const p: EpisodeItem | null = this.prevEpisode();
            if (p !== null) {
              this.showControls();
              this.switchToEpisode(p.id);
            }
          })

          Stack({ alignContent: Alignment.Center }) {
            Stack({ alignContent: Alignment.Center }) {
              KpIcon({
                kind: this.mainIcon(),
                iconColor: '#42200F',
                iconSize: 24
              })
            }
            .offset({ x: this.mainIcon() === 'play' ? 2 : 0, y: 0 })
          }
          .width(54)
          .height(54)
          .borderRadius(999)
          .linearGradient({ angle: 180, colors: [['#FFB184', 0.0], ['#FF8C60', 1.0]] })
          .shadow({ radius: 12, color: '#FFD66642', offsetX: 0, offsetY: 6 })
          .margin({ left: 12, right: 12 })
          .onClick(() => {
            this.showControls();
            this.toggle();
          })

          Stack({ alignContent: Alignment.Center }) {
            KpIcon({ kind: 'next', iconColor: '#FFFFFF', iconSize: 20 })
          }
          .width(42)
          .height(42)
          .borderRadius(999)
          .backgroundColor('#24FFFFFF')
          .border({ width: 1, color: '#33FFFFFF' })
          .opacity(this.nextEpisode() !== null ? 1 : 0.32)
          .onClick(() => {
            const n: EpisodeItem | null = this.nextEpisode();
            if (n !== null) {
              this.showControls();
              this.switchToEpisode(n.id);
            }
          })
        }
        .alignItems(VerticalAlign.Center)

        Blank()

        // 右侧：选故事
        Row() {
          KpIcon({ kind: 'episodes', iconColor: '#FFF9EF', iconSize: 18 })
          Text('选故事')
            .fontSize(14)
            .fontWeight(900)
            .fontColor('#FFF9EF')
            .margin({ left: 7 })
        }
        .height(44)
        .padding({ left: 18, right: 18 })
        .borderRadius(999)
        .backgroundColor('#1FFFFFFF')
        .border({ width: 1, color: '#3DFFFFFF' })
        .alignItems(VerticalAlign.Center)
        .onClick(() => {
          this.showControls();
          this.showEpisodes = true;
        })
      }
      .width('100%')
      .alignItems(VerticalAlign.Center)
      .margin({ top: 8 })
    }
    .width('100%')
    .padding({ left: 22, right: 22, top: 26, bottom: 10 })
    .alignItems(HorizontalAlign.Center)
    .linearGradient({
      angle: 180,
      colors: [['#00090705', 0.0], ['#B8090705', 0.5], ['#ED090705', 1.0]]
    })
  }

  private coverUrl(): string {
    const c: string = this.episode.cover ?? '';
    return c.length > 0 ? c : this.collection.cover;
  }

  private fallbackArt(): string {
    return kidCatOfCollection(this.collection.cat).art;
  }

  private subTitle(): string {
    if (this.episode.id.length === 0) {
      return '找不到这一集';
    }
    if (this.gate === 'failed') {
      return '暂时无法连接服务端';
    }
    return '这一集暂时不能看';
  }

  private subDesc(): string {
    if (this.episode.id.length === 0) {
      return '可能已被删除或链接有误，回去挑别的故事吧。';
    }
    if (this.gate === 'failed') {
      return this.gateError;
    }
    return '换个适合宝宝的动画吧。';
  }

  private subPrimary(): string {
    if (this.episode.id.length === 0) {
      return '返回';
    }
    if (this.gate === 'failed') {
      return '重新试试';
    }
    return '返回合集';
  }

  private subGhost(): string {
    if (this.episode.id.length === 0) {
      return '';
    }
    if (this.gate === 'failed') {
      return '返回';
    }
    return '返回首页';
  }

  private onSubPrimary(): void {
    if (this.episode.id.length > 0 && this.gate === 'failed') {
      this.evaluate();
      return;
    }
    this.onBack();
  }

  // ---------- 状态子页（找不到这一集 / 无法连接服务端 / 暂时不能看） ----------

  @Builder SubBody(compact: boolean) {
    Stack({ alignContent: Alignment.TopStart }) {
      KpSubSky({ compact: compact })
      Column() {
        KpSubTop({
          compact: compact,
          eyebrow: '播放',
          title: this.subTitle(),
          showParent: false,
          onBack: () => {
            this.onBack();
          }
        })
        Column() {
          Stack({ alignContent: Alignment.Center }) {
            KpStateCard({
              compact: compact,
              artKey: 'moon',
              artKind: 'error',
              title: this.subTitle(),
              desc: this.subDesc(),
              primaryLabel: this.subPrimary(),
              ghostLabel: this.subGhost(),
              onPrimary: () => {
                this.onSubPrimary();
              },
              onGhost: () => {
                this.onBack();
              }
            })
          }
          .width('100%')
          .layoutWeight(1)
          .padding({
            left: compact ? 24 : 40,
            right: compact ? 24 : 40,
            top: compact ? 24 : 40,
            bottom: compact ? 24 : 40
          })
        }
        .width('100%')
        .layoutWeight(1)
        .borderRadius({ topLeft: compact ? 28 : 48, topRight: compact ? 28 : 48 })
        .clip(true)
        .linearGradient({ angle: 180, colors: [['#FFFCF5', 0.0], ['#FFF9F0', 1.0]] })
      }
      .width('100%')
      .height('100%')
    }
    .width('100%')
    .height('100%')
  }

  // ---------- 画面内反馈层 ----------

  @Builder FeedbackError(compact: boolean) {
    Column() {
      KpIcon({ kind: 'retry', iconColor: '#D1FFFFFF', iconSize: compact ? 38 : 54 })
      Text('视频加载失败')
        .fontSize(compact ? 18 : 28)
        .fontWeight(900)
        .fontColor('#FFFFFF')
        .margin({ top: compact ? 10 : 16 })
      Text('点击画面重试')
        .fontSize(compact ? 12.5 : 18)
        .fontWeight(600)
        .fontColor('#BFFFFFFF')
        .margin({ top: compact ? 4 : 8 })
    }
    .width('100%')
    .height('100%')
    .justifyContent(FlexAlign.Center)
    .alignItems(HorizontalAlign.Center)
    .backgroundColor('#940C0907')
    .onClick(() => {
      this.toggle();
    })
  }

  @Builder FeedbackLoading(compact: boolean) {
    Column() {
      LoadingProgress()
        .width(compact ? 26 : 36)
        .height(compact ? 26 : 36)
        .color('#FFB688')
      Text('视频加载中…')
        .fontSize(compact ? 18 : 28)
        .fontWeight(900)
        .fontColor('#FFFFFF')
        .margin({ top: compact ? 10 : 16 })
    }
    .width('100%')
    .height('100%')
    .justifyContent(FlexAlign.Center)
    .alignItems(HorizontalAlign.Center)
    .backgroundColor('#940C0907')
  }

  @Builder FeedbackBuffer(compact: boolean) {
    Stack({ alignContent: Alignment.Center }) {
      Row() {
        LoadingProgress()
          .width(compact ? 16 : 24)
          .height(compact ? 16 : 24)
          .color('#FFB688')
        Text('缓冲中…')
          .fontSize(compact ? 13.5 : 20)
          .fontWeight(800)
          .fontColor('#FFFFFF')
          .margin({ left: compact ? 8 : 12 })
      }
      .height(compact ? 40 : 56)
      .padding({ left: compact ? 16 : 26, right: compact ? 16 : 26 })
      .borderRadius(999)
      .backgroundColor('#B8120D0A')
      .alignItems(VerticalAlign.Center)
    }
    .width('100%')
    .height('100%')
  }

  @Builder PausedBadge(compact: boolean) {
    Stack() {
      Stack({ alignContent: Alignment.Center }) {
        KpIcon({ kind: 'play', iconColor: '#FFFFFF', iconSize: compact ? 30 : 46 })
      }
      .width(compact ? 74 : 112)
      .height(compact ? 74 : 112)
      .borderRadius(999)
      .backgroundColor('#7A140E0A')
      .border({ width: compact ? 1 : 2, color: '#47FFFFFF' })
      .offset({ x: compact ? 2 : 3 })
    }
    .width('100%')
    .height('100%')
  }

  @Builder GateChecking(compact: boolean) {
    Column() {
      LoadingProgress()
        .width(compact ? 30 : 40)
        .height(compact ? 30 : 40)
        .color('#FFB688')
      Text('正在确认今天能不能看…')
        .fontSize(compact ? 15 : 22)
        .fontWeight(800)
        .fontColor('#FFFFFF')
        .textAlign(TextAlign.Center)
        .margin({ top: 14 })
    }
    .width('100%')
    .height('100%')
    .justifyContent(FlexAlign.Center)
    .alignItems(HorizontalAlign.Center)
    .backgroundColor('#0F0C0A')
  }

  @Builder GateBlocked(compact: boolean) {
    Column() {
      Text(this.gateReason === 'daily' ? '今天的时间用完啦' : '这一集的时间到啦')
        .fontSize(compact ? 15 : 22)
        .fontWeight(800)
        .fontColor('#FFFFFF')
        .textAlign(TextAlign.Center)
    }
    .width('100%')
    .height('100%')
    .justifyContent(FlexAlign.Center)
    .alignItems(HorizontalAlign.Center)
    .backgroundColor('#0F0C0A')
  }

  // ---------- 模拟舞台 ----------

  @Builder SimStage(compact: boolean) {
    Stack({ alignContent: Alignment.TopStart }) {
      Stack()
        .width(120)
        .height(120)
        .borderRadius(999)
        .backgroundColor('#38FFFFFF')
        .align(Alignment.BottomStart)
        .offset({ x: -28, y: 36 })
      Stack()
        .width(92)
        .height(92)
        .borderRadius(999)
        .backgroundColor('#2EFFFFFF')
        .align(Alignment.TopEnd)
        .offset({ x: 22, y: -18 })
      if (this.playing) {
        Text('✨')
          .fontSize(26)
          .opacity(0.65)
          .margin({ left: 26, top: 22 })
        Text('⭐')
          .fontSize(24)
          .opacity(0.65)
          .align(Alignment.BottomEnd)
          .margin({ right: 28, bottom: 26 })
        Text('☁️')
          .fontSize(22)
          .opacity(0.6)
          .align(Alignment.TopEnd)
          .margin({ right: 64, top: 26 })
      }
      Text(this.stageEmoji())
        .fontSize(96)
        .opacity(this.playing ? 1 : 0.55)
        .align(Alignment.Center)
    }
    .width('100%')
    .height('100%')
    .linearGradient({ angle: 90, colors: [[this.stageFrom(), 0.0], [this.stageTo(), 1.0]] })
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

  // ---------- 内嵌舞台 ----------

  @Builder EmbedStage(compact: boolean) {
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
        Stack()
          .width('100%')
          .height(44)
          .align(Alignment.Top)
          .linearGradient({ angle: 180, colors: [['#E6000000', 1], ['#00000000', 0]] })
        Stack()
          .width('100%')
          .height(56)
          .align(Alignment.Bottom)
          .linearGradient({ angle: 180, colors: [['#00000000', 0], ['#E6000000', 1]] })

        // 透明点击层：禁止操作平台 UI，点击画面仅切换暂停/继续
        Stack()
          .width('100%')
          .height('100%')
          .onClick(() => {
            this.toggle();
          })
      } else {
        if (this.embedPoster().length > 0) {
          Image(this.embedPoster())
            .width('100%')
            .height('100%')
            .objectFit(ImageFit.Cover)
            .onError(() => {
              this.embedPosterStage += 1;
            })
        } else {
          Stack()
            .width('100%')
            .height('100%')
            .linearGradient({ angle: 90, colors: [[this.stageFrom(), 0.0], [this.stageTo(), 1.0]] })
          Text(this.stageEmoji())
            .fontSize(72)
            .fontColor('#FFFFFF')
        }
        Column() {
          Row() {
            Text('▶')
              .fontSize(20)
              .fontWeight(FontWeight.Bold)
              .fontColor('#FFFFFF')
          }
          .width(48)
          .height(48)
          .justifyContent(FlexAlign.Center)
          .backgroundColor('#73000000')
          .borderRadius(24)
        }
        .width('100%')
        .height('100%')
        .justifyContent(FlexAlign.Center)
        .backgroundColor('#40000000')
        .onClick(() => {
          this.toggle();
        })
      }
    }
    .width('100%')
    .height('100%')
  }

  // ---------- 真实视频 ----------

  @Builder RealStage(compact: boolean) {
    Stack({ alignContent: Alignment.Center }) {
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
          this.buffering = false;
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
          this.buffering = true;
        })
        .onSeeked(() => {
          this.seeking = false;
          this.buffering = false;
          this.lastPos = this.progressSec;
          this.saveProgress(false);
        })
        .onUpdate((event?: VideoTimeEvent) => {
          if (event !== undefined && !this.seeking) {
            this.progressSec = event.time;
            this.buffering = false;
          }
        })
        .onFinish(() => {
          this.buffering = false;
          this.finish('done');
        })
        .onError(() => {
          this.buffering = false;
          this.handleVideoError();
        })
        .onClick(() => {
          this.toggleControls();
        })
    }
    .width('100%')
    .height('100%')
    .backgroundColor('#000000')
  }

  @Builder StageSurface(compact: boolean) {
    Stack({ alignContent: Alignment.Center }) {
      if (this.gate === 'allow') {
        if (this.isEmbed()) {
          this.EmbedStage(compact)
        } else if (this.isReal()) {
          this.RealStage(compact)
        } else {
          this.SimStage(compact)
        }
        // 反馈层：失败 / 加载中 / 缓冲 / 暂停
        if (this.isReal() && this.mediaError.length > 0) {
          this.FeedbackError(compact)
        } else if (this.isReal() && this.mediaError.length === 0 && !this.mediaReady && this.playing) {
          this.FeedbackLoading(compact)
        } else if (this.isReal() && this.mediaError.length === 0 && this.mediaReady && this.buffering &&
          this.playing) {
          this.FeedbackBuffer(compact)
        }
        if (this.mediaError.length === 0 && !this.playing) {
          this.PausedBadge(compact)
        }
      }
      if (this.gate === 'checking') {
        this.GateChecking(compact)
      } else if (this.gate === 'blocked') {
        this.GateBlocked(compact)
      }
    }
    .width('100%')
    .height('100%')
  }

  // ---------- 顶部控制层 ----------

  private remainLabel(): string {
    const r: number = this.dailyLimitSec - this.localDailyUsed;
    if (this.settings.dailyLocked === true || (this.dailyLimitSec > 0 && r <= 0)) {
      return '今日时间已用完';
    }
    const mins: number = r > 0 ? Math.ceil(r / 60) : 0;
    return '今日还剩 ' + Math.max(1, mins).toString() + ' 分钟';
  }

  @Builder TopBar(compact: boolean) {
    Row() {
      Stack({ alignContent: Alignment.Center }) {
        KpIcon({ kind: 'back', iconColor: '#FFFFFF', iconSize: compact ? 22 : 32 })
      }
      .width(compact ? 44 : 66)
      .height(compact ? 44 : 66)
      .borderRadius(999)
      .backgroundColor('#24FFFFFF')
      .border({ width: 1, color: '#33FFFFFF' })
      .onClick(() => {
        this.onBack();
      })

      Column() {
        Text(this.collection.title)
          .fontSize(compact ? 11.5 : 17)
          .fontWeight(700)
          .fontColor('#B8FFFFFF')
          .maxLines(1)
          .textOverflow({ overflow: TextOverflow.Ellipsis })
        Text('第 ' + this.episode.no.toString() + ' 集 · ' + this.episode.title)
          .fontSize(compact ? 15 : 25)
          .fontWeight(900)
          .fontColor('#FFFFFF')
          .maxLines(1)
          .textOverflow({ overflow: TextOverflow.Ellipsis })
          .margin({ top: compact ? 2 : 4 })
      }
      .alignItems(compact ? HorizontalAlign.Start : HorizontalAlign.Center)
      .layoutWeight(1)
      .padding({ top: compact ? 2 : 4, left: compact ? 10 : 0 })

      Row() {
        Text(this.remainLabel())
          .fontSize(compact ? 11 : 17)
          .fontWeight(800)
          .fontColor('#FFF4E2')
          .maxLines(1)
      }
      .height(compact ? 30 : 46)
      .padding({ left: compact ? 10 : 18, right: compact ? 10 : 18 })
      .borderRadius(999)
      .backgroundColor('#7A18110C')
      .border({ width: 1, color: '#2EFFFFFF' })
      .margin({ left: compact ? 8 : 16, top: compact ? 4 : 8 })
      .justifyContent(FlexAlign.Center)
      .alignItems(VerticalAlign.Center)
    }
    .width('100%')
    .padding(compact
      ? { left: 12, right: 12, top: 12, bottom: 10 }
      : { left: 34, right: 34, top: 26, bottom: 0 })
    .alignItems(VerticalAlign.Top)
    .linearGradient({ angle: 180, colors: [['#B80A0806', 0.0], ['#000A0806', 1.0]] })
  }

  // ---------- 底部控制层 ----------

  private barW(compact: boolean, landscape: boolean = false): number {
    if (landscape) {
      return this.winWidth - 44;
    }
    return compact ? this.winWidth - 32 : 1116;
  }

  private knobX(compact: boolean, landscape: boolean = false): number {
    const knob: number = landscape ? 14 : (compact ? 18 : 24);
    const total: number = this.durationSec();
    let pct: number = total > 0 ? this.progressSec / total : 0;
    if (pct < 0) {
      pct = 0;
    }
    if (pct > 1) {
      pct = 1;
    }
    const x: number = (this.barW(compact, landscape) - knob) * pct;
    return x < 0 ? 0 : x;
  }

  private fillWidth(): string {
    const p: number = this.progressPct();
    const v: number = p < 0.5 ? 0.5 : p;
    return v.toString() + '%';
  }

  private mainIcon(): string {
    if (this.isReal() && this.mediaError.length > 0) {
      return 'retry';
    }
    return this.playing ? 'pause' : 'play';
  }

  @Builder Controls(compact: boolean) {
    Column() {
      // 上一集 · 播放/暂停（最大）· 下一集
      Row() {
        Stack({ alignContent: Alignment.Center }) {
          KpIcon({ kind: 'prev', iconColor: '#FFFFFF', iconSize: compact ? 22 : 32 })
        }
        .width(compact ? 48 : 76)
        .height(compact ? 48 : 76)
        .borderRadius(999)
        .backgroundColor('#24FFFFFF')
        .border({ width: 1, color: '#33FFFFFF' })
        .opacity(this.prevEpisode() !== null ? 1 : 0.32)
        .onClick(() => {
          const p: EpisodeItem | null = this.prevEpisode();
          if (p !== null) {
            this.showControls();
            this.switchToEpisode(p.id);
          }
        })

        Stack({ alignContent: Alignment.Center }) {
          Stack({ alignContent: Alignment.Center }) {
            KpIcon({
              kind: this.mainIcon(),
              iconColor: '#42200F',
              iconSize: compact ? 28 : 40
            })
          }
          .offset({ x: this.mainIcon() === 'play' ? (compact ? 2 : 3) : 0, y: 0 })
        }
        .width(compact ? 64 : 92)
        .height(compact ? 64 : 92)
        .borderRadius(999)
        .linearGradient({ angle: 180, colors: [['#FFB184', 0.0], ['#FF8C60', 1.0]] })
        .shadow({
          radius: compact ? 12 : 16,
          color: '#FFD66642',
          offsetX: 0,
          offsetY: compact ? 6 : 8
        })
        .margin({ left: compact ? 24 : 38, right: compact ? 24 : 38 })
        .onClick(() => {
          this.showControls();
          this.toggle();
        })

        Stack({ alignContent: Alignment.Center }) {
          KpIcon({ kind: 'next', iconColor: '#FFFFFF', iconSize: compact ? 22 : 32 })
        }
        .width(compact ? 48 : 76)
        .height(compact ? 48 : 76)
        .borderRadius(999)
        .backgroundColor('#24FFFFFF')
        .border({ width: 1, color: '#33FFFFFF' })
        .opacity(this.nextEpisode() !== null ? 1 : 0.32)
        .onClick(() => {
          const n: EpisodeItem | null = this.nextEpisode();
          if (n !== null) {
            this.showControls();
            this.switchToEpisode(n.id);
          }
        })
      }
      .width('100%')
      .justifyContent(FlexAlign.Center)
      .alignItems(VerticalAlign.Center)

      // 进度条：纯展示，不可拖动
      Stack({ alignContent: Alignment.Start }) {
        Stack()
          .width('100%')
          .height(compact ? 7 : 10)
          .borderRadius(99)
          .backgroundColor('#3DFFFFFF')
          .align(Alignment.Start)
        Stack()
          .width(this.fillWidth())
          .height(compact ? 7 : 10)
          .borderRadius(99)
          .linearGradient({ angle: 90, colors: [['#FFD47E', 0.0], ['#FF9366', 1.0]] })
          .align(Alignment.Start)
        Stack()
          .width(compact ? 18 : 24)
          .height(compact ? 18 : 24)
          .borderRadius(999)
          .backgroundColor('#FFF9EF')
          .shadow({ radius: 10, color: '#59000000', offsetX: 0, offsetY: 3 })
          .align(Alignment.Start)
          .offset({ x: this.knobX(compact), y: 0 })
      }
      .width('100%')
      .height(compact ? 24 : 28)
      .margin({ top: compact ? 10 : 16 })

      Row() {
        Text(fmtClock(Math.round(this.progressSec)))
          .fontSize(compact ? 12 : 17)
          .fontWeight(800)
          .fontColor('#C7FFFFFF')
        Blank()
        Text(fmtClock(Math.round(this.durationSec())))
          .fontSize(compact ? 12 : 17)
          .fontWeight(800)
          .fontColor('#C7FFFFFF')
      }
      .width('100%')
      .margin({ top: 2 })

      // 选故事胶囊
      Row() {
        KpIcon({ kind: 'episodes', iconColor: '#FFF9EF', iconSize: compact ? 18 : 24 })
        Text('选故事')
          .fontSize(compact ? 14 : 20)
          .fontWeight(900)
          .fontColor('#FFF9EF')
          .margin({ left: compact ? 7 : 10 })
      }
      .height(compact ? 42 : 56)
      .padding({ left: compact ? 20 : 30, right: compact ? 20 : 30 })
      .justifyContent(FlexAlign.Center)
      .alignItems(VerticalAlign.Center)
      .borderRadius(999)
      .backgroundColor('#1FFFFFFF')
      .border({ width: 1, color: '#3DFFFFFF' })
      .margin({ top: compact ? 8 : 12 })
      .onClick(() => {
        this.showControls();
        this.showEpisodes = true;
      })
    }
    .width('100%')
    .padding(compact
      ? { left: 16, right: 16, top: 46, bottom: 16 }
      : { left: 210, right: 210, top: 70, bottom: 24 })
    .alignItems(HorizontalAlign.Center)
    .linearGradient({
      angle: 180,
      colors: [['#00090705', 0.0], ['#B8090705', 0.5], ['#ED090705', 1.0]]
    })
  }

  // ---------- 整页 ----------

  @Builder PlayerBody(compact: boolean) {
    Stack({ alignContent: Alignment.Center }) {
      Stack()
        .width('100%')
        .height('100%')
        .backgroundColor('#0F0C0A')
      if (this.coverUrl().length > 0) {
        Stack() {
          KpCover({
            serverBase: this.serverBase,
            cover: this.coverUrl(),
            artKey: this.fallbackArt(),
            radius: 0
          })
        }
        .width('100%')
        .height('100%')
        .opacity(0.22)
      }
      Stack()
        .width('100%')
        .height('100%')
        .linearGradient({
          angle: 180,
          colors: [
            ['#990F0C0A', 0.0],
            ['#220F0C0A', 0.33],
            ['#660F0C0A', 0.66],
            ['#D90F0C0A', 1.0]
          ]
        })

      if (compact) {
        Stack() {
          this.StageSurface(true)
        }
        .width('100%')
        .height('100%')
      } else {
        Stack() {
          this.StageSurface(false)
        }
        .width(1240)
        .height(698)
        .borderRadius(34)
        .clip(true)
        .backgroundColor('#191411')
        .border({ width: 1, color: '#14FFFFFF' })
        .shadow({ radius: 26, color: '#8C000000', offsetX: 0, offsetY: 10 })
        .offset({ x: 0, y: -12 })
      }

      if (this.controlsVisible && !this.showEpisodes) {
        Stack() {
          this.TopBar(compact)
        }
        .width('100%')
        .align(Alignment.Top)

        Stack() {
          if (this.isCompactLandscape()) {
            this.LandscapeControls()
          } else {
            this.Controls(compact)
          }
        }
        .width('100%')
        .align(Alignment.Bottom)
      } else if (!this.showEpisodes) {
        Row() {
          Text('轻点画面显示控制栏')
            .fontSize(compact ? 11.5 : 15)
            .fontWeight(700)
            .fontColor('#9EFFFFFF')
            .textAlign(TextAlign.Center)
        }
        .width('100%')
        .justifyContent(FlexAlign.Center)
        .align(Alignment.Bottom)
        .margin({ bottom: compact ? 10 : 22 })
      }

      if (this.resumeHint.length > 0) {
        Row() {
          Text(this.resumeHint)
            .fontSize(compact ? 12.5 : 19)
            .fontWeight(800)
            .fontColor('#FFF9EF')
            .maxLines(1)
        }
        .height(compact ? 36 : 52)
        .padding({ left: compact ? 14 : 24, right: compact ? 14 : 24 })
        .justifyContent(FlexAlign.Center)
        .alignItems(VerticalAlign.Center)
        .borderRadius(999)
        .backgroundColor('#C7140E0A')
        .align(Alignment.Top)
        .margin({ top: compact ? 64 : 26 })
      }

      if (this.showEpisodes) {
        PlayerEpisodeSheet({
          compact: compact,
          serverBase: this.serverBase,
          collection: this.collection,
          episodes: this.collectionEpisodes(),
          currentEpisodeId: this.episode.id,
          initialRange: this.initialSheetRange(),
          mode: 'player',
          drawer: this.isCompactLandscape(),
          onClose: () => {
            this.showEpisodes = false;
            this.showControls();
          },
          onPick: (ep: EpisodeItem): void => {
            this.showEpisodes = false;
            this.switchToEpisode(ep.id);
          }
        })
      }
    }
    .width('100%')
    .height('100%')
    .backgroundColor('#0F0C0A')
  }

  build() {
    if (this.episode.id.length === 0 || this.gate === 'failed' || this.gate === 'invisible') {
      KpRoot({ phoneFullScreen: true }) {
        if (this.isCompact()) {
          this.SubBody(true)
        } else {
          this.SubBody(false)
        }
      }
    } else {
      KpRoot({ phoneFullScreen: true }) {
        if (this.isCompact()) {
          this.PlayerBody(true)
        } else {
          this.PlayerBody(false)
        }
      }
    }
  }
}

// ============================================================
// 播放器选集面板（对齐 Web components/kid-proto/ui.tsx EpisodeSheet
// 与 Android ui/KidEpisodeSheet.kt）：竖屏/宽屏为底部面板，手机横屏为右侧抽屉
// （上方分集选择下拉 + 下方滚动列表）。
// ============================================================

@Component
struct PlayerEpisodeSheet {
  @StorageProp('winHeight') winHeight: number = 640;
  @StorageProp('winWidth') winWidth: number = 360;
  @Prop compact: boolean = false;
  @Prop drawer: boolean = false;
  @Prop serverBase: string = '';
  @Prop collection: CollectionItem = {
    id: '', title: '', desc: '', cat: [], zones: [], minAge: 0, maxAge: 0, pace: '慢',
    orientation: 'landscape', cover: '', emoji: '🎬', from: '#FFEFB9', to: '#F6CFBB', source: '', playable: false
  };
  @Prop episodes: EpisodeItem[] = [];
  @Prop currentEpisodeId: string = '';
  @Prop initialRange: number = 0;
  @Prop mode: string = 'player';
  @Prop progressRevision: number = 0;
  @State tab: number = 0;
  @State menuOpen: boolean = false;
  onClose: () => void = () => {};
  onPick: (ep: EpisodeItem) => void = () => {};

  aboutToAppear(): void {
    const rs: EpisodeRange<EpisodeItem>[] = this.ranges();
    let init: number = 0;
    if (this.initialRange > 0) {
      init = this.initialRange;
    } else if (this.currentEpisodeId.length > 0) {
      for (let i: number = 0; i < this.episodes.length; i++) {
        if (this.episodes[i].id === this.currentEpisodeId) {
          const idx: number = episodeRangeIndex(rs, this.episodes[i].no);
          init = idx >= 0 ? idx + 1 : 0;
          break;
        }
      }
    }
    if (init < 0) {
      init = 0;
    }
    if (init > rs.length) {
      init = rs.length;
    }
    this.tab = init;
  }

  private ranges(): EpisodeRange<EpisodeItem>[] {
    return episodeRanges<EpisodeItem>(this.episodes, (e: EpisodeItem) => e.no);
  }

  private tabLabels(): string[] {
    const rs: EpisodeRange<EpisodeItem>[] = this.ranges();
    const out: string[] = ['全部'];
    for (let i: number = 0; i < rs.length; i++) {
      out.push(rs[i].label);
    }
    return out;
  }

  private listEps(): EpisodeItem[] {
    if (this.tab === 0) {
      return this.episodes;
    }
    const rs: EpisodeRange<EpisodeItem>[] = this.ranges();
    if (this.tab - 1 < rs.length && this.tab - 1 >= 0) {
      return rs[this.tab - 1].items;
    }
    return this.episodes;
  }

  private rows(): EpisodeItem[][] {
    const src: EpisodeItem[] = this.listEps();
    const size: number = this.compact ? 1 : 4;
    const out: EpisodeItem[][] = [];
    for (let i: number = 0; i < src.length; i += size) {
      const row: EpisodeItem[] = [];
      for (let j: number = i; j < i + size && j < src.length; j++) {
        row.push(src[j]);
      }
      out.push(row);
    }
    return out;
  }

  private fillers(n: number): number[] {
    const out: number[] = [];
    for (let i: number = n; i < 4; i++) {
      out.push(i);
    }
    return out;
  }

  private metaArt(): string {
    return kidCatOfCollection(this.collection.cat).art;
  }

  private epCover(ep: EpisodeItem): string {
    const c: string = ep.cover ?? '';
    return c.length > 0 ? c : this.collection.cover;
  }

  private flagOf(ep: EpisodeItem): string {
    const cur: boolean = this.currentEpisodeId === ep.id;
    if (cur) {
      return this.mode === 'player' ? '正在看' : '上次看到';
    }
    const p = getWatchProgress(ep.id);
    if (isProgressCompleted(p)) {
      return '已看完';
    }
    if (p !== null && p.posSec >= RESUME_MIN_SEC) {
      const dur: number = p.durationSec > 0 ? p.durationSec : ep.duration;
      if (dur > 0) {
        let pct: number = Math.round(p.posSec * 100 / dur);
        if (pct < 1) {
          pct = 1;
        }
        if (pct > 99) {
          pct = 99;
        }
        return '看到 ' + pct.toString() + '%';
      }
    }
    return '';
  }

  private panelH(): number {
    if (!this.compact) {
      return 820;
    }
    const h: number = this.winHeight * 0.78;
    return h > 660 ? 660 : h;
  }

  private drawerW(): number {
    const w: number = this.winWidth * 0.46;
    if (w < 300) {
      return 300;
    }
    if (w > 440) {
      return 440;
    }
    return w;
  }

  private currentRangeLabel(): string {
    const labels: string[] = this.tabLabels();
    return this.tab >= 0 && this.tab < labels.length ? labels[this.tab] : '全部';
  }

  @Builder TabPill(label: string, i: number, compact: boolean) {
    Row() {
      Text(label)
        .fontSize(compact ? 13.5 : 20)
        .fontWeight(900)
        .fontColor(i === this.tab ? '#42210F' : KP_INK_SOFT)
        .maxLines(1)
    }
    .height(compact ? 38 : 56)
    .constraintSize({ minWidth: compact ? 62 : 92 })
    .padding({ left: compact ? 13 : 22, right: compact ? 13 : 22 })
    .justifyContent(FlexAlign.Center)
    .alignItems(VerticalAlign.Center)
    .borderRadius(compact ? 13 : 18)
    .clip(true)
    .linearGradient({
      angle: 180,
      colors: i === this.tab
        ? [['#FFB688', 0.0], ['#FF9369', 1.0]]
        : [['#FFFDF8', 0.0], ['#FFFDF8', 1.0]]
    })
    .shadow({
      radius: compact ? 4 : 5,
      color: i === this.tab ? '#38DA6C47' : '#1A785028',
      offsetX: 0,
      offsetY: compact ? 4 : 5
    })
    .onClick(() => {
      this.tab = i;
    })
  }

  @Builder EpItem(ep: EpisodeItem, compact: boolean) {
    Row() {
      Stack({ alignContent: Alignment.Center }) {
        KpCover({
          serverBase: this.serverBase,
          cover: this.epCover(ep),
          artKey: this.metaArt(),
          radius: 0
        })
      }
      .width(compact ? 70 : 92)
      .height(compact ? 52 : 68)
      .borderRadius(compact ? 12 : 16)
      .clip(true)
      .backgroundColor('#EEF6E7')

      Column({ space: compact ? 2 : 5 }) {
        Text(ep.title)
          .fontSize(compact ? 13.5 : 18)
          .fontWeight(900)
          .fontColor(KP_INK_STRONG)
          .maxLines(1)
          .textOverflow({ overflow: TextOverflow.Ellipsis })
        Text('第 ' + ep.no.toString() + ' 集 · ' + kpFmtDur(ep.duration))
          .fontSize(compact ? 11 : 14)
          .fontWeight(700)
          .fontColor(KP_INK_MUTED)
          .maxLines(1)
          .textOverflow({ overflow: TextOverflow.Ellipsis })
        if (this.flagOf(ep).length > 0) {
          Row() {
            Text(this.flagOf(ep))
              .fontSize(compact ? 10 : 12)
              .fontWeight(900)
              .fontColor(this.currentEpisodeId === ep.id ? '#42210F' : '#46664B')
              .maxLines(1)
          }
          .height(compact ? 18 : 24)
          .padding({ left: compact ? 7 : 9, right: compact ? 7 : 9 })
          .borderRadius(999)
          .backgroundColor(this.currentEpisodeId === ep.id ? '#FF9166' : '#E8F2E2')
          .justifyContent(FlexAlign.Center)
          .alignItems(VerticalAlign.Center)
        }
      }
      .alignItems(HorizontalAlign.Start)
      .layoutWeight(1)
      .margin({ left: compact ? 9 : 12 })
    }
    .width('100%')
    .height(compact ? 66 : 88)
    .padding(compact
      ? { left: 7, right: 9, top: 7, bottom: 7 }
      : { left: 9, right: 12, top: 9, bottom: 9 })
    .borderRadius(compact ? 17 : 22)
    .backgroundColor(this.currentEpisodeId === ep.id ? '#FFF1E4' : '#FFFDF8')
    .border({
      width: this.currentEpisodeId === ep.id ? (compact ? 2 : 3) : 0,
      color: '#FFB283'
    })
    .alignItems(VerticalAlign.Center)
    .onClick(() => {
      this.onPick(ep);
    })
  }

  @Builder DrawerPanel() {
    Column() {
      // 标题行
      Row() {
        Text('挑一个小故事')
          .fontSize(20)
          .fontWeight(900)
          .fontColor(KP_INK_STRONG)
          .layoutWeight(1)
        Text('共 ' + this.episodes.length.toString() + ' 集')
          .fontSize(12.5)
          .fontWeight(800)
          .fontColor(KP_INK_MUTED)
      }
      .width('100%')
      .alignItems(VerticalAlign.Bottom)
      .margin({ top: 2, bottom: 12 })

      // 分集选择下拉
      Row() {
        Text('分集选择')
          .fontSize(11.5)
          .fontWeight(800)
          .fontColor(KP_INK_MUTED)
        Text(this.currentRangeLabel())
          .fontSize(14.5)
          .fontWeight(900)
          .fontColor(KP_INK_STRONG)
          .maxLines(1)
          .margin({ left: 8 })
          .layoutWeight(1)
        Text(this.menuOpen ? '▴' : '▾')
          .fontSize(13)
          .fontWeight(900)
          .fontColor(KP_INK_SOFT)
      }
      .width('100%')
      .height(46)
      .padding({ left: 14, right: 14 })
      .borderRadius(15)
      .backgroundColor('#FFFDF8')
      .border({ width: 1, color: '#F2E3D0' })
      .alignItems(VerticalAlign.Center)
      .onClick(() => {
        this.menuOpen = !this.menuOpen;
      })

      if (this.menuOpen) {
        Column({ space: 4 }) {
          ForEach(this.tabLabels(), (label: string, i: number) => {
            Row() {
              Text(label)
                .fontSize(14)
                .fontWeight(900)
                .fontColor(i === this.tab ? '#42210F' : KP_INK_SOFT)
                .maxLines(1)
                .layoutWeight(1)
              if (i === this.tab) {
                Text('✓')
                  .fontSize(14)
                  .fontWeight(900)
                  .fontColor('#42210F')
              }
            }
            .width('100%')
            .height(40)
            .padding({ left: 12, right: 12 })
            .borderRadius(11)
            .linearGradient({
              angle: 180,
              colors: i === this.tab
                ? [['#FFB688', 0.0], ['#FF9369', 1.0]]
                : [['#FFFDF8', 0.0], ['#FFFDF8', 1.0]]
            })
            .alignItems(VerticalAlign.Center)
            .onClick(() => {
              this.tab = i;
              this.menuOpen = false;
            })
          }, (label: string, i: number) => i.toString() + label)
        }
        .width('100%')
        .padding(6)
        .margin({ top: 6 })
        .borderRadius(16)
        .backgroundColor('#FFFDF8')
        .border({ width: 1, color: '#F2E3D0' })
      }

      // 下方分集列表
      Scroll() {
        Column({ space: 8 }) {
          ForEach(this.listEps(), (ep: EpisodeItem) => {
            this.EpItem(ep, true)
          }, (ep: EpisodeItem) => ep.id)
        }
        .width('100%')
        .padding({ top: 2, bottom: 8 })
      }
      .width('100%')
      .layoutWeight(1)
      .margin({ top: 10 })
      .align(Alignment.Top)
      .scrollBar(BarState.Off)
      .edgeEffect(EdgeEffect.None)

      // 关闭
      Row() {
        Text('关　闭')
          .fontSize(16)
          .fontWeight(900)
          .fontColor('#3F5F47')
      }
      .width('100%')
      .height(46)
      .margin({ top: 8 })
      .justifyContent(FlexAlign.Center)
      .alignItems(VerticalAlign.Center)
      .borderRadius(16)
      .linearGradient({ angle: 180, colors: [['#EAF3E4', 0.0], ['#DDECD4', 1.0]] })
      .onClick(() => {
        this.onClose();
      })
    }
    .width(this.drawerW())
    .height('100%')
    .padding({ left: 18, right: 16, top: 16, bottom: 16 })
    .borderRadius({ topLeft: 28, bottomLeft: 28 })
    .clip(true)
    .linearGradient({ angle: 180, colors: [['#FFF9EF', 0.0], ['#FFF6E8', 1.0]] })
  }

  build() {
    Stack({ alignContent: Alignment.Bottom }) {
      Stack()
        .width('100%')
        .height('100%')
        .backgroundColor('#94261A10')
        .onClick(() => {
          this.onClose();
        })

      if (this.drawer) {
        Row() {
          this.DrawerPanel()
        }
        .width('100%')
        .height('100%')
        .justifyContent(FlexAlign.End)
      } else {
      Column() {
        // 拖动条
        Stack()
          .width(this.compact ? 42 : 64)
          .height(this.compact ? 5 : 7)
          .borderRadius(99)
          .backgroundColor('#D8C7B0')

        // 标题行
        Row() {
          Text('挑一个小故事')
            .fontSize(this.compact ? 20 : 34)
            .fontWeight(900)
            .fontColor(KP_INK_STRONG)
            .layoutWeight(1)
          Text('共 ' + this.episodes.length.toString() + ' 集')
            .fontSize(this.compact ? 12.5 : 19)
            .fontWeight(800)
            .fontColor(KP_INK_MUTED)
        }
        .width('100%')
        .padding({
          left: this.compact ? 2 : 4,
          right: this.compact ? 2 : 4,
          bottom: this.compact ? 10 : 12
        })
        .margin({ top: this.compact ? 9 : 12 })
        .alignItems(VerticalAlign.Bottom)

        // 分段 Tab
        Scroll() {
          Row({ space: this.compact ? 7 : 10 }) {
            ForEach(this.tabLabels(), (label: string, i: number) => {
              this.TabPill(label, i, this.compact)
            }, (label: string, i: number) => i.toString() + label)
          }
          .padding({
            left: this.compact ? 1 : 2,
            right: this.compact ? 1 : 2,
            bottom: this.compact ? 10 : 14
          })
        }
        .width('100%')
        .scrollable(ScrollDirection.Horizontal)
        .scrollBar(BarState.Off)
        .edgeEffect(EdgeEffect.None)

        // 分集列表
        Scroll() {
          Column({ space: this.compact ? 8 : 12 }) {
            ForEach(this.rows(), (row: EpisodeItem[], ri: number) => {
              Row({ space: this.compact ? 8 : 12 }) {
                ForEach(row, (ep: EpisodeItem) => {
                  Stack() {
                    this.EpItem(ep, this.compact)
                  }
                  .layoutWeight(1)
                }, (ep: EpisodeItem) => ep.id)
                if (!this.compact && row.length < 4) {
                  ForEach(this.fillers(row.length), (f: number) => {
                    Stack()
                      .layoutWeight(1)
                      .height(1)
                  }, (f: number) => f.toString())
                }
              }
              .width('100%')
              .alignItems(VerticalAlign.Top)
            }, (row: EpisodeItem[], ri: number) => ri.toString())
          }
          .width('100%')
          .padding({
            left: this.compact ? 1 : 2,
            right: this.compact ? 1 : 2,
            top: this.compact ? 1 : 2,
            bottom: this.compact ? 8 : 12
          })
        }
        .width('100%')
        .layoutWeight(1)
        .align(Alignment.Top)
        .scrollBar(BarState.Off)
        .edgeEffect(EdgeEffect.None)

        // 关闭
        Row() {
          Text('关　闭')
            .fontSize(this.compact ? 16 : 23)
            .fontWeight(900)
            .fontColor('#3F5F47')
        }
        .width('100%')
        .height(this.compact ? 46 : 64)
        .margin({ left: this.compact ? 2 : 4, right: this.compact ? 2 : 4, top: this.compact ? 8 : 12 })
        .justifyContent(FlexAlign.Center)
        .alignItems(VerticalAlign.Center)
        .borderRadius(this.compact ? 16 : 22)
        .linearGradient({ angle: 180, colors: [['#EAF3E4', 0.0], ['#DDECD4', 1.0]] })
        .onClick(() => {
          this.onClose();
        })
      }
      .width('100%')
      .height(this.panelH())
      .padding({
        left: this.compact ? 14 : 38,
        right: this.compact ? 14 : 38,
        top: this.compact ? 12 : 16,
        bottom: this.compact ? 14 : 24
      })
      .borderRadius({ topLeft: this.compact ? 28 : 46, topRight: this.compact ? 28 : 46 })
      .clip(true)
      .linearGradient({ angle: 180, colors: [['#FFF9EF', 0.0], ['#FFF6E8', 1.0]] })
      }
    }
    .width('100%')
    .height('100%')
  }
}
