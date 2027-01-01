import { computeAge, ruleOf, zoneOf } from '../common/Core';
import { KpArtError, KpBrandLogo, KpCloud, KpCta, KpRoot, KpSunGlow, kpToast } from './KpUi';
import { kidArt } from './KidV3';
import {
  KP_INK,
  KP_INK_MUTED,
  KP_INK_SOFT,
  KP_INK_STRONG
} from '../common/Theme';

// ============================================================
// 首启生日引导（严格对齐 Web app/birthday/birthday-view.tsx +
// app/kid-proto.css 412~444 / 1932~2110 与 Android ui/Screens.kt SetupScreen）：
// 天空渐变 + 太阳光晕 + 云朵；宽屏左侧品牌 + 问候气泡 + 三张倾斜插画、
// 右侧纸面卡（年/月/日滚轮、分区预览、确认 CTA）；紧凑竖排滚动。
// ============================================================

@Component
struct BirthArtCard {
  @Prop artKey: string = 'bunny';
  @Prop artW: number = 104;
  @Prop artH: number = 80;
  @Prop artRadius: number = 22;
  @Prop rotation: number = 0;
  @Prop ring: number = 5;

  build() {
    Stack({ alignContent: Alignment.Center }) {
      // 白色外环 rgba(255,255,255,.72)
      Stack()
        .width(this.artW + this.ring * 2)
        .height(this.artH + this.ring * 2)
        .borderRadius(this.artRadius + this.ring)
        .backgroundColor('#B8FFFFFF')
      // 插画本体
      Stack({ alignContent: Alignment.Center }) {
        Image(kidArt(this.artKey))
          .width('100%').height('100%')
          .objectFit(ImageFit.Cover)
      }
      .width(this.artW)
      .height(this.artH)
      .borderRadius(this.artRadius)
      .clip(true)
      .backgroundColor('#FFFFFF')
      .shadow({ radius: 16, color: '#386E4B30', offsetX: 0, offsetY: 8 })
    }
    .width(this.artW)
    .height(this.artH)
    .rotate({ z: 1, angle: this.rotation })
  }
}

@Component
struct BirthSpark {
  @Prop sparkSize: number = 16;
  @Prop sparkColor: string = '#FFE072';
  @Prop ring: number = 5;
  @Prop ringColor: string = '#40FFE072';

  build() {
    Stack({ alignContent: Alignment.Center }) {
      Stack()
        .width(this.sparkSize + this.ring * 2)
        .height(this.sparkSize + this.ring * 2)
        .borderRadius(999)
        .backgroundColor(this.ringColor)
      Stack()
        .width(this.sparkSize)
        .height(this.sparkSize)
        .borderRadius(999)
        .backgroundColor(this.sparkColor)
    }
    .width(this.sparkSize)
    .height(this.sparkSize)
  }
}

@Component
struct BirthWheel {
  @Prop compact: boolean = false;
  @Prop prevText: string = '';
  @Prop curText: string = '';
  @Prop nextText: string = '';
  @Prop unit: string = '';
  onUp: () => void = () => {};
  onDown: () => void = () => {};
  // 触摸滑动选择：记录本次手势已消费的纵向偏移（vp，向下为正）
  private dragBaseY: number = 0;

  private ghostH(): number {
    return this.compact ? 22 : 34;
  }

  build() {
    Stack({ alignContent: Alignment.BottomEnd }) {
      Column() {
        // ▲
        Row() {
          Text('▲')
            .fontSize(this.compact ? 13 : 19)
            .fontWeight(900)
            .fontColor('#B58B5E')
        }
        .width('100%')
        .height(this.compact ? 28 : 38)
        .justifyContent(FlexAlign.Center)
        .alignItems(VerticalAlign.Center)
        .onClick(() => {
          this.onUp();
        })
        // 上一档
        Row() {
          Text(this.prevText)
            .fontSize(this.compact ? 14 : 24)
            .fontWeight(800)
            .fontColor('#C7AC8D')
            .lineHeight(this.compact ? 19.6 : 33.6)
            .maxLines(1)
        }
        .width('100%')
        .height(this.ghostH())
        .justifyContent(FlexAlign.Center)
        .alignItems(VerticalAlign.Center)
        // 当前值
        Row() {
          Text(this.curText)
            .fontSize(this.compact ? 34 : 54)
            .fontWeight(800)
            .fontColor(KP_INK_STRONG)
            .lineHeight(this.compact ? 40.8 : 64.8)
            .maxLines(1)
        }
        .width('100%')
        .height(this.compact ? 42 : 66)
        .justifyContent(FlexAlign.Center)
        .alignItems(VerticalAlign.Center)
        // 下一档
        Row() {
          Text(this.nextText)
            .fontSize(this.compact ? 14 : 24)
            .fontWeight(800)
            .fontColor('#C7AC8D')
            .lineHeight(this.compact ? 19.6 : 33.6)
            .maxLines(1)
        }
        .width('100%')
        .height(this.ghostH())
        .justifyContent(FlexAlign.Center)
        .alignItems(VerticalAlign.Center)
        // ▼
        Row() {
          Text('▼')
            .fontSize(this.compact ? 13 : 19)
            .fontWeight(900)
            .fontColor('#B58B5E')
        }
        .width('100%')
        .height(this.compact ? 28 : 38)
        .justifyContent(FlexAlign.Center)
        .alignItems(VerticalAlign.Center)
        .onClick(() => {
          this.onDown();
        })
      }
      .width('100%')
      .height('100%')
      .padding({ left: this.compact ? 4 : 8, right: this.compact ? 4 : 8 })
      .justifyContent(FlexAlign.Center)
      .alignItems(HorizontalAlign.Center)

      Text(this.unit)
        .fontSize(this.compact ? 10.5 : 17)
        .fontWeight(900)
        .fontColor('#B18C66')
        .margin({ right: this.compact ? 8 : 16, bottom: this.compact ? 8 : 14 })
    }
    .width('100%')
    .height(this.compact ? 176 : 254)
    .borderRadius(this.compact ? 22 : 34)
    .backgroundColor('#FFF4E1')
    .border({ width: 3, color: '#CCFFFFFF' })
    .clip(true)
    // 支持在滚轮上直接上下滑动选择（与箭头点击并存；手指下滑取上一档，上滑取下一档）
    .gesture(
      PanGesture({ fingers: 1, direction: PanDirection.Vertical, distance: 8 })
        .onActionStart(() => {
          this.dragBaseY = 0;
        })
        .onActionUpdate((event: GestureEvent) => {
          const step: number = this.compact ? 30 : 46;
          const offset: number = event.offsetY;
          while (offset - this.dragBaseY >= step) {
            this.dragBaseY += step;
            this.onUp();
          }
          while (offset - this.dragBaseY <= -step) {
            this.dragBaseY -= step;
            this.onDown();
          }
        })
    )
  }
}

@Component
export struct SetupView {
  @StorageProp('winWidth') winWidth: number = 360;
  @StorageProp('winHeight') winHeight: number = 640;
  @Prop offline: string = '';
  // 家长中心修改生日模式：复用同一套生日滚轮页，初始值取当前生日，保存走 PATCH /api/settings
  @Prop editing: boolean = false;
  @Prop initialBirthday: string = '';
  // 家长中心修改生日：点击品牌头部返回宝宝端首页；首次引导没有首页可回，不启用
  @Prop homeEnabled: boolean = false;
  onSubmit: (birthday: string) => Promise<string> = (): Promise<string> => Promise.resolve('');
  onRetry: () => void = () => {};
  onSaved: () => void = () => {};
  onHome: () => void = () => {};
  @State year: number = 2024;
  @State month: number = 6;
  @State day: number = 1;
  @State busy: boolean = false;

  aboutToAppear(): void {
    const now: Date = new Date();
    const y: number = now.getFullYear() - 2;
    this.year = y < 2018 ? 2018 : y;
    const parts: string[] = this.initialBirthday.split('-');
    if (parts.length === 3) {
      const iy: number = Number(parts[0]);
      const im: number = Number(parts[1]);
      const id: number = Number(parts[2]);
      if (!isNaN(iy) && !isNaN(im) && !isNaN(id) && iy > 1900 && im >= 1 && im <= 12 && id >= 1) {
        this.year = this.clampYear(iy);
        this.month = im;
        this.day = id > this.maxDay() ? this.maxDay() : id;
      }
    }
  }

  private isCompact(): boolean {
    return this.winWidth < 600 && this.winHeight > this.winWidth;
  }

  private minYear(): number {
    return new Date().getFullYear() - 11;
  }

  private maxYear(): number {
    return new Date().getFullYear();
  }

  private maxDay(): number {
    return new Date(this.year, this.month, 0).getDate();
  }

  private safeDay(): number {
    const m: number = this.maxDay();
    return this.day > m ? m : (this.day < 1 ? 1 : this.day);
  }

  private pad2(n: number): string {
    return n < 10 ? '0' + n.toString() : n.toString();
  }

  private birth(): string {
    return this.year.toString() + '-' + this.pad2(this.month) + '-' + this.pad2(this.safeDay());
  }

  private clampYear(y: number): number {
    const lo: number = this.minYear();
    const hi: number = this.maxYear();
    return y < lo ? lo : (y > hi ? hi : y);
  }

  private yPrev(): number {
    return this.clampYear(this.year - 1);
  }

  private yNext(): number {
    return this.clampYear(this.year + 1);
  }

  private mPrev(): number {
    return ((this.month - 2 + 12) % 12) + 1;
  }

  private mNext(): number {
    return (this.month % 12) + 1;
  }

  private dPrev(): number {
    const dim: number = this.maxDay();
    return ((this.safeDay() - 2 + dim) % dim) + 1;
  }

  private dNext(): number {
    const dim: number = this.maxDay();
    return (this.safeDay() % dim) + 1;
  }

  private previewText(): string {
    const birth: string = this.birth();
    const age = computeAge(birth, new Date());
    const zone: string = zoneOf(age);
    const rule = ruleOf(zone);
    let s: string = age.years.toString() + ' 岁';
    if (age.months > 0) {
      s += ' ' + age.months.toString() + ' 个月';
    }
    s += ' · ' + zone + '分区 · 每天最多 ' + Math.floor(rule.dailySec / 60).toString() + ' 分钟 · 单次 ' +
      Math.floor(rule.onceSec / 60).toString() + ' 分钟';
    return s;
  }

  private stepYear(delta: number): void {
    if (this.busy) {
      return;
    }
    this.year = this.clampYear(this.year + delta);
    const m: number = this.maxDay();
    if (this.day > m) {
      this.day = m;
    }
  }

  private stepMonth(delta: number): void {
    if (this.busy) {
      return;
    }
    let y: number = this.year;
    let m: number = this.month + delta;
    if (m < 1) {
      if (y > this.minYear()) {
        y -= 1;
        m = 12;
      }
    } else if (m > 12) {
      if (y < this.maxYear()) {
        y += 1;
        m = 1;
      }
    }
    this.year = y;
    if (m >= 1 && m <= 12) {
      this.month = m;
    }
    const dim: number = this.maxDay();
    if (this.day > dim) {
      this.day = dim;
    }
  }

  private stepDay(delta: number): void {
    if (this.busy) {
      return;
    }
    const dim: number = this.maxDay();
    let next: number = this.safeDay() + delta;
    if (next > dim) {
      next = dim;
    }
    if (next < 1) {
      next = 1;
    }
    this.day = next;
  }

  private async submit(): Promise<void> {
    if (this.busy) {
      return;
    }
    if (this.safeDay() > this.maxDay()) {
      kpToast('请选择有效的日期');
      return;
    }
    this.busy = true;
    const msg: string = await this.onSubmit(this.birth());
    this.busy = false;
    if (msg.length > 0) {
      kpToast(this.editing ? '未通过后台授权或保存失败，生日未修改' : '保存失败，请检查网络后重试');
      return;
    }
    if (this.editing) {
      this.onSaved();
    }
  }

  // ---------- 背景 ----------

  @Builder Sky(compact: boolean) {
    Stack() {
      Stack() {
        KpSunGlow({ glowSize: 560 })
      }
      .width(560).height(560)
      .position({ x: (compact ? this.winWidth : 1536) - 480, y: -180 })

      Stack() {
        KpCloud({ alpha: 0.55, cloudScale: 0.72 })
      }
      .position({ x: 640, y: 74 })

      Stack() {
        KpCloud({ alpha: 0.55, cloudScale: 0.7 })
      }
      .position({ x: 40, y: 450 })
    }
    .width('100%').height('100%')
    .hitTestBehavior(HitTestMode.None)
  }

  // ---------- 气泡 + 三张倾斜插画 ----------

  @Builder Bubble(compact: boolean) {
    Stack({ alignContent: Alignment.BottomStart }) {
      Column() {
        Text('嗨，宝贝！')
          .fontSize(compact ? 20 : 38)
          .fontWeight(900)
          .fontColor(KP_INK_STRONG)
      }
      .padding({
        left: compact ? 16 : 30,
        right: compact ? 16 : 30,
        top: compact ? 8 : 15,
        bottom: compact ? 8 : 15
      })
      .borderRadius({
        topLeft: compact ? 20 : 38,
        topRight: compact ? 20 : 38,
        bottomLeft: compact ? 6 : 10,
        bottomRight: compact ? 20 : 38
      })
      .backgroundColor('#FFFDF7')
      .shadow({
        radius: compact ? 20 : 30,
        color: '#1F5A3C1E',
        offsetX: 0,
        offsetY: compact ? 12 : 18
      })

      // 气泡小尾巴
      Stack()
        .width(compact ? 20 : 34)
        .height(compact ? 20 : 34)
        .borderRadius({
          topLeft: 0,
          topRight: 0,
          bottomLeft: 0,
          bottomRight: compact ? 8 : 12
        })
        .backgroundColor('#FFFDF7')
        .margin({ left: compact ? 16 : 28 })
        .offset({ x: 0, y: compact ? 10 : 16 })
    }
    .rotate({ z: 1, angle: -3 })
  }

  @Builder BirthScene(compact: boolean) {
    Stack({ alignContent: Alignment.TopStart }) {
      // 问候气泡
      Stack() {
        this.Bubble(compact)
      }
      .position({ x: compact ? 18 : 108, y: compact ? 18 : 162 })

      if (compact) {
        // 三张倾斜插画
        Stack() {
          BirthArtCard({ artKey: 'bunny', artW: 104, artH: 80, artRadius: 22, rotation: -6, ring: 5 })
        }
        .position({ x: this.winWidth * 0.16, y: 92 })
        Stack() {
          BirthArtCard({ artKey: 'star', artW: 94, artH: 74, artRadius: 22, rotation: 5, ring: 5 })
        }
        .position({ x: this.winWidth * 0.41, y: 60 })
        Stack() {
          BirthArtCard({ artKey: 'moon', artW: 102, artH: 78, artRadius: 22, rotation: -3, ring: 5 })
        }
        .position({ x: this.winWidth * 0.66, y: 104 })
        // 星点
        Stack() {
          BirthSpark({ sparkSize: 16, sparkColor: '#FFE072', ring: 5, ringColor: '#40FFE072' })
        }
        .position({ x: this.winWidth * 0.54, y: 34 })
        Stack() {
          BirthSpark({ sparkSize: 12, sparkColor: '#FFB0B0', ring: 4, ringColor: '#3DFFB0B0' })
        }
        .position({ x: this.winWidth * 0.09, y: 176 })
        Stack() {
          BirthSpark({ sparkSize: 14, sparkColor: '#A8E4C3', ring: 5, ringColor: '#40A8E4C3' })
        }
        .position({ x: this.winWidth * 0.88, y: 180 })
      } else {
        Stack() {
          BirthArtCard({ artKey: 'bunny', artW: 350, artH: 256, artRadius: 40, rotation: -7, ring: 8 })
        }
        .position({ x: 116, y: 300 })
        Stack() {
          BirthArtCard({ artKey: 'star', artW: 300, artH: 226, artRadius: 40, rotation: 6, ring: 8 })
        }
        .position({ x: 410, y: 232 })
        Stack() {
          BirthArtCard({ artKey: 'moon', artW: 330, artH: 238, artRadius: 40, rotation: -3, ring: 8 })
        }
        .position({ x: 330, y: 548 })
        Stack() {
          BirthSpark({ sparkSize: 26, sparkColor: '#FFE072', ring: 8, ringColor: '#40FFE072' })
        }
        .position({ x: 496, y: 150 })
        Stack() {
          BirthSpark({ sparkSize: 20, sparkColor: '#FFB0B0', ring: 7, ringColor: '#3DFFB0B0' })
        }
        .position({ x: 84, y: 606 })
        Stack() {
          BirthSpark({ sparkSize: 24, sparkColor: '#A8E4C3', ring: 8, ringColor: '#40A8E4C3' })
        }
        .position({ x: 702, y: 646 })
      }
    }
    .width(compact ? '100%' : 760)
    .height(compact ? 210 : 1024)
    .hitTestBehavior(HitTestMode.None)
  }

  // ---------- 生日纸面卡 ----------

  @Builder OfflineBody(compact: boolean) {
    Column() {
      Stack().height(compact ? 8 : 40)
      Stack({ alignContent: Alignment.Center }) {
        KpArtError({ artSize: compact ? 76 : 112 })
      }
      .width(compact ? 112 : 168)
      .height(compact ? 112 : 168)
      .borderRadius(compact ? 34 : 54)
      .backgroundColor('#FFF3D6')
      Text('暂时连不上家里的服务端')
        .fontSize(compact ? 23 : 42)
        .fontWeight(900)
        .fontColor(KP_INK_STRONG)
        .textAlign(TextAlign.Center)
        .margin({ top: compact ? 14 : 24 })
      Text(this.offline)
        .fontSize(compact ? 13.5 : 22)
        .fontWeight(700)
        .fontColor(KP_INK_SOFT)
        .lineHeight(compact ? 21.6 : 36.3)
        .textAlign(TextAlign.Center)
        .margin({ top: compact ? 8 : 14 })
      Row() {
        KpCta({
          text: '重试连接',
          compact: compact,
          showPlay: false,
          onTap: () => {
            this.onRetry();
          }
        })
      }
      .margin({ top: compact ? 18 : 26 })
    }
    .width('100%')
    .alignItems(HorizontalAlign.Center)
  }

  @Builder CardBody(compact: boolean) {
    if (this.offline.length > 0) {
      this.OfflineBody(compact)
    } else {
      Text('欢迎来到 BabyVideo')
        .fontSize(compact ? 12 : 20)
        .fontWeight(800)
        .fontColor('#8C6A4B')
        .letterSpacing(compact ? 0.6 : 1.2)
      Text('宝贝的生日是哪一天？')
        .fontSize(compact ? 26 : 48)
        .fontWeight(900)
        .fontColor(KP_INK_STRONG)
        .lineHeight(compact ? 32.5 : 56.6)
        .letterSpacing(compact ? -0.3 : -0.8)
        .margin({ top: compact ? 7 : 12 })
      Text('只需填写出生年月日，就能看到适合当前年龄的动画啦')
        .fontSize(compact ? 13 : 21)
        .fontWeight(700)
        .fontColor(KP_INK_SOFT)
        .lineHeight(compact ? 20.15 : 33.6)
        .margin({ top: compact ? 8 : 14 })

      Row({ space: compact ? 8 : 16 }) {
        Column() {
          BirthWheel({
            compact: compact,
            prevText: this.yPrev().toString(),
            curText: this.year.toString(),
            nextText: this.yNext().toString(),
            unit: '年',
            onUp: () => {
              this.stepYear(-1);
            },
            onDown: () => {
              this.stepYear(1);
            }
          })
        }
        .layoutWeight(1)

        Column() {
          BirthWheel({
            compact: compact,
            prevText: this.mPrev().toString(),
            curText: this.month.toString(),
            nextText: this.mNext().toString(),
            unit: '月',
            onUp: () => {
              this.stepMonth(-1);
            },
            onDown: () => {
              this.stepMonth(1);
            }
          })
        }
        .layoutWeight(1)

        Column() {
          BirthWheel({
            compact: compact,
            prevText: this.dPrev().toString(),
            curText: this.safeDay().toString(),
            nextText: this.dNext().toString(),
            unit: '日',
            onUp: () => {
              this.stepDay(-1);
            },
            onDown: () => {
              this.stepDay(1);
            }
          })
        }
        .layoutWeight(1)
      }
      .width('100%')
      .alignItems(VerticalAlign.Top)
      .margin({ top: compact ? 14 : 24 })

      // 分区与时长预览
      Row() {
        Stack({ alignContent: Alignment.Center }) {
          Stack()
            .width(compact ? 18 : 22)
            .height(compact ? 18 : 22)
            .borderRadius(999)
            .backgroundColor('#336CBF77')
          Stack()
            .width(compact ? 10 : 14)
            .height(compact ? 10 : 14)
            .borderRadius(999)
            .backgroundColor('#6CBF77')
        }
        .width(compact ? 10 : 14)
        .height(compact ? 10 : 14)
        .margin({ right: compact ? 7 : 10 })

        Text(this.previewText())
          .fontSize(compact ? 12 : 18)
          .fontWeight(800)
          .fontColor('#3F5F47')
          .lineHeight(compact ? 17.4 : 26.1)
          .layoutWeight(1)
      }
      .width('100%')
      .constraintSize({ minHeight: compact ? 44 : 62 })
      .padding({
        left: compact ? 10 : 18,
        right: compact ? 10 : 18,
        top: compact ? 8 : 11,
        bottom: compact ? 8 : 11
      })
      .borderRadius(compact ? 16 : 24)
      .backgroundColor('#EAF4E3')
      .alignItems(VerticalAlign.Center)
      .margin({ top: compact ? 12 : 18 })

      Row() {
        KpCta({
          text: this.busy ? '正在保存…' : '确定，开始看动画',
          compact: compact,
          ctaEnabled: !this.busy,
          showPlay: true,
          fillWidth: true,
          onTap: () => {
            this.submit();
          }
        })
      }
      .width('100%')
      .margin({ top: compact ? 12 : 18 })

      Text('生日只在第一次使用时填写，之后可由家长在家长中心修改')
        .fontSize(compact ? 11 : 16)
        .fontWeight(700)
        .fontColor(KP_INK_MUTED)
        .lineHeight(compact ? 16.5 : 24)
        .textAlign(TextAlign.Center)
        .width('100%')
        .margin({ top: compact ? 10 : 16 })
    }
  }

  @Builder BirthCard(compact: boolean) {
    if (compact) {
      Column() {
        this.CardBody(true)
      }
      .width('100%')
      .alignItems(HorizontalAlign.Start)
      .padding({ left: 18, right: 18, top: 20, bottom: 18 })
      .borderRadius(30)
      .linearGradient({ angle: 180, colors: [['#FFFCF6', 0.0], ['#FFF8EC', 1.0]] })
      .shadow({ radius: 40, color: '#33463019', offsetX: 0, offsetY: 22 })
    } else {
      Column() {
        this.CardBody(false)
      }
      .width(660)
      .height(812)
      .alignItems(HorizontalAlign.Start)
      .padding({ left: 50, right: 50, top: 42, bottom: 34 })
      .borderRadius(50)
      .linearGradient({ angle: 180, colors: [['#FFFCF6', 0.0], ['#FFF8EC', 1.0]] })
      .shadow({ radius: 70, color: '#42463019', offsetX: 0, offsetY: 36 })
    }
  }

  // ---------- 页面 ----------

  @Builder CompactBody() {
    Stack({ alignContent: Alignment.TopStart }) {
      this.Sky(true)
      Column() {
        Row() {
          KpBrandLogo({ logoSize: 38 })
          Text('BabyVideo')
            .fontSize(22)
            .fontWeight(800)
            .fontColor(KP_INK)
            .letterSpacing(0.2)
            .margin({ left: 13 })
        }
        .width('100%')
        .padding({ left: 18, right: 18, top: 14 })
        .alignItems(VerticalAlign.Center)
        .onClick(() => {
          if (this.homeEnabled) {
            this.onHome();
          }
        })

        Scroll() {
          Column() {
            this.BirthScene(true)
            Column() {
              this.BirthCard(true)
            }
            .width('100%')
            .padding({ left: 14, right: 14, top: 4, bottom: 20 })
          }
          .width('100%')
          .alignItems(HorizontalAlign.Start)
        }
        .width('100%')
        .layoutWeight(1)
        .align(Alignment.Top)
        .scrollBar(BarState.Off)
        .edgeEffect(EdgeEffect.None)
      }
      .width('100%')
      .height('100%')
    }
    .width('100%')
    .height('100%')
    .clip(true)
    .linearGradient({
      angle: 180,
      colors: [['#B9E8FD', 0.0], ['#E1F6FF', 0.42], ['#FFF3DE', 1.0]]
    })
  }

  @Builder WideBody() {
    Stack({ alignContent: Alignment.TopStart }) {
      this.Sky(false)

      Row() {
        KpBrandLogo({ logoSize: 58 })
        Text('BabyVideo')
          .fontSize(36)
          .fontWeight(800)
          .fontColor(KP_INK)
          .letterSpacing(0.2)
          .margin({ left: 13 })
      }
      .alignItems(VerticalAlign.Center)
      .position({ x: 48, y: 36 })
      .onClick(() => {
        if (this.homeEnabled) {
          this.onHome();
        }
      })

      this.BirthScene(false)

      Stack() {
        this.BirthCard(false)
      }
      .position({ x: 804, y: 106 })
    }
    .width(1536)
    .height(1024)
    .clip(true)
    .linearGradient({
      angle: 180,
      colors: [['#B9E8FD', 0.0], ['#E1F6FF', 0.42], ['#FFF3DE', 1.0]]
    })
  }

  build() {
    KpRoot() {
      if (this.isCompact()) {
        this.CompactBody()
      } else {
        this.WideBody()
      }
    }
  }
}
