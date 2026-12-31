import {
  COLOR_CARD,
  COLOR_DISABLED_BG,
  COLOR_LINE,
  COLOR_MUTED,
  COLOR_ON_PRIMARY,
  COLOR_PRIMARY,
  COLOR_PRIMARY_DEEP,
  COLOR_PRIMARY_SOFT,
  COLOR_SUB
} from '../common/Theme';

// ============================================================
// 家长中心（SettingsView）沿用的 V2 极简版通用组件
// 宝宝端页面已全部迁移到 KpUi.ets 的原型设计系统
// 大圆角、柔和阴影、图像优先、低刺激；关键触控 ≥ 56vp
// ============================================================

/** 主按钮：橙底墨绿字，默认高 62、圆角 22 */
@Component
export struct VCtaButton {
  @Prop text: string = '';
  @Prop active: boolean = true;
  @Prop btnHeight: number = 62;
  @Prop bgColor: string = COLOR_PRIMARY;
  @Prop fgColor: string = COLOR_ON_PRIMARY;
  onTap: () => void = () => {};

  build() {
    Button(this.text)
      .type(ButtonType.Normal)
      .width('100%').height(this.btnHeight).borderRadius(22)
      .backgroundColor(this.active ? this.bgColor : COLOR_DISABLED_BG)
      .fontColor(this.active ? this.fgColor : COLOR_MUTED)
      .fontSize(20).fontWeight(FontWeight.Bold)
      .enabled(this.active)
      .shadow({
        radius: this.active ? 12 : 0,
        color: this.active ? '#55D9845F' : '#00000000',
        offsetX: 0,
        offsetY: this.active ? 6 : 0
      })
      .onClick(() => {
        if (this.active) {
          this.onTap();
        }
      })
  }
}

/** 浅色小按钮：48 高、圆角 16、浅珊瑚底深橙字 */
@Component
export struct VSmallButton {
  @Prop text: string = '';
  @Prop active: boolean = true;
  onTap: () => void = () => {};

  build() {
    Row() {
      Text(this.text)
        .fontSize(15).fontWeight(FontWeight.Bold)
        .fontColor(this.active ? COLOR_PRIMARY_DEEP : COLOR_MUTED)
        .maxLines(1)
    }
    .height(48).padding({ left: 16, right: 16 }).justifyContent(FlexAlign.Center)
    .backgroundColor(this.active ? COLOR_PRIMARY_SOFT : COLOR_DISABLED_BG)
    .borderRadius(16)
    .onClick(() => {
      if (this.active) {
        this.onTap();
      }
    })
  }
}

/** 开关：72×56 触控区、64×36 轨道 + 30 圆点 */
@Component
export struct VSwitch {
  @Prop checked: boolean = false;
  @Prop active: boolean = true;
  onToggle: () => void = () => {};

  build() {
    Row() {
      Row() {
        Row() {
        }
        .width(30).height(30).borderRadius(15).backgroundColor(Color.White)
      }
      .width(64).height(36).borderRadius(18).padding(3)
      .backgroundColor(this.checked ? COLOR_PRIMARY : COLOR_DISABLED_BG)
      .justifyContent(this.checked ? FlexAlign.End : FlexAlign.Start)
      .alignItems(VerticalAlign.Center)
    }
    .width(72).height(56).justifyContent(FlexAlign.Center).alignItems(VerticalAlign.Center)
    .opacity(this.active ? 1 : 0.5)
    .onClick(() => {
      if (this.active) {
        this.onToggle();
      }
    })
  }
}

/** 选项胶囊：56 高、圆角 18、选中橙底墨绿字 */
@Component
export struct VChip {
  @Prop text: string = '';
  @Prop selected: boolean = false;
  @Prop active: boolean = true;
  onTap: () => void = () => {};

  build() {
    Row() {
      Text(this.text)
        .fontSize(15).fontWeight(FontWeight.Bold)
        .fontColor(this.selected ? COLOR_ON_PRIMARY : COLOR_SUB)
        .maxLines(1)
    }
    .height(56).padding({ left: 12, right: 12 }).justifyContent(FlexAlign.Center)
    .backgroundColor(this.selected ? COLOR_PRIMARY : COLOR_CARD)
    .borderRadius(18)
    .border({ width: this.selected ? 0 : 1, color: COLOR_LINE })
    .onClick(() => {
      if (this.active && !this.selected) {
        this.onTap();
      }
    })
  }
}
