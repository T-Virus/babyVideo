import { kidArt } from './KidV3';
import {
  KP_CORAL,
  KP_CREAM,
  KP_INK,
  KP_INK_SOFT,
  KP_INK_STRONG,
  KP_PAPER,
  KP_SKY_LOW,
  KP_SKY_MID,
  KP_SKY_TOP
} from '../common/Theme';

// ============================================================
// 宝宝端原型设计系统（严格对齐 Web app/kid-proto.css + prototype/index.html
// 与 Android ui/KpUi.kt）：
// 1536×1024 逻辑画布等比缩放（宽屏/横屏），窄屏竖屏按同一批元素重排（≤599 规则）
// ============================================================

const DEFAULT_ART: string = 'star';

/** 拼绝对地址：相对封面 / 媒体路径补上服务端地址 */
export function kpAbsUrl(base: string, path: string): string {
  if (path.length === 0) {
    return '';
  }
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  const b: string = base.endsWith('/') ? base.slice(0, base.length - 1) : base;
  return b + (path.startsWith('/') ? path : '/' + path);
}

/** 分集时长文案（与 Web components/kid-proto/ui.tsx fmtDur 完全一致） */
export function kpFmtDur(sec: number): string {
  const s: number = sec > 0 ? Math.floor(sec) : 0;
  if (s < 60) {
    return s.toString() + ' 秒';
  }
  const m: number = Math.floor(s / 60);
  const r: number = s % 60;
  return r > 0 ? m.toString() + ' 分 ' + r.toString() + ' 秒' : m.toString() + ' 分钟';
}

/** 全局轻提示（与 Android KpToastBus / Web kpToast 一致） */
let kpToastTimer: number = -1;

export function kpToast(text: string): void {
  AppStorage.setOrCreate('kpToastText', text);
  if (kpToastTimer >= 0) {
    clearTimeout(kpToastTimer);
    kpToastTimer = -1;
  }
  kpToastTimer = setTimeout(() => {
    AppStorage.setOrCreate('kpToastText', '');
    kpToastTimer = -1;
  }, 1900);
}

// ---------- Canvas 基础绘制辅助 ----------

function kpRoundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr: number = Math.min(r, Math.min(w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function kpCircle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// ---------- 根舞台 + Toast ----------

@Component
export struct KpRoot {
  @StorageProp('winWidth') winWidth: number = 360;
  @StorageProp('winHeight') winHeight: number = 640;
  @StorageProp('kpToastText') toastText: string = '';
  // 校验类页面（播放器）：手机无论横竖屏都全屏铺满，不再套进 1536×1024 缩放舞台
  @Prop phoneFullScreen: boolean = false;
  @BuilderParam content: () => void = this.empty;

  @Builder
  empty() {
  }

  private isCompact(): boolean {
    if (this.phoneFullScreen) {
      return Math.min(this.winWidth, this.winHeight) < 600;
    }
    return this.winWidth < 600 && this.winHeight > this.winWidth;
  }

  private stageScale(): number {
    const w: number = this.winWidth;
    const h: number = this.winHeight;
    let pad: number = Math.min(w, h) * 0.03;
    if (pad < 12) {
      pad = 12;
    }
    if (pad > 32) {
      pad = 32;
    }
    const sx: number = (w - pad * 2) / 1536;
    const sy: number = (h - pad * 2) / 1024;
    const s: number = Math.min(sx, sy);
    return s < 0.05 ? 0.05 : s;
  }

  @Builder
  Toast(compact: boolean) {
    Row() {
      Text(this.toastText)
        .fontSize(compact ? 14 : 21)
        .fontWeight(800)
        .fontColor('#FFF9EF')
        .lineHeight(compact ? 20 : 29)
        .textAlign(TextAlign.Center)
        .maxLines(compact ? 3 : 1)
        .textOverflow({ overflow: TextOverflow.Ellipsis })
    }
    .constraintSize({ maxWidth: compact ? 340 : 1100 })
    .padding({
      left: compact ? 16 : 28,
      right: compact ? 16 : 28,
      top: compact ? 10 : 15,
      bottom: compact ? 10 : 15
    })
    .backgroundColor('#ED3A2616')
    .borderRadius(999)
    .margin({ bottom: compact ? 58 : 34 })
  }

  @Builder
  ToastLayer(compact: boolean) {
    Stack({ alignContent: Alignment.Bottom }) {
      if (this.toastText.length > 0) {
        this.Toast(compact)
      }
    }
    .width('100%').height('100%')
    .hitTestBehavior(HitTestMode.None)
  }

  build() {
    if (this.isCompact()) {
      Stack() {
        Column() {
          this.content()
        }
        .width('100%').height('100%')

        this.ToastLayer(true)
      }
      .width('100%').height('100%')
      .backgroundColor(KP_PAPER)
    } else {
      Stack({ alignContent: Alignment.Center }) {
        Stack() {
          this.content()
          this.ToastLayer(false)
        }
        .width(1536).height(1024)
        .backgroundColor(KP_CREAM)
        .borderRadius(34).clip(true)
        .shadow({ radius: 26, color: '#33000000', offsetX: 0, offsetY: 12 })
        .scale({ x: this.stageScale(), y: this.stageScale() })
      }
      .width('100%').height('100%')
      .clip(true)
      .linearGradient({
        angle: 180,
        colors: [['#A6DCF9', 0.0], ['#C2E9FD', 0.26], ['#DDF4FF', 0.52], ['#F4F1EC', 0.78], ['#FFEFD8', 1.0]]
      })
    }
  }
}

// ---------- 品牌 ----------

@Component
export struct KpBrandLogo {
  @Prop logoSize: number = 52;
  private settings: RenderingContextSettings = new RenderingContextSettings(true);
  private ctx: CanvasRenderingContext2D = new CanvasRenderingContext2D(this.settings);

  private draw(): void {
    const ctx: CanvasRenderingContext2D = this.ctx;
    const s: number = ctx.width / 64;
    ctx.clearRect(0, 0, ctx.width, ctx.height);
    kpRoundRectPath(ctx, 7 * s, 6 * s, 50 * s, 52 * s, 18 * s);
    ctx.fillStyle = '#F3B01F';
    ctx.fill();
    kpRoundRectPath(ctx, 7 * s, 3 * s, 50 * s, 50 * s, 18 * s);
    ctx.fillStyle = '#FFD44A';
    ctx.fill();
    ctx.fillStyle = '#7A4B12';
    kpCircle(ctx, 25 * s, 27 * s, 3.4 * s);
    kpCircle(ctx, 40 * s, 27 * s, 3.4 * s);
    ctx.strokeStyle = '#7A4B12';
    ctx.lineWidth = 4 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(25 * s, 37 * s);
    ctx.bezierCurveTo(28.8 * s, 41.6 * s, 35.2 * s, 41.6 * s, 39 * s, 37 * s);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,176,122,0.8)';
    kpCircle(ctx, 19 * s, 34 * s, 3 * s);
    kpCircle(ctx, 46 * s, 34 * s, 3 * s);
  }

  build() {
    Canvas(this.ctx)
      .width(this.logoSize).height(this.logoSize)
      .onReady(() => {
        this.draw();
      })
  }
}

@Component
export struct KpBrand {
  @Prop compact: boolean = false;
  onTap: () => void = () => {};

  build() {
    Row() {
      KpBrandLogo({ logoSize: this.compact ? 36 : 52 })
      Text('BabyVideo')
        .fontSize(this.compact ? 22 : 33)
        .fontWeight(800)
        .fontColor(KP_INK)
        .letterSpacing(0.2)
        .maxLines(1)
        .margin({ left: this.compact ? 8 : 13 })
    }
    .alignItems(VerticalAlign.Center)
    .onClick(() => {
      this.onTap();
    })
  }
}

// ---------- 图标（对齐 components/kid-proto/ui.tsx 的 SVG 路径） ----------

@Component
export struct KpIcon {
  @Prop @Watch('redraw') kind: string = 'back';
  @Prop @Watch('redraw') iconColor: string = KP_INK;
  @Prop @Watch('redraw') iconSize: number = 24;
  private settings: RenderingContextSettings = new RenderingContextSettings(true);
  private ctx: CanvasRenderingContext2D = new CanvasRenderingContext2D(this.settings);
  private ready: boolean = false;

  redraw(): void {
    if (this.ready) {
      this.draw();
    }
  }

  private strokeW(): number {
    if (this.kind === 'back') {
      return 3.2;
    }
    if (this.kind === 'lock') {
      return 2.6;
    }
    if (this.kind === 'arrowRight') {
      return 3;
    }
    if (this.kind === 'arrowDown') {
      return 2.4;
    }
    if (this.kind === 'check') {
      return 3.4;
    }
    if (this.kind === 'del' || this.kind === 'starOff' || this.kind === 'retry') {
      return 2.4;
    }
    if (this.kind === 'plus') {
      return 3;
    }
    return 0;
  }

  private starPath(ctx: CanvasRenderingContext2D, s: number): void {
    ctx.beginPath();
    ctx.moveTo(12 * s, 2.6 * s);
    ctx.lineTo(14.9 * s, 8.5 * s);
    ctx.lineTo(21.4 * s, 9.4 * s);
    ctx.lineTo(16.7 * s, 14 * s);
    ctx.lineTo(17.8 * s, 20.5 * s);
    ctx.lineTo(12 * s, 17.4 * s);
    ctx.lineTo(6.2 * s, 20.5 * s);
    ctx.lineTo(7.3 * s, 14 * s);
    ctx.lineTo(2.6 * s, 9.4 * s);
    ctx.lineTo(9.1 * s, 8.5 * s);
    ctx.closePath();
  }

  private draw(): void {
    const ctx: CanvasRenderingContext2D = this.ctx;
    const w: number = ctx.width;
    const s: number = w / 24;
    const c: string = this.iconColor;
    ctx.clearRect(0, 0, w, ctx.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = this.strokeW() * s;
    ctx.strokeStyle = c;
    ctx.fillStyle = c;
    if (this.kind === 'back') {
      ctx.beginPath();
      ctx.moveTo(15 * s, 4.5 * s);
      ctx.lineTo(7.5 * s, 12 * s);
      ctx.lineTo(15 * s, 19.5 * s);
      ctx.stroke();
    } else if (this.kind === 'lock') {
      kpRoundRectPath(ctx, 5 * s, 10.5 * s, 14 * s, 10 * s, 3 * s);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(8 * s, 10.5 * s);
      ctx.lineTo(8 * s, 8 * s);
      ctx.bezierCurveTo(8 * s, 3.4 * s, 16 * s, 3.4 * s, 16 * s, 8 * s);
      ctx.lineTo(16 * s, 10.5 * s);
      ctx.stroke();
      kpCircle(ctx, 12 * s, 15.5 * s, 1.4 * s);
    } else if (this.kind === 'play') {
      ctx.beginPath();
      ctx.moveTo(7.5 * s, 4.8 * s);
      ctx.lineTo(7.5 * s, 19.2 * s);
      ctx.bezierCurveTo(7.5 * s, 20.2 * s, 8.6 * s, 20.8 * s, 9.5 * s, 20.3 * s);
      ctx.lineTo(20.5 * s, 13.1 * s);
      ctx.bezierCurveTo(21.3 * s, 12.6 * s, 21.3 * s, 11.4 * s, 20.5 * s, 10.9 * s);
      ctx.lineTo(9.5 * s, 3.7 * s);
      ctx.bezierCurveTo(8.6 * s, 3.2 * s, 7.5 * s, 3.8 * s, 7.5 * s, 4.8 * s);
      ctx.closePath();
      ctx.fill();
    } else if (this.kind === 'pause') {
      kpRoundRectPath(ctx, 5.5 * s, 4 * s, 4.8 * s, 16 * s, 2 * s);
      ctx.fill();
      kpRoundRectPath(ctx, 13.7 * s, 4 * s, 4.8 * s, 16 * s, 2 * s);
      ctx.fill();
    } else if (this.kind === 'retry') {
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.arc(12 * s, 12 * s, 8 * s, 0, 318 * Math.PI / 180, false);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(20 * s, 4 * s);
      ctx.lineTo(20 * s, 8 * s);
      ctx.lineTo(16 * s, 8 * s);
      ctx.stroke();
    } else if (this.kind === 'arrowRight') {
      ctx.beginPath();
      ctx.moveTo(5 * s, 12 * s);
      ctx.lineTo(18 * s, 12 * s);
      ctx.moveTo(12.5 * s, 5.5 * s);
      ctx.lineTo(19 * s, 12 * s);
      ctx.lineTo(12.5 * s, 18.5 * s);
      ctx.stroke();
    } else if (this.kind === 'arrowDown') {
      ctx.beginPath();
      ctx.moveTo(4 * s, 8 * s);
      ctx.lineTo(12 * s, 16 * s);
      ctx.lineTo(20 * s, 8 * s);
      ctx.stroke();
    } else if (this.kind === 'check') {
      ctx.beginPath();
      ctx.moveTo(5 * s, 12.5 * s);
      ctx.lineTo(10 * s, 17.5 * s);
      ctx.lineTo(19.5 * s, 7.5 * s);
      ctx.stroke();
    } else if (this.kind === 'del') {
      ctx.beginPath();
      ctx.moveTo(9 * s, 6 * s);
      ctx.lineTo(19 * s, 6 * s);
      ctx.arc(19 * s, 8 * s, 2 * s, -Math.PI / 2, 0, false);
      ctx.lineTo(21 * s, 16 * s);
      ctx.arc(19 * s, 16 * s, 2 * s, 0, Math.PI / 2, false);
      ctx.lineTo(9 * s, 18 * s);
      ctx.lineTo(4 * s, 12 * s);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12.5 * s, 9.5 * s);
      ctx.lineTo(17.5 * s, 14.5 * s);
      ctx.moveTo(17.5 * s, 9.5 * s);
      ctx.lineTo(12.5 * s, 14.5 * s);
      ctx.stroke();
    } else if (this.kind === 'starOn' || this.kind === 'starOff') {
      this.starPath(ctx, s);
      if (this.kind === 'starOn') {
        ctx.fill();
      } else {
        ctx.lineWidth = 2.4 * s;
        ctx.stroke();
      }
    } else if (this.kind === 'plus') {
      ctx.beginPath();
      ctx.moveTo(12 * s, 5 * s);
      ctx.lineTo(12 * s, 19 * s);
      ctx.moveTo(5 * s, 12 * s);
      ctx.lineTo(19 * s, 12 * s);
      ctx.stroke();
    } else if (this.kind === 'close') {
      ctx.lineWidth = 2.6 * s;
      ctx.beginPath();
      ctx.moveTo(6 * s, 6 * s);
      ctx.lineTo(18 * s, 18 * s);
      ctx.moveTo(18 * s, 6 * s);
      ctx.lineTo(6 * s, 18 * s);
      ctx.stroke();
    } else if (this.kind === 'prev') {
      ctx.beginPath();
      ctx.moveTo(19 * s, 4 * s);
      ctx.lineTo(9 * s, 12 * s);
      ctx.lineTo(19 * s, 20 * s);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.moveTo(5 * s, 5 * s);
      ctx.lineTo(5 * s, 19 * s);
      ctx.stroke();
    } else if (this.kind === 'next') {
      ctx.beginPath();
      ctx.moveTo(5 * s, 4 * s);
      ctx.lineTo(15 * s, 12 * s);
      ctx.lineTo(5 * s, 20 * s);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.moveTo(19 * s, 5 * s);
      ctx.lineTo(19 * s, 19 * s);
      ctx.stroke();
    } else if (this.kind === 'episodes') {
      ctx.lineWidth = 2 * s;
      kpRoundRectPath(ctx, 3 * s, 4 * s, 18 * s, 16 * s, 3 * s);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(9 * s, 4 * s);
      ctx.lineTo(9 * s, 20 * s);
      ctx.moveTo(13 * s, 10 * s);
      ctx.lineTo(17 * s, 10 * s);
      ctx.moveTo(13 * s, 14 * s);
      ctx.lineTo(17 * s, 14 * s);
      ctx.stroke();
    }
  }

  build() {
    Canvas(this.ctx)
      .width(this.iconSize).height(this.iconSize)
      .onReady(() => {
        this.ready = true;
        this.draw();
      })
  }
}

// ---------- 圆形按钮 / 家长入口 / 主 CTA ----------

/** 圆形图标按钮（.round-btn）：宽屏 68，紧凑 46；星标按钮选中黄底深棕星 */
@Component
export struct KpRoundButton {
  @Prop compact: boolean = false;
  @Prop kind: string = 'back';
  @Prop starOn: boolean = false;
  @Prop btnSize: number = 0;
  onTap: () => void = () => {};

  private diameter(): number {
    return this.btnSize > 0 ? this.btnSize : (this.compact ? 46 : 68);
  }

  private iconName(): string {
    if (this.kind === 'star') {
      return this.starOn ? 'starOn' : 'starOff';
    }
    return this.kind;
  }

  private iconColor(): string {
    if (this.kind === 'star' && this.starOn) {
      return '#A86112';
    }
    return KP_INK;
  }

  private iconSize(): number {
    if (this.kind === 'star') {
      return this.compact ? 23 : 34;
    }
    return this.compact ? 23 : 32;
  }

  build() {
    Stack({ alignContent: Alignment.Center }) {
      KpIcon({ kind: this.iconName(), iconColor: this.iconColor(), iconSize: this.iconSize() })
    }
    .width(this.diameter()).height(this.diameter())
    .borderRadius(999).clip(true)
    .linearGradient({
      angle: 180,
      colors: this.kind === 'star' && this.starOn
        ? [['#FFF5C8', 0.0], ['#FFE07A', 1.0]]
        : [['#FFFEF9', 0.0], ['#FFF2DD', 1.0]]
    })
    .shadow({
      radius: this.compact ? 5 : 8,
      color: '#338A6034',
      offsetX: 0,
      offsetY: this.compact ? 2 : 4
    })
    .onClick(() => {
      this.onTap();
    })
  }
}

/** 家长入口胶囊（.parent-btn）：宽屏高 64，紧凑高 42 */
@Component
export struct KpParentButton {
  @Prop compact: boolean = false;
  onTap: () => void = () => {};

  build() {
    Row() {
      KpIcon({ kind: 'lock', iconColor: KP_INK, iconSize: this.compact ? 18 : 27 })
      Text('家长')
        .fontSize(this.compact ? 15 : 25)
        .fontWeight(900)
        .fontColor(KP_INK)
        .margin({ left: this.compact ? 6 : 9 })
    }
    .height(this.compact ? 42 : 64)
    .padding({ left: this.compact ? 10 : 18, right: this.compact ? 14 : 24 })
    .alignItems(VerticalAlign.Center)
    .borderRadius(999).clip(true)
    .linearGradient({ angle: 180, colors: [['#FFFEF9', 0.0], ['#FFF3E0', 1.0]] })
    .shadow({
      radius: this.compact ? 5 : 8,
      color: '#338A6034',
      offsetX: 0,
      offsetY: this.compact ? 2 : 4
    })
    .onClick(() => {
      this.onTap();
    })
  }
}

/** 首页紧凑小号家长入口（.hl-parent：高 36） */
@Component
export struct KpHlParentButton {
  onTap: () => void = () => {};

  build() {
    Row() {
      KpIcon({ kind: 'lock', iconColor: KP_INK, iconSize: 16 })
      Text('家长')
        .fontSize(14).fontWeight(900).fontColor(KP_INK)
        .margin({ left: 5 })
    }
    .height(36)
    .padding({ left: 10, right: 13 })
    .alignItems(VerticalAlign.Center)
    .borderRadius(999).clip(true)
    .linearGradient({ angle: 180, colors: [['#FFFEF9', 0.0], ['#FFF3E0', 1.0]] })
    .shadow({ radius: 4, color: '#338A6034', offsetX: 0, offsetY: 2 })
    .onClick(() => {
      this.onTap();
    })
  }
}

/** 主 CTA（.cta-btn）：珊瑚橙渐变 + 底部厚边 + 可选播放圆标 */
@Component
export struct KpCta {
  @Prop text: string = '';
  @Prop compact: boolean = false;
  @Prop btnHeight: number = 0;
  @Prop fontSize: number = 0;
  @Prop radius: number = 0;
  @Prop showPlay: boolean = true;
  @Prop ctaEnabled: boolean = true;
  @Prop fillWidth: boolean = false;
  @Prop fixedWidth: number = 0;
  @Prop minWidth: number = 0;
  @Prop maxWidth: number = 0;
  onTap: () => void = () => {};

  private h(): number {
    return this.btnHeight > 0 ? this.btnHeight : (this.compact ? 56 : 84);
  }

  private fs(): number {
    return this.fontSize > 0 ? this.fontSize : (this.compact ? 18 : 29);
  }

  private rd(): number {
    return this.radius > 0 ? this.radius : (this.compact ? 20 : 28);
  }

  private w(): string | number {
    if (this.fillWidth) {
      return '100%';
    }
    if (this.fixedWidth > 0) {
      return this.fixedWidth;
    }
    return 'auto';
  }

  build() {
    Row() {
      if (this.showPlay) {
        Stack({ alignContent: Alignment.Center }) {
          KpIcon({ kind: 'play', iconColor: '#7A3B1E', iconSize: this.compact ? 16 : 20 })
        }
        .width(this.compact ? 34 : 44).height(this.compact ? 34 : 44)
        .borderRadius(999).backgroundColor('#D9FFFAF0')
        .margin({ right: this.compact ? 9 : 12 })
      }
      Text(this.text)
        .fontSize(this.fs())
        .fontWeight(900)
        .fontColor('#3F1F0E')
        .letterSpacing(0.5)
        .maxLines(1)
        .textOverflow({ overflow: TextOverflow.Ellipsis })
    }
    .height(this.h())
    .width(this.w())
    .constraintSize({
      minWidth: this.minWidth > 0 ? this.minWidth : 0,
      maxWidth: this.maxWidth > 0 ? this.maxWidth : 99999
    })
    .padding({ left: this.compact ? 24 : 38, right: this.compact ? 24 : 38 })
    .justifyContent(FlexAlign.Center)
    .alignItems(VerticalAlign.Center)
    .borderRadius(this.rd()).clip(true)
    .linearGradient({
      angle: 180,
      colors: this.ctaEnabled
        ? [['#FFB283', 0.0], ['#FF8C60', 1.0]]
        : [['#E9C9B4', 0.0], ['#DFB79E', 1.0]]
    })
    .shadow({
      radius: this.ctaEnabled ? 3 : 0,
      color: this.ctaEnabled ? '#D66642' : '#00000000',
      offsetX: 0,
      offsetY: this.ctaEnabled ? (this.compact ? 5 : 9) : 0
    })
    .onClick(() => {
      if (this.ctaEnabled) {
        this.onTap();
      }
    })
  }
}

// ---------- 封面 ----------

@Component
export struct KpCover {
  @Prop serverBase: string = '';
  @Prop @Watch('resetFailed') cover: string = '';
  @Prop artKey: string = DEFAULT_ART;
  @Prop radius: number = 0;
  @State failed: boolean = false;

  resetFailed(): void {
    this.failed = false;
  }

  build() {
    Stack({ alignContent: Alignment.Center }) {
      if (this.cover.length > 0 && !this.failed) {
        Image(kpAbsUrl(this.serverBase, this.cover))
          .width('100%').height('100%')
          .objectFit(ImageFit.Cover)
          .onError(() => {
            this.failed = true;
          })
      } else {
        Image(kidArt(this.artKey))
          .width('100%').height('100%')
          .objectFit(ImageFit.Cover)
      }
    }
    .width('100%').height('100%')
    .borderRadius(this.radius).clip(true)
  }
}

// ---------- 云朵 / 太阳光晕 / 天空背景 ----------

@Component
export struct KpCloud {
  @Prop alpha: number = 0.8;
  @Prop cloudScale: number = 1;
  private settings: RenderingContextSettings = new RenderingContextSettings(true);
  private ctx: CanvasRenderingContext2D = new CanvasRenderingContext2D(this.settings);

  private draw(): void {
    const ctx: CanvasRenderingContext2D = this.ctx;
    const w: number = ctx.width;
    const h: number = ctx.height;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = this.alpha;
    ctx.fillStyle = '#FFFFFF';
    kpRoundRectPath(ctx, 0, 0, w, h, h / 2);
    ctx.fill();
    kpCircle(ctx, w * 55 / 142, -h * 0.065 + h * 0.674, h * 0.674);
    kpCircle(ctx, w * 100 / 142, -h * 0.17 + h * 0.478, h * 0.478);
    ctx.globalAlpha = 1;
  }

  build() {
    Canvas(this.ctx)
      .width(142 * this.cloudScale).height(46 * this.cloudScale)
      .onReady(() => {
        this.draw();
      })
  }
}

@Component
export struct KpSunGlow {
  @Prop glowSize: number = 340;
  private settings: RenderingContextSettings = new RenderingContextSettings(true);
  private ctx: CanvasRenderingContext2D = new CanvasRenderingContext2D(this.settings);

  private draw(): void {
    const ctx: CanvasRenderingContext2D = this.ctx;
    const w: number = ctx.width;
    const h: number = ctx.height;
    ctx.clearRect(0, 0, w, h);
    const cx: number = w / 2;
    const cy: number = h / 2;
    const r: number = w / 2;
    const g: CanvasGradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(255,247,201,0.92)');
    g.addColorStop(1, 'rgba(255,247,201,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  build() {
    Canvas(this.ctx)
      .width(this.glowSize).height(this.glowSize)
      .onReady(() => {
        this.draw();
      })
  }
}

/** 二级页天空背景（.sub-screen + .sub-sky 太阳光晕） */
@Component
export struct KpSubSky {
  @Prop compact: boolean = false;
  private settings: RenderingContextSettings = new RenderingContextSettings(true);
  private ctx: CanvasRenderingContext2D = new CanvasRenderingContext2D(this.settings);

  private draw(): void {
    const ctx: CanvasRenderingContext2D = this.ctx;
    const w: number = ctx.width;
    const h: number = ctx.height;
    ctx.clearRect(0, 0, w, h);
    const g: CanvasGradient = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, KP_SKY_TOP);
    g.addColorStop(0.42, KP_SKY_MID);
    g.addColorStop(1, KP_SKY_LOW);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const r: number = this.compact ? 220 : 280;
    const cx: number = w - r * 0.1;
    const cy: number = r * 0.1;
    const rg: CanvasGradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    rg.addColorStop(0, 'rgba(255,247,201,0.92)');
    rg.addColorStop(1, 'rgba(255,247,201,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  build() {
    Canvas(this.ctx)
      .width('100%').height('100%')
      .onReady(() => {
        this.draw();
      })
  }
}

// ---------- 二级页顶栏 ----------

/** 二级页顶栏（SubTop）：返回 + 眉标/标题 + 右侧星标 + 家长 */
@Component
export struct KpSubTop {
  @Prop compact: boolean = false;
  @Prop eyebrow: string = '';
  @Prop title: string = '';
  @Prop showParent: boolean = true;
  @Prop showStar: boolean = false;
  @Prop starOn: boolean = false;
  onBack: () => void = () => {};
  onOpenParent: () => void = () => {};
  onToggleStar: () => void = () => {};

  build() {
    if (this.compact) {
      Row() {
        KpRoundButton({
          compact: true,
          kind: 'back',
          btnSize: 46,
          onTap: () => {
            this.onBack();
          }
        })
        Column() {
          Text(this.eyebrow)
            .fontSize(12).fontWeight(800).fontColor('#8B6B50')
            .letterSpacing(0.6).lineHeight(14.4)
            .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
          Text(this.title)
            .fontSize(22).fontWeight(900).fontColor(KP_INK_STRONG)
            .letterSpacing(-0.3).lineHeight(26.4)
            .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
            .margin({ top: 2 })
        }
        .alignItems(HorizontalAlign.Start)
        .layoutWeight(1)
        .padding({ left: 10, right: 10 })
        .justifyContent(FlexAlign.Center)

        Row({ space: 8 }) {
          if (this.showStar) {
            KpRoundButton({
              compact: true,
              kind: 'star',
              starOn: this.starOn,
              onTap: () => {
                this.onToggleStar();
              }
            })
          }
          if (this.showParent) {
            KpParentButton({
              compact: true,
              onTap: () => {
                this.onOpenParent();
              }
            })
          }
        }
        .alignItems(VerticalAlign.Center)
      }
      .width('100%')
      .padding({ left: 16, right: 16, top: 14, bottom: 14 })
      .alignItems(VerticalAlign.Center)
    } else {
      Row() {
        KpRoundButton({
          compact: false,
          kind: 'back',
          onTap: () => {
            this.onBack();
          }
        })
        Column() {
          Text(this.eyebrow)
            .fontSize(18).fontWeight(800).fontColor('#8B6B50')
            .letterSpacing(1.2).lineHeight(21.6)
          Text(this.title)
            .fontSize(42).fontWeight(900).fontColor(KP_INK_STRONG)
            .letterSpacing(-0.5).lineHeight(48.3)
            .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
            .margin({ top: 5 })
        }
        .alignItems(HorizontalAlign.Start)
        .padding({ left: 18, top: 2 })

        Blank()

        Row() {
          if (this.showStar) {
            KpRoundButton({
              compact: false,
              kind: 'star',
              starOn: this.starOn,
              onTap: () => {
                this.onToggleStar();
              }
            })
            Blank().width(14)
          }
          if (this.showParent) {
            KpParentButton({
              compact: false,
              onTap: () => {
                this.onOpenParent();
              }
            })
          }
        }
        .alignItems(VerticalAlign.Center)
      }
      .width('100%').height(138)
      .padding({ left: 40, right: 40, top: 28 })
      .alignItems(VerticalAlign.Top)
    }
  }
}

// ---------- 状态插画 / 状态卡 ----------

@Component
export struct KpArtError {
  @Prop artSize: number = 112;
  private settings: RenderingContextSettings = new RenderingContextSettings(true);
  private ctx: CanvasRenderingContext2D = new CanvasRenderingContext2D(this.settings);

  private draw(): void {
    const ctx: CanvasRenderingContext2D = this.ctx;
    const s: number = ctx.width / 120;
    ctx.clearRect(0, 0, ctx.width, ctx.height);
    ctx.fillStyle = '#EAF6FF';
    kpCircle(ctx, 60 * s, 60 * s, 50 * s);
    ctx.fillStyle = '#9FD4F5';
    ctx.beginPath();
    ctx.moveTo(30 * s, 72 * s);
    ctx.bezierCurveTo(30 * s, 61 * s, 38 * s, 53 * s, 49 * s, 53 * s);
    ctx.bezierCurveTo(54 * s, 39 * s, 74 * s, 37 * s, 82 * s, 50 * s);
    ctx.bezierCurveTo(94 * s, 50 * s, 102 * s, 59 * s, 102 * s, 70 * s);
    ctx.bezierCurveTo(102 * s, 82 * s, 93 * s, 90 * s, 81 * s, 90 * s);
    ctx.lineTo(47 * s, 90 * s);
    ctx.bezierCurveTo(37 * s, 90 * s, 30 * s, 83 * s, 30 * s, 72 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3F6E90';
    kpCircle(ctx, 48 * s, 69 * s, 4 * s);
    kpCircle(ctx, 72 * s, 69 * s, 4 * s);
    ctx.strokeStyle = '#3F6E90';
    ctx.lineWidth = 4 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(51 * s, 84 * s);
    ctx.bezierCurveTo(57 * s, 79 * s, 64 * s, 79 * s, 70 * s, 84 * s);
    ctx.stroke();
    ctx.strokeStyle = '#FF9C62';
    ctx.lineWidth = 5 * s;
    ctx.beginPath();
    ctx.moveTo(82 * s, 28 * s);
    ctx.lineTo(90 * s, 42 * s);
    ctx.lineTo(79 * s, 42 * s);
    ctx.lineTo(86 * s, 56 * s);
    ctx.stroke();
  }

  build() {
    Canvas(this.ctx)
      .width(this.artSize).height(this.artSize)
      .onReady(() => {
        this.draw();
      })
  }
}

@Component
export struct KpArtEmpty {
  @Prop artSize: number = 112;
  private settings: RenderingContextSettings = new RenderingContextSettings(true);
  private ctx: CanvasRenderingContext2D = new CanvasRenderingContext2D(this.settings);

  private draw(): void {
    const ctx: CanvasRenderingContext2D = this.ctx;
    const s: number = ctx.width / 120;
    ctx.clearRect(0, 0, ctx.width, ctx.height);
    ctx.fillStyle = '#F0F8E9';
    kpCircle(ctx, 60 * s, 60 * s, 50 * s);
    ctx.fillStyle = '#E7D3B6';
    ctx.beginPath();
    ctx.ellipse(60 * s, 98 * s, 34 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6DAE65';
    ctx.lineWidth = 7 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(60 * s, 96 * s);
    ctx.lineTo(60 * s, 56 * s);
    ctx.stroke();
    ctx.fillStyle = '#8FD083';
    ctx.beginPath();
    ctx.moveTo(60 * s, 70 * s);
    ctx.bezierCurveTo(44 * s, 68 * s, 36 * s, 56 * s, 36 * s, 44 * s);
    ctx.bezierCurveTo(50 * s, 44 * s, 60 * s, 54 * s, 60 * s, 70 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6DC17A';
    ctx.beginPath();
    ctx.moveTo(60 * s, 60 * s);
    ctx.bezierCurveTo(74 * s, 58 * s, 82 * s, 48 * s, 82 * s, 36 * s);
    ctx.bezierCurveTo(68 * s, 36 * s, 60 * s, 46 * s, 60 * s, 60 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFD54A';
    kpCircle(ctx, 60 * s, 42 * s, 9 * s);
    ctx.strokeStyle = '#D99A1E';
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(60 * s, 42 * s);
    ctx.lineTo(65 * s, 37 * s);
    ctx.stroke();
  }

  build() {
    Canvas(this.ctx)
      .width(this.artSize).height(this.artSize)
      .onReady(() => {
        this.draw();
      })
  }
}

/** 状态卡（.home-state-card）：插画 + 标题 + 说明 + 主/次按钮 */
@Component
export struct KpStateCard {
  @Prop compact: boolean = false;
  @Prop artKey: string = DEFAULT_ART;
  @Prop artKind: string = ''; // '' 用分类插画，'error'/'empty' 用线性状态插画
  @Prop title: string = '';
  @Prop desc: string = '';
  @Prop primaryLabel: string = '';
  @Prop ghostLabel: string = '';
  onPrimary: () => void = () => {};
  onGhost: () => void = () => {};

  build() {
    Column() {
      Stack({ alignContent: Alignment.Center }) {
        if (this.artKind === 'error') {
          KpArtError({ artSize: this.compact ? 76 : 112 })
        } else if (this.artKind === 'empty') {
          KpArtEmpty({ artSize: this.compact ? 76 : 112 })
        } else {
          Image(kidArt(this.artKey))
            .width(this.compact ? 84 : 132)
            .height(this.compact ? 84 : 132)
            .objectFit(ImageFit.Cover)
            .borderRadius(this.compact ? 24 : 36)
            .clip(true)
        }
      }
      .width(this.compact ? 112 : 168)
      .height(this.compact ? 112 : 168)
      .backgroundColor('#FFF3D6')
      .borderRadius(this.compact ? 34 : 54)

      Text(this.title)
        .fontSize(this.compact ? 23 : 42)
        .fontWeight(900)
        .fontColor(KP_INK_STRONG)
        .textAlign(TextAlign.Center)
        .margin({ top: this.compact ? 14 : 24 })

      Text(this.desc)
        .fontSize(this.compact ? 13.5 : 22)
        .fontWeight(700)
        .fontColor(KP_INK_SOFT)
        .lineHeight(this.compact ? 21.6 : 36.3)
        .textAlign(TextAlign.Center)
        .margin({ top: this.compact ? 8 : 14 })

      if (this.primaryLabel.length > 0 || this.ghostLabel.length > 0) {
        Row({ space: this.compact ? 8 : 14 }) {
          if (this.primaryLabel.length > 0) {
            Row() {
              Text(this.primaryLabel)
                .fontSize(this.compact ? 14 : 23)
                .fontWeight(900)
                .fontColor('#3E1E0E')
                .maxLines(1)
            }
            .height(this.compact ? 46 : 72)
            .padding({ left: this.compact ? 18 : 36, right: this.compact ? 18 : 36 })
            .justifyContent(FlexAlign.Center)
            .borderRadius(this.compact ? 16 : 24).clip(true)
            .linearGradient({ angle: 180, colors: [['#FFB184', 0.0], ['#FF8C60', 1.0]] })
            .shadow({ radius: 4, color: '#DC6E46', offsetX: 0, offsetY: this.compact ? 4 : 6 })
            .onClick(() => {
              this.onPrimary();
            })
          }
          if (this.ghostLabel.length > 0) {
            Row() {
              Text(this.ghostLabel)
                .fontSize(this.compact ? 14 : 23)
                .fontWeight(900)
                .fontColor(KP_INK_STRONG)
                .maxLines(1)
            }
            .height(this.compact ? 46 : 72)
            .padding({ left: this.compact ? 18 : 36, right: this.compact ? 18 : 36 })
            .justifyContent(FlexAlign.Center)
            .borderRadius(this.compact ? 16 : 24).clip(true)
            .linearGradient({ angle: 180, colors: [['#FFFDF7', 0.0], ['#FFF2DF', 1.0]] })
            .shadow({ radius: 4, color: '#178A6034', offsetX: 0, offsetY: this.compact ? 3 : 5 })
            .onClick(() => {
              this.onGhost();
            })
          }
        }
        .margin({ top: this.compact ? 18 : 26 })
        .justifyContent(FlexAlign.Center)
      }
    }
    .width('100%')
    .constraintSize({ maxWidth: this.compact ? 340 : 800 })
    .padding({ left: this.compact ? 0 : 24, right: this.compact ? 0 : 24 })
    .alignItems(HorizontalAlign.Center)
  }
}
