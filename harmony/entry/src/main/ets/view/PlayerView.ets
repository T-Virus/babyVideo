import { CollectionItem, EpisodeItem, GateContext, GateData, SettingsProfile, emptySettings } from '../common/Models';
import { fmtClock, fmtMinutesCn, isStreamable } from '../common/Core';
import { ApiError, BabyApi } from '../common/Api';

// ============================================================
// 播放页：
// 1) 进入先调用 /api/gate/evaluate 做权威判定（Allow / DailyLock / OnceLimit / NotVisible）
// 2) 已上传视频（/api/media/ 或 http(s)）走 Video 组件真实播放，演示数据走封面动效模拟
// 3) 只统计真实播放推进的时间（暂停/缓冲/跳转不计），实时回调 onUsage 上报
// 4) 每日到点 / 单次到点 / 播完 → onEnd(type)，不自动连播
// ============================================================

interface VideoTimeEvent {
  time: number;
}

@Component
export struct PlayerView {
  @Prop episode: EpisodeItem = {
    id: '', collectionId: '', no: 1, title: '', duration: 0, pace: '慢', file: '', source: '', playable: false
  };
  @Prop collection: CollectionItem = {
    id: '', title: '', desc: '', cat: [], zones: [], minAge: 0, maxAge: 0, pace: '慢',
    orientation: 'landscape', cover: '', emoji: '🎬', from: '#fff0dc', to: '#ffd39e', source: '', playable: false
  };
  @Prop settings: SettingsProfile = emptySettings();
  @Prop serverBase: string = '';
  @Prop deviceId: string = '';
  @Prop deviceToken: string = '';
  onUsage: (sec: number) => void = () => {};
  onGateSync: (usedSec: number, dailyLimitSec: number, onceLimitSec: number, dailyLocked: boolean) => void = () => {};
  onBack: () => void = () => {};
  onEnd: (type: string) => void = () => {};

  @State gate: string = 'checking'; // checking | allow | invisible | failed | blocked
  @State gateError: string = '';
  @State gateReason: string = 'daily';
  @State playing: boolean = true;
  @State progressSec: number = 0;
  @State mediaReady: boolean = false;
  @State mediaError: string = '';
  @State videoSrc: string = '';
  @State localDailyUsed: number = 0;
  @State localSessionUsed: number = 0;
  @State dailyLimitSec: number = 0;
  @State onceLimitSec: number = 0;
  @State stageAreaW: number = 0;
  @State stageAreaH: number = 0;

  private timerId: number = -1;
  private lastPos: number = 0;
  private accum: number = 0;
  private finished: boolean = false;
  private videoController: VideoController = new VideoController();

  aboutToAppear(): void {
    this.videoSrc = this.realUrl();
    this.evaluate();
  }

  aboutToDisappear(): void {
    this.clearTimer();
    if (this.isReal()) {
      this.videoController.pause();
    }
  }

  private isReal(): boolean {
    return isStreamable(this.episode.file);
  }

  private realUrl(): string {
    const file: string = this.episode.file;
    if (file.startsWith('http://') || file.startsWith('https://')) {
      return file;
    }
    return this.serverBase + file;
  }

  private ratio(): number {
    const orientation: string = this.episode.orientation !== undefined && this.episode.orientation.length > 0
      ? this.episode.orientation
      : this.collection.orientation;
    return orientation === 'portrait' ? 9 / 16 : 16 / 9;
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

  private toggleLabel(): string {
    if (this.isReal() && this.mediaError.length > 0) {
      return '↻ 重试';
    }
    return this.playing ? '⏸ 暂停' : '▶ 继续播放';
  }

  // ---------- 闸门判定 ----------

  private async evaluate(): Promise<void> {
    this.gate = 'checking';
    this.gateError = '';
    this.finished = false;
    this.progressSec = 0;
    this.lastPos = 0;
    this.accum = 0;
    this.localSessionUsed = 0;
    this.mediaReady = false;
    this.mediaError = '';
    try {
      const res: GateData = await BabyApi.evaluateGate(
        this.serverBase,
        this.deviceId,
        this.episode.id,
        0,
        this.settings.dayKey,
        this.deviceToken
      );
      const ctx: GateContext = res.context;
      this.localDailyUsed = ctx.dailyUsedSec;
      this.localSessionUsed = ctx.sessionUsedSec;
      this.dailyLimitSec = ctx.dailyLimitSec;
      this.onceLimitSec = ctx.onceLimitSec;
      this.onGateSync(ctx.dailyUsedSec, ctx.dailyLimitSec, ctx.onceLimitSec, ctx.dailyLocked);
      if (res.result === 'Allow') {
        this.gate = 'allow';
        this.playing = true;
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

  // 真实视频：progressSec 由 Video onUpdate 回调更新，按进度增量计时
  private realTick(): void {
    if (this.finished) {
      return;
    }
    const cur: number = this.progressSec;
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

  private finish(type: string): void {
    if (this.finished) {
      return;
    }
    this.finished = true;
    this.playing = false;
    this.clearTimer();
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
      }
    }
  }

  // ---------- 界面 ----------

  @Builder
  GateOverlay() {
    Column() {
      if (this.gate === 'checking' || this.gate === 'blocked') {
        LoadingProgress().width(36).height(36).color('#FF9F43')
        Text(this.gate === 'blocked'
          ? (this.gateReason === 'daily' ? '今天的时间用完啦' : '这一集的时间到啦')
          : '正在确认今天能不能看…')
          .fontSize(18).fontWeight(FontWeight.Bold).fontColor(Color.White)
          .textAlign(TextAlign.Center).margin({ top: 16 })
      } else if (this.gate === 'failed') {
        Text('📡').fontSize(56)
        Text('暂时无法连接服务端')
          .fontSize(18).fontWeight(FontWeight.Bold).fontColor(Color.White).margin({ top: 16 })
        Text(this.gateError)
          .fontSize(13).fontColor('#99FFFFFF').textAlign(TextAlign.Center).margin({ top: 8 })
        Row({ space: 12 }) {
          Button('重试')
            .width(120).height(46).borderRadius(16).backgroundColor('#FF9F43').fontColor(Color.White)
            .fontWeight(FontWeight.Bold)
            .onClick(() => {
              this.evaluate();
            })
          Button('返回')
            .width(120).height(46).borderRadius(16).backgroundColor('#33FFFFFF').fontColor(Color.White)
            .fontWeight(FontWeight.Bold)
            .onClick(() => {
              this.onBack();
            })
        }.margin({ top: 20 })
      } else if (this.gate === 'invisible') {
        Text('🙈').fontSize(56)
        Text('这个视频现在看不了哦')
          .fontSize(18).fontWeight(FontWeight.Bold).fontColor(Color.White).margin({ top: 16 })
        Text('可能不在宝宝的年龄分区或节奏范围里')
          .fontSize(13).fontColor('#99FFFFFF').margin({ top: 8 })
        Button('返回')
          .width(140).height(46).borderRadius(16).backgroundColor('#FF9F43').fontColor(Color.White)
          .fontWeight(FontWeight.Bold).margin({ top: 20 })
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
      Text('视频加载失败').fontSize(16).fontWeight(FontWeight.Bold).fontColor(Color.White).margin({ top: 10 })
      Text('可检查网络或稍后重试').fontSize(12).fontColor('#99FFFFFF').margin({ top: 4 })
      Button('↻ 重试')
        .width(140).height(46).borderRadius(16).backgroundColor('#FF9F43').fontColor(Color.White)
        .fontWeight(FontWeight.Bold).margin({ top: 16 })
        .onClick(() => {
          this.toggle();
        })
    }
    .width('100%').height('100%').justifyContent(FlexAlign.Center).backgroundColor('#B8000000')
  }

  @Builder
  SimStage() {
    Stack({ alignContent: Alignment.Center }) {
      Text(this.stageEmoji()).fontSize(96).opacity(this.playing ? 1 : 0.55)
      if (this.playing) {
        Text('✨').fontSize(26).opacity(0.65).align(Alignment.TopStart).margin({ left: 26, top: 22 })
        Text('⭐').fontSize(24).opacity(0.65).align(Alignment.BottomEnd).margin({ right: 28, bottom: 26 })
      } else {
        Text('▶️').fontSize(54)
      }
    }
    .width(this.fitWidth())
    .height(this.fitHeight())
    .borderRadius(20)
    .clip(true)
    .linearGradient({ angle: 135, colors: [[this.stageFrom(), 0.0], [this.stageTo(), 1.0]] })
    .onClick(() => {
      this.toggle();
    })
  }

  @Builder
  Stage() {
    Stack({ alignContent: Alignment.Center }) {
      if (this.gate === 'allow' && this.stageAreaW > 0) {
        if (this.isReal()) {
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
            .onPrepared(() => {
              this.mediaReady = true;
            })
            .onUpdate((event?: VideoTimeEvent) => {
              if (event !== undefined) {
                this.progressSec = event.time;
              }
            })
            .onFinish(() => {
              this.finish('done');
            })
            .onError(() => {
              this.mediaError = '视频加载失败';
            })

          if (this.mediaError.length > 0) {
            this.MediaErrorOverlay()
          } else if (this.playing && !this.mediaReady) {
            LoadingProgress().width(40).height(40).color('#FF9F43')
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

  @Builder
  Controls() {
    Column() {
      Row() {
        Text(fmtClock(this.progressSec)).fontSize(12).fontWeight(FontWeight.Bold).fontColor('#C7FFFFFF')
        Progress({
          value: this.progressSec,
          total: this.episode.duration > 0 ? this.episode.duration : 1,
          type: ProgressType.Linear
        })
          .layoutWeight(1).height(14).color('#FF9F43').backgroundColor('#29FFFFFF')
          .margin({ left: 10, right: 10 })
        Text(fmtClock(this.episode.duration)).fontSize(12).fontWeight(FontWeight.Bold).fontColor('#C7FFFFFF')
      }
      .width('100%').alignItems(VerticalAlign.Center)

      Row() {
        Button(this.toggleLabel())
          .layoutWeight(1).height(52).borderRadius(18)
          .backgroundColor(Color.White).fontColor('#2D2A26').fontSize(16).fontWeight(FontWeight.Bold)
          .onClick(() => {
            this.toggle();
          })
        Column() {
          Text('今日还能看').fontSize(11).fontColor('#8CFFFFFF')
          Text(fmtMinutesCn(this.remainSec()))
            .fontSize(15).fontWeight(800).fontColor('#FF9F43').margin({ top: 2 })
        }
        .alignItems(HorizontalAlign.End).margin({ left: 14 })
      }
      .width('100%').alignItems(VerticalAlign.Center).margin({ top: 14 })
    }
    .width('100%').constraintSize({ maxWidth: 1040 })
    .padding({ left: 20, right: 20, top: 10, bottom: 16 })
  }

  build() {
    Column() {
      // 顶部栏
      Row() {
        Row() {
          Text('←').fontSize(19).fontWeight(FontWeight.Bold).fontColor(Color.White)
        }
        .width(42).height(42).justifyContent(FlexAlign.Center).backgroundColor('#1FFFFFFF').borderRadius(14)
        .onClick(() => {
          this.onBack();
        })

        Column() {
          Text(this.collection.title)
            .fontSize(15).fontWeight(FontWeight.Bold).fontColor(Color.White)
            .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
          Text('第 ' + this.episode.no.toString() + ' 集 · ' + this.episode.title)
            .fontSize(12).fontColor('#99FFFFFF').maxLines(1)
            .textOverflow({ overflow: TextOverflow.Ellipsis }).margin({ top: 2 })
        }
        .alignItems(HorizontalAlign.Start).layoutWeight(1).margin({ left: 12 })
      }
      .width('100%').constraintSize({ maxWidth: 1040 })
      .padding({ left: 16, right: 16, top: 10, bottom: 10 }).alignItems(VerticalAlign.Center)

      this.Stage()

      if (this.gate === 'allow') {
        this.Controls()
      }
    }
    .width('100%').height('100%').backgroundColor('#17130F')
  }
}
