import webview from '@ohos.web.webview';
import { CollectionItem, EpisodeItem, GateContext, GateData, SettingsProfile, emptySettings } from '../common/Models';
import { fmtClock, fmtDuration, fmtMinutesCn, isStreamable } from '../common/Core';
import { ApiError, BabyApi } from '../common/Api';
import {
  getAutoNext,
  getWatchProgress,
  isProgressCompleted,
  nextPlayableEpisode,
  RESUME_MIN_SEC,
  saveWatchProgress,
  setAutoNext
} from '../common/WatchProgress';
import { CoverTile } from './Adaptive';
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
    orientation: 'landscape', cover: '', emoji: '🎬', from: '#FFF3E4', to: '#D9EBFF', source: '', playable: false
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
  @State stageAreaW: number = 0;
  @State stageAreaH: number = 0;
  @State orientation: string = 'landscape';
  @State showEpisodes: boolean = false;
  @State autoNext: boolean = true;
  @State seeking: boolean = false;
  @State resumeHint: string = '';
  @State mediaDurationSec: number = 0;
  @State controlsVisible: boolean = true;
  @State tipVisible: boolean = false;
  @State tipText: string = '';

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
    this.orientation = this.episode.orientation !== undefined && this.episode.orientation.length > 0
      ? this.episode.orientation
      : this.collection.orientation;
    this.autoNext = getAutoNext();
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
    this.videoSrc = this.realUrl();
    this.showControls();
    this.evaluate();
  }

  // 自动连播切换分集时，父组件 episodeId 变更会触发这里重新走闸门与起播流程
  private onEpisodeIdChanged(): void {
    this.clearTimer();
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
    const file: string = this.episode.file;
    return kind === 'hls' ||
      (stream !== undefined && stream.toLowerCase().indexOf('.m3u8') >= 0) ||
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

  // 服务端代理彻底失败时的客户端直连源（如央视 CDN，公网主机出口 IP 可能被拒）
  private directStream(): string {
    const s: string | undefined = this.episode.videoStream;
    if (s !== undefined && (s.startsWith('http://') || s.startsWith('https://'))) {
      return s;
    }
    return '';
  }

  private ratio(): number {
    return this.orientation === 'portrait' ? 9 / 16 : 16 / 9;
  }

  // 按可用区域等比缩放画面（横屏手机 / 平板 / 竖屏都不溢出顶栏与底部控制条）
  private fitWidth(): number {
    const ratio: number = this.ratio();
    if (this.stageAreaW <= 0 || this.stageAreaH <= 0) {
      return 0;
    }
    const maxW: number = this.stageAreaW - 16;
    const maxH: number = this.stageAreaH - 8;
    const w: number = Math.min(maxW, maxH * ratio);
    return w > 1 ? w : 1;
  }

  private fitHeight(): number {
    const w: number = this.fitWidth();
    return w > 0 ? w / this.ratio() : 0;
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
      ' · 今日剩余 ' + fmtMinutesCn(this.remainSec());
  }

  private showControls(): void {
    this.controlsVisible = true;
    if (this.hideTimerId >= 0) {
      clearTimeout(this.hideTimerId);
    }
    this.hideTimerId = setTimeout(() => {
      this.controlsVisible = false;
      this.tipVisible = false;
      this.hideTimerId = -1;
    }, 3000);
  }

  private toggleControls(): void {
    if (this.controlsVisible) {
      this.controlsVisible = false;
      this.tipVisible = false;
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
    this.videoSrc = this.realUrl();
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
      const base: string = this.realUrl();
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
    const embed: string = this.episode.videoEmbed ?? '';
    if (!this.embedFallback && (this.episode.videoKind ?? '') !== 'embed' && embed.length > 0) {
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
            Text('▶').fontSize(30).fontWeight(FontWeight.Bold).fontColor(Color.White)
          }
          .width(76).height(76).justifyContent(FlexAlign.Center)
          .backgroundColor(COLOR_PRIMARY).borderRadius(38)
        }
        .width('100%').height('100%').justifyContent(FlexAlign.Center)
        .backgroundColor('#59000000')
      }
    }
    .width(this.fitWidth())
    .height(this.fitHeight())
    .borderRadius(24)
    .clip(true)
    .linearGradient({ angle: 135, colors: [[this.stageFrom(), 0.0], [this.stageTo(), 1.0]] })
    .onClick(() => {
      this.toggleControls();
    })
  }

  private embedPoster(): string {
    const c: string | undefined = this.episode.cover;
    if (c === undefined || c.length === 0) {
      return '';
    }
    if (c.startsWith('http://') || c.startsWith('https://')) {
      return c;
    }
    return this.serverBase.replace(/\/+$/, '') + (c.startsWith('/') ? c : '/' + c);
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
          .width(this.fitWidth())
          .height(this.fitHeight())
          .borderRadius(24)
          .clip(true)

        // 上下渐变遮罩覆盖平台标题与底栏（与 Web strictMask 一致）
        Column() {}
          .width('100%').height(44)
          .align(Alignment.Top)
          .linearGradient({ angle: 180, colors: [['#FF0E141A', 1], ['#000E141A', 0]] })
        Column() {}
          .width('100%').height(56)
          .align(Alignment.Bottom)
          .linearGradient({ angle: 180, colors: [['#000E141A', 0], ['#FF0E141A', 1]] })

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
        } else {
          Column() {}
            .width('100%').height('100%')
            .linearGradient({ angle: 135, colors: [[this.stageFrom(), 0.0], [this.stageTo(), 1.0]] })
          Text(this.stageEmoji()).fontSize(72).fontColor(Color.White)
        }
        Column() {
          Row() {
            Text('▶').fontSize(30).fontWeight(FontWeight.Bold).fontColor(Color.White)
          }
          .width(76).height(76).justifyContent(FlexAlign.Center)
          .backgroundColor(COLOR_PRIMARY).borderRadius(38)
        }
        .width('100%').height('100%').justifyContent(FlexAlign.Center)
        .backgroundColor('#59000000')
      }
    }
    .width(this.fitWidth())
    .height(this.fitHeight())
    .borderRadius(24)
    .clip(true)
    .onClick(() => {
      this.toggleControls();
    })
  }

  @Builder
  Stage() {
    Stack({ alignContent: Alignment.Center }) {
      if (this.gate === 'allow' && this.stageAreaW > 0) {
        if (this.isEmbed()) {
          this.EmbedStage()
        } else if (this.isReal()) {
          Column() {
            Video({
              src: this.videoSrc,
              controller: this.videoController
            })
              .width(this.fitWidth())
              .height(this.fitHeight())
              .autoPlay(true)
              .controls(false)
              .loop(false)
              .objectFit(ImageFit.Contain)
              .borderRadius(24)
              .clip(true)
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
          .width(this.fitWidth()).height(this.fitHeight()).borderRadius(24).clip(true)

          if (this.mediaError.length > 0) {
            Column() {
              this.MediaErrorOverlay()
            }
            .width(this.fitWidth()).height(this.fitHeight()).borderRadius(24).clip(true)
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
    .width('100%').layoutWeight(1)
    .onAreaChange((_oldValue: Area, newValue: Area) => {
      const w: number = typeof newValue.width === 'number' ? newValue.width : 0;
      const h: number = typeof newValue.height === 'number' ? newValue.height : 0;
      if (w > 0 && h > 0 && (w !== this.stageAreaW || h !== this.stageAreaH)) {
        this.stageAreaW = w;
        this.stageAreaH = h;
      }
    })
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

  private sheetOrientation(e: EpisodeItem): string {
    return e.orientation !== undefined && e.orientation.length > 0 ? e.orientation : this.collection.orientation;
  }

  private sheetCoverWidth(e: EpisodeItem): number {
    return this.sheetOrientation(e) === 'portrait' ? 42 : 76;
  }

  private sheetCanPlay(e: EpisodeItem): boolean {
    return e.playable && e.file.length > 0;
  }

  @Builder
  EpisodeSheet() {
    Column() {
      Column() {
        Row() {
          Column() {
            Text('选集').fontSize(14).fontWeight(600).fontColor(COLOR_MUTED)
            Text(this.collection.title).fontSize(20).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
              .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
            Text('共 ' + this.collectionEpisodes().length.toString() + ' 集 · 点击分集立即切换' +
              (this.autoNext ? ' · 播完自动下一集' : ' · 自动下一集已关闭'))
              .fontSize(14).fontWeight(600).fontColor(COLOR_SUB).margin({ top: 2 })
          }
          .alignItems(HorizontalAlign.Start).layoutWeight(1)

          Row() {
            Text('✕').fontSize(18).fontWeight(FontWeight.Bold).fontColor(COLOR_SUB)
          }
          .width(48).height(48).justifyContent(FlexAlign.Center)
          .backgroundColor('#F1F5F9').borderRadius(24)
          .onClick(() => {
            this.showEpisodes = false;
          })
        }
        .width('100%').alignItems(VerticalAlign.Center)

        Scroll() {
          Column({ space: 10 }) {
            if (this.collectionEpisodes().length === 0) {
              Text('📼 这个合集还没有分集')
                .fontSize(16).fontColor(COLOR_SUB).padding({ top: 24, bottom: 24 })
            }
            ForEach(this.collectionEpisodes(), (e: EpisodeItem) => {
              Row() {
                Stack({ alignContent: Alignment.Center }) {
                  CoverTile({
                    serverBase: this.serverBase,
                    cover: e.cover !== undefined && e.cover.length > 0 ? e.cover : this.collection.cover,
                    emoji: e.emoji !== undefined && e.emoji.length > 0 ? e.emoji : this.collection.emoji,
                    from: e.from !== undefined ? e.from : this.collection.from,
                    to: e.to !== undefined ? e.to : this.collection.to,
                    orientation: this.sheetOrientation(e),
                    emojiSize: 18,
                    radius: 12
                  })
                }
                .width(this.sheetCoverWidth(e))

                Column() {
                  Text('第 ' + e.no.toString() + ' 集 · ' + e.title)
                    .fontSize(16).fontWeight(600).fontColor(COLOR_INK)
                    .maxLines(2).textOverflow({ overflow: TextOverflow.Ellipsis }).lineHeight(22)
                  Text(this.sheetCanPlay(e) ? fmtDuration(e.duration) : '还没有内容')
                    .fontSize(14).fontWeight(600).fontColor(COLOR_SUB).margin({ top: 3 })
                }
                .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 12 })

                if (e.id === this.episode.id) {
                  Text('● 播放中')
                    .fontSize(14).fontWeight(600).fontColor(COLOR_PRIMARY_DEEP).margin({ left: 8 })
                } else if (this.sheetCanPlay(e)) {
                  Row() {
                    Text('▶').fontSize(16).fontWeight(FontWeight.Bold).fontColor(Color.White)
                  }
                  .width(44).height(44).justifyContent(FlexAlign.Center)
                  .backgroundColor(COLOR_PRIMARY).borderRadius(22).margin({ left: 8 })
                } else {
                  Text('🔒').fontSize(18).fontColor(COLOR_MUTED).margin({ left: 8 })
                }
              }
              .width('100%').padding(10).borderRadius(20)
              .backgroundColor(e.id === this.episode.id ? COLOR_PRIMARY_SOFT : COLOR_CARD)
              .border({ width: 2, color: e.id === this.episode.id ? COLOR_PRIMARY : COLOR_LINE })
              .opacity(this.sheetCanPlay(e) ? 1 : 0.6)
              .alignItems(VerticalAlign.Center)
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

  @Builder
  IconButton(icon: string, tip: string, active: boolean, onClick: () => void) {
    Row() {
      Text(icon).fontSize(26).fontWeight(FontWeight.Bold).fontColor(Color.White)
    }
    .width(60).height(60).justifyContent(FlexAlign.Center)
    .backgroundColor(active ? COLOR_PRIMARY : '#29FFFFFF').borderRadius(20)
    .bindPopup(this.tipVisible && this.tipText === tip, {
      message: tip,
      placement: Placement.Top,
      maskColor: Color.Transparent,
      enableArrow: true
    })
    .onHover((isHover: boolean) => {
      this.tipVisible = isHover;
      if (isHover) {
        this.tipText = tip;
      }
    })
    .onClick(() => {
      this.showControls();
      onClick();
    })
  }

  @Builder
  Controls() {
    Column() {
      // 纯图标进度条：不展示时间数字，小朋友只需看进度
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
            .trackColor('#33FFFFFF')
            .selectedColor(COLOR_PRIMARY)
            .layoutWeight(1)
            .height(36)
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
            .layoutWeight(1).height(9).color(COLOR_PRIMARY).backgroundColor('#33FFFFFF')
        }
      }
      .width('100%').alignItems(VerticalAlign.Center)

      Row({ space: 12 }) {
        this.IconButton(
          this.isReal() && this.mediaError.length > 0 ? '↻' : (this.playing ? '⏸' : '▶'),
          this.isReal() && this.mediaError.length > 0 ? '重试播放' : (this.playing ? '暂停' : '继续播放'),
          true,
          () => {
            this.toggle();
          }
        )
        this.IconButton('📺', '选集', false, () => {
          this.showEpisodes = true;
        })
        this.IconButton(
          '⏭',
          this.autoNext ? '自动下一集：开（点击关闭）' : '自动下一集：关（点击开启）',
          this.autoNext,
          () => {
            this.autoNext = !this.autoNext;
            setAutoNext(this.autoNext);
          }
        )
        this.IconButton('⏱', this.timeTipText(), false, () => {
          this.showResumeHint(this.timeTipText());
        })
      }
      .width('100%').justifyContent(FlexAlign.Center).margin({ top: 8 })
    }
    .width('100%').constraintSize({ maxWidth: 1120 })
    .backgroundColor('#E61E2730').borderRadius(24)
    .margin({ left: 16, right: 16, top: 8, bottom: 12 })
    .padding({ left: 16, right: 16, top: 12, bottom: 12 })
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

          // 顶部与底部控制栏悬浮在全屏画面之上，3 秒后自动隐藏，轻点画面唤出
          if (this.controlsVisible) {
            Row() {
              Row() {
                Text('←').fontSize(22).fontWeight(FontWeight.Bold).fontColor(Color.White)
              }
              .width(48).height(48).justifyContent(FlexAlign.Center)
              .backgroundColor('#29FFFFFF').borderRadius(16)
              .onClick(() => {
                this.onBack();
              })

              Column() {
                Text(this.collection.title)
                  .fontSize(13).fontWeight(600).fontColor('#99FFFFFF')
                  .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
                Text('第 ' + this.episode.no.toString() + ' 集 · ' + this.episode.title)
                  .fontSize(19).fontWeight(FontWeight.Bold).fontColor(Color.White).maxLines(1)
                  .textOverflow({ overflow: TextOverflow.Ellipsis }).margin({ top: 2 })
              }
              .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 12 })

              Row() {
                Text(this.orientation === 'portrait' ? '▯' : '▭')
                  .fontSize(22).fontWeight(FontWeight.Bold).fontColor(Color.White)
              }
              .width(48).height(48).justifyContent(FlexAlign.Center)
              .backgroundColor('#29FFFFFF').borderRadius(16)
              .onClick(() => {
                this.orientation = this.orientation === 'portrait' ? 'landscape' : 'portrait';
              })
            }
            .align(Alignment.TopStart)
            .width('100%')
            .padding({ left: 16, right: 16, top: 10, bottom: 10 })
            .backgroundColor('#8C000000')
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
              .backgroundColor('#BF000000').borderRadius(18)
              .padding({ left: 20, right: 20, top: 12, bottom: 12 })
          }
          if (this.showEpisodes) {
            this.EpisodeSheet()
          }
        }
        .width('100%').height('100%')
      }
    }
    .width('100%').height('100%').backgroundColor(COLOR_DARK_STAGE)
  }
}
