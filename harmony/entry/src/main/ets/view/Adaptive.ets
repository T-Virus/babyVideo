// ============================================================
// 封面比例与封面渲染（家长设置 SettingsView 使用）
// ============================================================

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
  @Prop from: string = '#FFEFB9';
  @Prop to: string = '#F6CFBB';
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

