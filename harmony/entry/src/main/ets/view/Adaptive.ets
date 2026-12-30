import {
  COLOR_CARD,
  COLOR_FIELD,
  COLOR_INK,
  COLOR_MUTED,
  COLOR_PRIMARY,
  COLOR_PRIMARY_DEEP,
  COLOR_PRIMARY_SOFT,
  COLOR_SUB,
  COLOR_TAG_BG,
  COLOR_YELLOW
} from '../common/Theme';

// ============================================================
// 全端统一自适应工具：手机 / 平板 / 大屏、横竖屏、空态与封面比例
// 与 Web、Android 端保持一致的布局与交互
// ============================================================

export enum ScreenClass { Compact, Medium, Expanded }

export function screenClassOf(width: number): ScreenClass {
  if (width >= 840) {
    return ScreenClass.Expanded;
  }
  if (width >= 600) {
    return ScreenClass.Medium;
  }
  return ScreenClass.Compact;
}

export function gridColumnsOf(width: number): number {
  if (width >= 1200) {
    return 5;
  }
  if (width >= 900) {
    return 4;
  }
  if (width >= 600) {
    return 3;
  }
  return 2;
}

export function coverAspect(orientation: string): number {
  return orientation === 'portrait' ? 9 / 16 : 16 / 9;
}

export function orientationName(orientation: string): string {
  return orientation === 'portrait' ? '竖屏 9:16' : '横屏 16:9';
}

@Component
export struct CoverTile {
  @Prop serverBase: string = '';
  @Prop @Watch('resetCoverStage') cover: string = '';
  @Prop @Watch('resetCoverStage') fallbackCover: string = '';
  @Prop emoji: string = '🎬';
  @Prop from: string = '#FFF4D6';
  @Prop to: string = '#D3E8FF';
  @Prop orientation: string = 'landscape';
  @Prop badge: string = '';
  @Prop duration: string = '';
  @Prop footer: string = '';
  @Prop emojiSize: number = 42;
  @Prop radius: number = 20;
  @Prop fixedHeight: number = 0;
  @Prop fillHeight: boolean = false;
  @State coverStage: number = 0;

  private resetCoverStage(): void {
    this.coverStage = 0;
  }

  private activeCover(): string {
    const chain: string[] = [];
    if (this.cover.length > 0) {
      chain.push(this.cover);
    }
    if (this.fallbackCover.length > 0 && this.fallbackCover !== this.cover) {
      chain.push(this.fallbackCover);
    }
    return chain[this.coverStage] ?? '';
  }

  private absolute(path: string): string {
    if (path.length === 0) {
      return '';
    }
    if (path.startsWith('http://') || path.startsWith('https://')) {
      return path;
    }
    return this.serverBase + path;
  }

  @Builder
  CoverContent() {
      if (this.activeCover().length > 0) {
        Image(this.absolute(this.activeCover()))
          .width('100%').height('100%')
          .objectFit(this.fixedHeight > 0 && this.orientation === 'portrait' ? ImageFit.Contain : ImageFit.Cover)
          .onError(() => {
            this.coverStage += 1;
          })
      } else {
        Text(this.emoji.length > 0 ? this.emoji : '🎬')
          .fontSize(this.emojiSize)
      }
      if (this.badge.length > 0) {
        Text(this.badge)
          .fontSize(13).fontWeight(600).fontColor(Color.White)
          .backgroundColor('#8C263238').borderRadius(12)
          .padding({ left: 8, right: 8, top: 4, bottom: 4 })
          .align(Alignment.TopStart).margin({ top: 10, left: 10 })
      }
      if (this.duration.length > 0) {
        Text(this.duration)
          .fontSize(13).fontWeight(600).fontColor(Color.White)
          .backgroundColor('#A6263238').borderRadius(12)
          .padding({ left: 8, right: 8, top: 4, bottom: 4 })
          .align(Alignment.BottomEnd).margin({ right: 10, bottom: 10 })
      }
      if (this.footer.length > 0) {
        Text(this.footer)
          .fontSize(13).fontWeight(600).fontColor(Color.White)
          .backgroundColor('#8C263238').borderRadius(12)
          .padding({ left: 8, right: 8, top: 4, bottom: 4 })
          .align(Alignment.BottomStart).margin({ left: 10, bottom: 10 })
      }
  }

  build() {
    if (this.fillHeight) {
      Stack() { this.CoverContent() }
        .width('100%').height('100%')
        .borderRadius(this.radius).clip(true)
        .linearGradient({ angle: 135, colors: [[this.from, 0.0], [this.to, 1.0]] })
    } else if (this.fixedHeight > 0) {
      Stack() { this.CoverContent() }
        .width('100%').height(this.fixedHeight)
        .borderRadius(this.radius).clip(true)
        .linearGradient({ angle: 135, colors: [[this.from, 0.0], [this.to, 1.0]] })
    } else {
      Stack() { this.CoverContent() }
        .width('100%').aspectRatio(coverAspect(this.orientation))
        .borderRadius(this.radius).clip(true)
        .linearGradient({ angle: 135, colors: [[this.from, 0.0], [this.to, 1.0]] })
    }
  }
}

@Component
export struct EmptyStateCard {
  @Prop icon: string = '📭';
  @Prop title: string = '';
  @Prop desc: string = '';
  @Prop steps: string[] = [];
  @Prop action: string = '';
  onAction: () => void = () => {};

  build() {
    Column() {
      Text(this.icon)
        .fontSize(40)
        .width(88).height(88).textAlign(TextAlign.Center)
        .backgroundColor(COLOR_PRIMARY_SOFT).borderRadius(44)
        .margin({ top: 0 })

      Text(this.title)
        .fontSize(24).fontWeight(FontWeight.Bold).fontColor(COLOR_INK)
        .textAlign(TextAlign.Center).lineHeight(32).margin({ top: 18 })

      Text(this.desc)
        .fontSize(16).fontColor(COLOR_SUB)
        .textAlign(TextAlign.Center).lineHeight(24).margin({ top: 10 })

      if (this.steps.length > 0) {
        Scroll() {
          Row({ space: 8 }) {
            ForEach(this.steps, (s: string, i: number) => {
              if (i > 0) {
                Text('→').fontSize(14).fontWeight(FontWeight.Bold).fontColor(COLOR_MUTED)
              }
              Text(s)
                .fontSize(14).fontWeight(600).fontColor(COLOR_SUB)
                .backgroundColor(COLOR_TAG_BG).borderRadius(12)
                .padding({ left: 12, right: 12, top: 6, bottom: 6 })
            }, (s: string, i: number) => i.toString())
          }
        }
        .scrollable(ScrollDirection.Horizontal)
        .scrollBar(BarState.Off)
        .margin({ top: 18 })
      }

      if (this.action.length > 0) {
        Button(this.action)
          .width('72%').height(56).borderRadius(20)
          .backgroundColor(COLOR_PRIMARY).fontColor(Color.White)
          .fontSize(18).fontWeight(600)
          .margin({ top: 24 })
          .onClick(() => {
            this.onAction();
          })
      }
    }
    .width('100%').constraintSize({ maxWidth: 560 })
    .padding({ left: 24, right: 24, top: 36, bottom: 36 })
    .backgroundColor(COLOR_CARD).borderRadius(28)
    .shadow({ radius: 16, color: '#14263238', offsetX: 0, offsetY: 6 })
    .alignItems(HorizontalAlign.Center)
  }
}
