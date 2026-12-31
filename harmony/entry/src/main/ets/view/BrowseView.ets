import {
  CollectionItem,
  EpisodeItem,
  SettingsProfile,
  emptyCollection,
  emptySettings
} from '../common/Models';
import { visibleCollection } from '../common/Core';
import { collectionResume, getWatchProgress } from '../common/WatchProgress';
import {
  KID_CAT_ORDER,
  KidCat,
  kidArt,
  kidCat,
  kidCatOfCollection,
  paceLabel
} from './KidV3';
import { KP_INK_SOFT, KP_INK_STRONG } from '../common/Theme';
import { KpCover, KpCta, KpIcon, KpRoot, KpSubSky, KpSubTop } from './KpUi';

// ============================================================
// 浏览类页面（严格对齐 Web components/kid-proto/category-screen.tsx + app/kid-proto.css
// 与 Android ui/KidBrowse.kt）：
// - 分类入口：天空头 + 纸面面板 + 2/4 列分类磁贴
// - 分类 / 我的收藏：天空头（眉标 + 分类名 + 家长）+ 纸面面板（分类头图 + 合集卡网格）
// 数据仍走 visibleCollection / collectionResume，不改业务规则。
// ============================================================

interface LibResume {
  epNo: number;
  pct: number;
}

interface LibMetrics {
  radius: number;
  fixedH: number;
  artMargin: number;
  artH: number;
  artRadius: number;
  badgeTop: number;
  badgeLeft: number;
  badgeH: number;
  badgePad: number;
  badgeFs: number;
  pillOverlap: number;
  pillH: number;
  pillMin: number;
  pillMax: number;
  pillPad: number;
  pillFs: number;
  showDesc: boolean;
  metaTop: number;
  metaEnd: number;
  metaBottom: number;
  metaStart: number;
  metaFs: number;
  arrow: number;
  arrowIcon: number;
  progressH: number;
  showProgress: boolean;
  progressTopPad: number;
  progressHPad: number;
  progressBottomPad: number;
}

function libMetrics(phone: boolean, isFav: boolean): LibMetrics {
  if (phone && isFav) {
    return {
      radius: 24, fixedH: 0,
      artMargin: 9, artH: 104, artRadius: 18,
      badgeTop: 16, badgeLeft: 16, badgeH: 24, badgePad: 8, badgeFs: 10.5,
      pillOverlap: 19, pillH: 34, pillMin: 0.84, pillMax: 0.88, pillPad: 9, pillFs: 14.5,
      showDesc: false,
      metaTop: 8, metaEnd: 10, metaBottom: 11, metaStart: 10, metaFs: 11,
      arrow: 28, arrowIcon: 14,
      progressH: 5, showProgress: true, progressTopPad: 0, progressHPad: 12, progressBottomPad: 8
    };
  }
  if (phone) {
    return {
      radius: 26, fixedH: 0,
      artMargin: 10, artH: 116, artRadius: 20,
      badgeTop: 18, badgeLeft: 18, badgeH: 26, badgePad: 9, badgeFs: 11,
      pillOverlap: 22, pillH: 38, pillMin: 0.82, pillMax: 0.90, pillPad: 10, pillFs: 17,
      showDesc: false,
      metaTop: 9, metaEnd: 11, metaBottom: 12, metaStart: 11, metaFs: 11.5,
      arrow: 30, arrowIcon: 14,
      progressH: 5, showProgress: false, progressTopPad: 0, progressHPad: 12, progressBottomPad: 8
    };
  }
  if (isFav) {
    return {
      radius: 34, fixedH: 296,
      artMargin: 12, artH: 140, artRadius: 26,
      badgeTop: 22, badgeLeft: 22, badgeH: 30, badgePad: 11, badgeFs: 14,
      pillOverlap: 24, pillH: 48, pillMin: 0.80, pillMax: 0.88, pillPad: 16, pillFs: 24,
      showDesc: false,
      metaTop: 10, metaEnd: 14, metaBottom: 16, metaStart: 18, metaFs: 15,
      arrow: 40, arrowIcon: 22,
      progressH: 8, showProgress: true, progressTopPad: 10, progressHPad: 18, progressBottomPad: 0
    };
  }
  return {
    radius: 38, fixedH: 500,
    artMargin: 14, artH: 250, artRadius: 30,
    badgeTop: 26, badgeLeft: 26, badgeH: 36, badgePad: 14, badgeFs: 16,
    pillOverlap: 32, pillH: 64, pillMin: 0.78, pillMax: 0.88, pillPad: 22, pillFs: 30,
    showDesc: true,
    metaTop: 12, metaEnd: 18, metaBottom: 20, metaStart: 24, metaFs: 18,
    arrow: 52, arrowIcon: 22,
    progressH: 8, showProgress: false, progressTopPad: 0, progressHPad: 18, progressBottomPad: 0
  };
}

// ---------- 合集卡片（.lib-card） ----------

@Component
struct KpLibCard {
  @Prop serverBase: string = '';
  @Prop collection: CollectionItem = emptyCollection();
  @Prop episodes: EpisodeItem[] = [];
  @Prop isFav: boolean = false;
  @Prop phone: boolean = false;
  @Prop progressRevision: number = 0;
  onTap: () => void = () => {};

  private m(): LibMetrics {
    return libMetrics(this.phone, this.isFav);
  }

  private eps(): EpisodeItem[] {
    const out: EpisodeItem[] = [];
    for (let i: number = 0; i < this.episodes.length; i++) {
      if (this.episodes[i].collectionId === this.collection.id) {
        out.push(this.episodes[i]);
      }
    }
    out.sort((a: EpisodeItem, b: EpisodeItem) => a.no - b.no);
    return out;
  }

  private resume(): LibResume | null {
    const eps: EpisodeItem[] = this.eps();
    if (eps.length === 0) {
      return null;
    }
    const target = collectionResume(this.collection.id, eps);
    if (target === null) {
      return null;
    }
    let ep: EpisodeItem | null = null;
    for (let i: number = 0; i < eps.length; i++) {
      if (eps[i].id === target.episodeId) {
        ep = eps[i];
        break;
      }
    }
    if (ep === null) {
      return null;
    }
    const p = getWatchProgress(ep.id);
    const dur: number = p !== null && p.durationSec > 0 ? p.durationSec : ep.duration;
    const raw: number = dur > 0 ? Math.round(target.posSec * 100 / dur) : 0;
    const pct: number = raw < 1 ? 1 : (raw > 99 ? 99 : raw);
    return { epNo: ep.no, pct: pct };
  }

  private resumePct(): number {
    const r: LibResume | null = this.resume();
    return r === null ? 0 : r.pct;
  }

  private badgeText(): string {
    const n: number = this.eps().length;
    const rs: LibResume | null = this.resume();
    if (this.isFav) {
      return rs !== null ? '看到 ' + rs.pct.toString() + '%' : '共 ' + n.toString() + ' 集';
    }
    return rs !== null ? '上次看到第 ' + rs.epNo.toString() + ' 集' : '共 ' + n.toString() + ' 集';
  }

  private pctStr(v: number): string {
    return Math.round(v * 100).toString() + '%';
  }

  private pctW(p: number): string {
    return p.toString() + '%';
  }

  private ink(): string {
    return kidCatOfCollection(this.collection.cat).ink;
  }

  @Builder
  CardArt() {
    Column() {
      Stack() {
        KpCover({
          serverBase: this.serverBase,
          cover: this.collection.cover,
          artKey: kidCatOfCollection(this.collection.cat).art
        })
      }
      .width('100%').height(this.m().artH)
      .borderRadius(this.m().artRadius).clip(true)
      .backgroundColor('#47FFFFFF')
    }
    .width('100%')
    .padding({ left: this.m().artMargin, right: this.m().artMargin, top: this.m().artMargin })
  }

  @Builder
  CardPill() {
    Stack({ alignContent: Alignment.Top }) {
      Row() {
        Text(this.collection.title)
          .fontSize(this.m().pillFs).fontWeight(900).fontColor(KP_INK_STRONG)
          .letterSpacing(0.5).maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
      }
      .height(this.m().pillH)
      .constraintSize({ minWidth: this.pctStr(this.m().pillMin), maxWidth: this.pctStr(this.m().pillMax) })
      .padding({ left: this.m().pillPad, right: this.m().pillPad })
      .justifyContent(FlexAlign.Center)
      .borderRadius(999)
      .linearGradient({ angle: 180, colors: [['#FFFDF7', 0.0], ['#FFF3DE', 1.0]] })
      .shadow({ radius: 5, color: '#1F785028', offsetX: 0, offsetY: 3 })
      .offset({ y: -this.m().pillOverlap })
    }
    .width('100%').height(this.m().pillH - this.m().pillOverlap)
  }

  @Builder
  CardDesc() {
    if (this.m().showDesc) {
      Column() {
        Text(this.collection.desc)
          .width('100%')
          .fontSize(19).fontWeight(600).fontColor(KP_INK_SOFT).lineHeight(29.45)
          .textAlign(TextAlign.Center).maxLines(2).textOverflow({ overflow: TextOverflow.Ellipsis })
          .constraintSize({ minHeight: 59 })
      }
      .width('100%').padding({ left: 24, right: 24, top: 14 })
    }
  }

  @Builder
  CardProgress() {
    if (this.m().showProgress && this.resume() !== null) {
      Column() {
        Row() {
          Row()
            .width(this.pctW(this.resumePct() < 1 ? 1 : this.resumePct()))
            .height(this.m().progressH).borderRadius(99)
            .backgroundColor(this.ink())
        }
        .width('100%').height(this.m().progressH).borderRadius(99).backgroundColor('#8CFFFFFF')
      }
      .width('100%')
      .padding({
        left: this.m().progressHPad,
        right: this.m().progressHPad,
        top: this.m().progressTopPad,
        bottom: this.m().progressBottomPad
      })
    }
  }

  @Builder
  CardMeta() {
    Row() {
      Text('共 ' + this.eps().length.toString() + ' 集 · ' + paceLabel(this.collection.pace))
        .fontSize(this.m().metaFs).fontWeight(800).fontColor(KP_INK_SOFT)
        .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        .layoutWeight(1)
      Stack({ alignContent: Alignment.Center }) {
        KpIcon({ kind: 'arrowRight', iconColor: KP_INK_STRONG, iconSize: this.m().arrowIcon })
      }
      .width(this.m().arrow).height(this.m().arrow)
      .borderRadius(999).backgroundColor('#E6FFFCF4')
      .shadow({ radius: 4, color: '#1F785028', offsetX: 0, offsetY: 2 })
      .margin({ left: 10 })
    }
    .width('100%')
    .padding({
      left: this.m().metaStart,
      right: this.m().metaEnd,
      top: this.m().showDesc ? 0 : this.m().metaTop,
      bottom: this.m().metaBottom
    })
    .alignItems(VerticalAlign.Center)
  }

  @Builder
  CardColumn() {
    if (this.phone) {
      Column() {
        this.CardArt()
        this.CardPill()
        this.CardDesc()
        this.CardProgress()
        this.CardMeta()
      }
      .width('100%')
    } else {
      Column() {
        this.CardArt()
        this.CardPill()
        this.CardDesc()
        this.CardProgress()
        Blank()
        this.CardMeta()
      }
      .width('100%').height('100%')
    }
  }

  @Builder
  CardBadge() {
    Row() {
      Text(this.badgeText())
        .fontSize(this.m().badgeFs).fontWeight(900).fontColor(this.ink()).maxLines(1)
    }
    .height(this.m().badgeH)
    .padding({ left: this.m().badgePad, right: this.m().badgePad })
    .borderRadius(999)
    .backgroundColor('#EDFFFCF4')
    .shadow({ radius: 5, color: '#1F503214', offsetX: 0, offsetY: 2 })
    .position({ x: this.m().badgeLeft, y: this.m().badgeTop })
  }

  build() {
    if (this.phone) {
      Stack({ alignContent: Alignment.TopStart }) {
        this.CardColumn()
        this.CardBadge()
      }
      .width('100%')
      .borderRadius(this.m().radius).clip(true)
      .linearGradient({
        angle: 180,
        colors: [[kidCatOfCollection(this.collection.cat).c1, 0.0], [kidCatOfCollection(this.collection.cat).c2, 1.0]]
      })
      .shadow({ radius: 14, color: '#24645023', offsetX: 0, offsetY: 8 })
      .onClick(() => {
        this.onTap();
      })
    } else {
      Stack({ alignContent: Alignment.TopStart }) {
        this.CardColumn()
        this.CardBadge()
      }
      .width('100%').height(this.m().fixedH)
      .borderRadius(this.m().radius).clip(true)
      .linearGradient({
        angle: 180,
        colors: [[kidCatOfCollection(this.collection.cat).c1, 0.0], [kidCatOfCollection(this.collection.cat).c2, 1.0]]
      })
      .shadow({ radius: 14, color: '#24645023', offsetX: 0, offsetY: 8 })
      .onClick(() => {
        this.onTap();
      })
    }
  }
}

// ---------- 分类头图（.cat-hero） ----------

@Component
struct KpCatHero {
  @Prop compact: boolean = false;
  @Prop catId: string = 'habit';
  @Prop isFav: boolean = false;
  @Prop count: number = 0;

  private meta(): KidCat {
    return kidCat(this.catId);
  }

  build() {
    Row() {
      Stack({ alignContent: Alignment.Center }) {
        Image(kidArt(this.meta().art))
          .width('100%').height('100%').objectFit(ImageFit.Cover)
      }
      .width(this.compact ? 54 : 78)
      .height(this.compact ? 54 : 78)
      .borderRadius(this.compact ? 18 : 24).clip(true)
      .backgroundColor('#FFFFFF')
      .shadow({ radius: this.compact ? 5 : 8, color: '#24905A1E', offsetX: 0, offsetY: this.compact ? 3 : 4 })

      Column() {
        Text(this.meta().tagline)
          .fontSize(this.compact ? 16 : 27).fontWeight(900).fontColor(KP_INK_STRONG)
          .letterSpacing(-0.2).maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        Text(this.meta().sub)
          .fontSize(this.compact ? 12 : 17).fontWeight(700).fontColor(KP_INK_SOFT)
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
          .margin({ top: this.compact ? 3 : 4 })
      }
      .alignItems(HorizontalAlign.Start)
      .layoutWeight(1)
      .margin({ left: this.compact ? 11 : 20 })

      Row() {
        Text(this.isFav ? '喜欢的故事都在这里' : '共 ' + this.count.toString() + ' 个故事')
          .fontSize(this.compact ? 11 : 18).fontWeight(800).fontColor(KP_INK_SOFT).maxLines(1)
      }
      .height(this.compact ? 32 : 48)
      .padding({ left: this.compact ? 10 : 20, right: this.compact ? 10 : 20 })
      .borderRadius(999)
      .backgroundColor('#CCFFFDF7')
      .margin({ left: 8 })
    }
    .width('100%')
    .height(this.compact ? 74 : 96)
    .padding({ left: this.compact ? 12 : 24, right: this.compact ? 12 : 24 })
    .alignItems(VerticalAlign.Center)
    .borderRadius(this.compact ? 22 : 30).clip(true)
    .backgroundColor(this.meta().soft)
  }
}

// ---------- 分类空态（.cat-empty） ----------

@Component
struct KpCatEmptyCard {
  @Prop compact: boolean = false;
  @Prop title: string = '';
  @Prop desc: string = '';
  onCta: () => void = () => {};

  build() {
    Column() {
      Stack({ alignContent: Alignment.Center }) {
        Image($r('app.media.kid_star'))
          .width(this.compact ? 86 : 132)
          .height(this.compact ? 86 : 132)
          .objectFit(ImageFit.Cover)
          .borderRadius(this.compact ? 24 : 36).clip(true)
      }
      .width(this.compact ? 116 : 168)
      .height(this.compact ? 116 : 168)
      .borderRadius(this.compact ? 36 : 54)
      .backgroundColor('#FFF3D6')

      Text(this.title)
        .fontSize(this.compact ? 22 : 36).fontWeight(900).fontColor(KP_INK_STRONG)
        .textAlign(TextAlign.Center)
        .margin({ top: this.compact ? 14 : 22 })

      Text(this.desc)
        .fontSize(this.compact ? 13.5 : 21).fontWeight(700).fontColor(KP_INK_SOFT)
        .lineHeight(this.compact ? 21.6 : 31.5)
        .textAlign(TextAlign.Center)
        .constraintSize({ maxWidth: this.compact ? 280 : 560 })
        .margin({ top: this.compact ? 8 : 10 })

      Row() {
        KpCta({
          text: '去挑一个故事',
          compact: this.compact,
          onTap: () => {
            this.onCta();
          }
        })
      }
      .margin({ top: this.compact ? 18 : 24 })
    }
    .padding({
      left: this.compact ? 24 : 40,
      right: this.compact ? 24 : 40,
      bottom: this.compact ? 32 : 40
    })
    .alignItems(HorizontalAlign.Center)
  }
}

// ---------- 分类 / 收藏 面板内容（头图 + 合集卡网格 / 空态） ----------

@Component
struct KpCategoryPanel {
  @Prop compact: boolean = false;
  @Prop catId: string = 'habit';
  @Prop serverBase: string = '';
  @Prop list: CollectionItem[] = [];
  @Prop episodes: EpisodeItem[] = [];
  @Prop locked: boolean = false;
  @Prop progressRevision: number = 0;
  onOpenCollection: (cid: string) => void = () => {};
  onEnd: (type: string) => void = () => {};
  onBack: () => void = () => {};

  private isFav(): boolean {
    return this.catId === 'favorites';
  }

  private cols(): number {
    return this.compact ? 2 : 4;
  }

  private gridRows(): (CollectionItem | null)[][] {
    const cols: number = this.cols();
    const cells: (CollectionItem | null)[] = [];
    for (let i: number = 0; i < this.list.length; i++) {
      cells.push(this.list[i]);
    }
    while (cells.length % cols !== 0) {
      cells.push(null);
    }
    const out: (CollectionItem | null)[][] = [];
    for (let i: number = 0; i < cells.length; i += cols) {
      const row: (CollectionItem | null)[] = [];
      for (let j: number = 0; j < cols; j++) {
        row.push(cells[i + j]);
      }
      out.push(row);
    }
    return out;
  }

  private rowSig(row: (CollectionItem | null)[]): string {
    let s: string = '';
    for (let i: number = 0; i < row.length; i++) {
      const c: CollectionItem | null = row[i];
      s += (c === null ? 'e' : c.id) + ',';
    }
    return s;
  }

  private cardTap(cid: string): void {
    if (this.locked) {
      this.onEnd('daily');
    } else {
      this.onOpenCollection(cid);
    }
  }

  build() {
    if (this.list.length === 0) {
      Stack({ alignContent: Alignment.Center }) {
        KpCatEmptyCard({
          compact: this.compact,
          title: this.isFav() ? '还没有喜欢的故事' : '这里还没有合适的故事',
          desc: this.isFav()
            ? '点开喜欢的动画，按一下星星就能收藏啦。'
            : '可以换一个分类看看，或请家长在设置里调整生日与节奏选项。',
          onCta: () => {
            this.onBack();
          }
        })
      }
      .width('100%').height('100%')
    } else if (this.compact) {
      Column() {
        KpCatHero({
          compact: true,
          catId: this.catId,
          isFav: this.isFav(),
          count: this.list.length
        })
        Scroll() {
          Column({ space: 12 }) {
            ForEach(this.gridRows(), (row: (CollectionItem | null)[], ridx: number) => {
              Row({ space: 12 }) {
                ForEach(row, (c: CollectionItem | null, cidx: number) => {
                  Column() {
                    if (c !== null) {
                      KpLibCard({
                        serverBase: this.serverBase,
                        collection: c,
                        episodes: this.episodes,
                        isFav: this.isFav(),
                        phone: true,
                        progressRevision: this.progressRevision,
                        onTap: () => {
                          this.cardTap(c.id);
                        }
                      })
                    }
                  }
                  .layoutWeight(1)
                }, (c: CollectionItem | null, cidx: number) => c === null
                  ? 'e' + cidx.toString()
                  : c.id + '-' + this.progressRevision.toString())
              }
              .width('100%').alignItems(VerticalAlign.Top)
            }, (row: (CollectionItem | null)[], ridx: number) => ridx.toString() + '-' + this.rowSig(row))
          }
          .width('100%').padding({ top: 14, bottom: 26 })
        }
        .width('100%').layoutWeight(1).scrollBar(BarState.Off)
      }
      .width('100%').height('100%')
      .padding({ left: 16, right: 16, top: 14 })
    } else {
      Column() {
        KpCatHero({
          compact: false,
          catId: this.catId,
          isFav: this.isFav(),
          count: this.list.length
        })
        Scroll() {
          Column({ space: 20 }) {
            ForEach(this.gridRows(), (row: (CollectionItem | null)[], ridx: number) => {
              Row({ space: 20 }) {
                ForEach(row, (c: CollectionItem | null, cidx: number) => {
                  Column() {
                    if (c !== null) {
                      KpLibCard({
                        serverBase: this.serverBase,
                        collection: c,
                        episodes: this.episodes,
                        isFav: this.isFav(),
                        phone: false,
                        progressRevision: this.progressRevision,
                        onTap: () => {
                          this.cardTap(c.id);
                        }
                      })
                    }
                  }
                  .layoutWeight(1)
                }, (c: CollectionItem | null, cidx: number) => c === null
                  ? 'e' + cidx.toString()
                  : c.id + '-' + this.progressRevision.toString())
              }
              .width('100%').alignItems(VerticalAlign.Top)
            }, (row: (CollectionItem | null)[], ridx: number) => ridx.toString() + '-' + this.rowSig(row))
          }
          .width('100%').padding({ top: 20, bottom: 4 })
        }
        .width('100%').layoutWeight(1).scrollBar(BarState.Off)
      }
      .width('100%').height('100%')
      .padding({ left: 40, right: 40, top: 28, bottom: 26 })
    }
  }
}

// ============================================================
// 分类入口（CategoriesView）
// ============================================================

@Component
export struct CategoriesView {
  @StorageProp('winWidth') winWidth: number = 360;
  @StorageProp('winHeight') winHeight: number = 640;
  onBack: () => void = () => {};
  onOpenCategory: (id: string) => void = () => {};
  onOpenFavorites: () => void = () => {};
  onOpenParent: () => void = () => {};

  private isCompact(): boolean {
    return this.winWidth < 600 && this.winHeight > this.winWidth;
  }

  private cols(): number {
    return this.isCompact() ? 2 : 4;
  }

  private catRows(): (string | null)[][] {
    const cols: number = this.cols();
    const cells: (string | null)[] = [];
    for (let i: number = 0; i < KID_CAT_ORDER.length; i++) {
      cells.push(KID_CAT_ORDER[i]);
    }
    while (cells.length % cols !== 0) {
      cells.push(null);
    }
    const out: (string | null)[][] = [];
    for (let i: number = 0; i < cells.length; i += cols) {
      const row: (string | null)[] = [];
      for (let j: number = 0; j < cols; j++) {
        row.push(cells[i + j]);
      }
      out.push(row);
    }
    return out;
  }

  private rowKey(row: (string | null)[], idx: number): string {
    return idx.toString() + '-' + (row[0] === null ? 'e' : row[0]);
  }

  private tapCat(id: string): void {
    if (id === 'favorites') {
      this.onOpenFavorites();
    } else {
      this.onOpenCategory(id);
    }
  }

  @Builder
  CatTile(id: string, compact: boolean) {
    Column() {
      Stack() {
        Image(kidArt(kidCat(id).art))
          .width('100%').height('100%').objectFit(ImageFit.Cover)
          .borderRadius(compact ? 18 : 28).clip(true)
      }
      .width('100%').layoutWeight(1)
      .padding({ left: compact ? 8 : 16, right: compact ? 8 : 16, top: compact ? 8 : 16 })

      Text(kidCat(id).name)
        .fontSize(compact ? 16 : 30).fontWeight(900).fontColor(kidCat(id).ink)
        .margin({ bottom: compact ? 12 : 22 })
    }
    .width('100%').aspectRatio(compact ? 1.24 : 1.1)
    .borderRadius(compact ? 26 : 38).clip(true)
    .linearGradient({ angle: 180, colors: [[kidCat(id).c1, 0.0], [kidCat(id).c2, 1.0]] })
    .onClick(() => {
      this.tapCat(id);
    })
  }

  @Builder
  Grid(compact: boolean) {
    Column({ space: compact ? 10 : 20 }) {
      ForEach(this.catRows(), (row: (string | null)[], ridx: number) => {
        Row({ space: compact ? 10 : 20 }) {
          ForEach(row, (id: string | null, cidx: number) => {
            Column() {
              if (id !== null) {
                this.CatTile(id, compact)
              }
            }
            .layoutWeight(1)
          }, (id: string | null, cidx: number) => (id === null ? 'e' : id) + '-' + cidx.toString())
        }
        .width('100%').alignItems(VerticalAlign.Top)
      }, (row: (string | null)[], ridx: number) => this.rowKey(row, ridx))
    }
    .width('100%')
  }

  @Builder
  Panel(compact: boolean) {
    Stack({ alignContent: Alignment.TopStart }) {
      Scroll() {
        Column() {
          this.Grid(compact)
        }
        .width('100%')
        .padding({
          left: compact ? 16 : 40,
          right: compact ? 16 : 40,
          top: compact ? 14 : 28,
          bottom: 26
        })
      }
      .width('100%').height('100%').scrollBar(BarState.Off)
    }
    .width('100%').layoutWeight(1)
    .borderRadius({ topLeft: compact ? 28 : 48, topRight: compact ? 28 : 48 }).clip(true)
    .linearGradient({ angle: 180, colors: [['#FFFCF5', 0.0], ['#FFF9F0', 1.0]] })
  }

  build() {
    KpRoot() {
      if (this.isCompact()) {
        Stack({ alignContent: Alignment.TopStart }) {
          KpSubSky({ compact: true })
          Column() {
            KpSubTop({
              compact: true,
              eyebrow: '全部动画',
              title: '想看哪一种？',
              showParent: true,
              onBack: () => {
                this.onBack();
              },
              onOpenParent: () => {
                this.onOpenParent();
              }
            })
            this.Panel(true)
          }
          .width('100%').height('100%')
        }
        .width('100%').height('100%')
      } else {
        Stack({ alignContent: Alignment.TopStart }) {
          KpSubSky({ compact: false })
          Column() {
            KpSubTop({
              compact: false,
              eyebrow: '全部动画',
              title: '想看哪一种？',
              showParent: true,
              onBack: () => {
                this.onBack();
              },
              onOpenParent: () => {
                this.onOpenParent();
              }
            })
            this.Panel(false)
          }
          .width('100%').height('100%')
        }
        .width(1536).height(1024)
      }
    }
  }
}

// ============================================================
// 分类内合集列表（CategoryView）
// ============================================================

@Component
export struct CategoryView {
  @StorageProp('winWidth') winWidth: number = 360;
  @StorageProp('winHeight') winHeight: number = 640;
  @Prop serverBase: string = '';
  @Prop categoryId: string = '';
  @Prop collections: CollectionItem[] = [];
  @Prop episodes: EpisodeItem[] = [];
  @Prop settings: SettingsProfile = emptySettings();
  @Prop dailyLocked: boolean = false;
  @Prop remainDailySec: number = 0;
  @Prop progressRevision: number = 0;
  onBack: () => void = () => {};
  onOpenCollection: (cid: string) => void = () => {};
  onEnd: (type: string) => void = () => {};
  onOpenParent: () => void = () => {};

  private isCompact(): boolean {
    return this.winWidth < 600 && this.winHeight > this.winWidth;
  }

  private meta(): KidCat | null {
    if (this.categoryId === 'favorites') {
      return null;
    }
    if (KID_CAT_ORDER.indexOf(this.categoryId) < 0) {
      return null;
    }
    return kidCat(this.categoryId);
  }

  private list(): CollectionItem[] {
    const out: CollectionItem[] = [];
    for (let i: number = 0; i < this.collections.length; i++) {
      const c: CollectionItem = this.collections[i];
      if (c.cat.indexOf(this.categoryId) >= 0 &&
        visibleCollection(c, this.settings.age, this.settings.zone, this.settings.paceOnly)) {
        out.push(c);
      }
    }
    return out;
  }

  private lockedNow(): boolean {
    return this.dailyLocked || this.remainDailySec <= 0;
  }

  private eyebrow(): string {
    if (this.meta() === null) {
      return '动画分类';
    }
    return '分类 · ' + this.list().length.toString() + ' 个故事';
  }

  private titleText(): string {
    const m: KidCat | null = this.meta();
    return m === null ? '找不到这个分类' : m.name;
  }

  @Builder
  Panel(compact: boolean) {
    Stack({ alignContent: Alignment.TopStart }) {
      if (this.meta() === null) {
        Stack({ alignContent: Alignment.Center }) {
          KpCatEmptyCard({
            compact: compact,
            title: '找不到这个分类',
            desc: '回到首页，点一个喜欢的图案吧。',
            onCta: () => {
              this.onBack();
            }
          })
        }
        .width('100%').height('100%')
      } else {
        KpCategoryPanel({
          compact: compact,
          catId: this.categoryId,
          serverBase: this.serverBase,
          list: this.list(),
          episodes: this.episodes,
          locked: this.lockedNow(),
          progressRevision: this.progressRevision,
          onOpenCollection: this.onOpenCollection,
          onEnd: this.onEnd,
          onBack: this.onBack
        })
      }
    }
    .width('100%').layoutWeight(1)
    .borderRadius({ topLeft: compact ? 28 : 48, topRight: compact ? 28 : 48 }).clip(true)
    .linearGradient({ angle: 180, colors: [['#FFFCF5', 0.0], ['#FFF9F0', 1.0]] })
  }

  build() {
    KpRoot() {
      if (this.isCompact()) {
        Stack({ alignContent: Alignment.TopStart }) {
          KpSubSky({ compact: true })
          Column() {
            KpSubTop({
              compact: true,
              eyebrow: this.eyebrow(),
              title: this.titleText(),
              showParent: true,
              onBack: () => {
                this.onBack();
              },
              onOpenParent: () => {
                this.onOpenParent();
              }
            })
            this.Panel(true)
          }
          .width('100%').height('100%')
        }
        .width('100%').height('100%')
      } else {
        Stack({ alignContent: Alignment.TopStart }) {
          KpSubSky({ compact: false })
          Column() {
            KpSubTop({
              compact: false,
              eyebrow: this.eyebrow(),
              title: this.titleText(),
              showParent: true,
              onBack: () => {
                this.onBack();
              },
              onOpenParent: () => {
                this.onOpenParent();
              }
            })
            this.Panel(false)
          }
          .width('100%').height('100%')
        }
        .width(1536).height(1024)
      }
    }
  }
}

// ============================================================
// 我的收藏（FavoritesView，卡片使用紧凑样式）
// ============================================================

@Component
export struct FavoritesView {
  @StorageProp('winWidth') winWidth: number = 360;
  @StorageProp('winHeight') winHeight: number = 640;
  @Prop serverBase: string = '';
  @Prop collections: CollectionItem[] = [];
  @Prop episodes: EpisodeItem[] = [];
  @Prop settings: SettingsProfile = emptySettings();
  @Prop favorites: string[] = [];
  @Prop dailyLocked: boolean = false;
  @Prop progressRevision: number = 0;
  onBack: () => void = () => {};
  onOpenCollection: (cid: string) => void = () => {};
  onEnd: (type: string) => void = () => {};
  onOpenParent: () => void = () => {};

  private isCompact(): boolean {
    return this.winWidth < 600 && this.winHeight > this.winWidth;
  }

  private visible(): CollectionItem[] {
    const out: CollectionItem[] = [];
    for (let i: number = 0; i < this.favorites.length; i++) {
      const id: string = this.favorites[i];
      for (let j: number = 0; j < this.collections.length; j++) {
        const c: CollectionItem = this.collections[j];
        if (c.id === id &&
          visibleCollection(c, this.settings.age, this.settings.zone, this.settings.paceOnly)) {
          out.push(c);
          break;
        }
      }
    }
    return out;
  }

  private eyebrow(): string {
    return '收藏 · ' + this.visible().length.toString() + ' 个故事';
  }

  @Builder
  Panel(compact: boolean) {
    Stack({ alignContent: Alignment.TopStart }) {
      KpCategoryPanel({
        compact: compact,
        catId: 'favorites',
        serverBase: this.serverBase,
        list: this.visible(),
        episodes: this.episodes,
        locked: this.dailyLocked,
        progressRevision: this.progressRevision,
        onOpenCollection: this.onOpenCollection,
        onEnd: this.onEnd,
        onBack: this.onBack
      })
    }
    .width('100%').layoutWeight(1)
    .borderRadius({ topLeft: compact ? 28 : 48, topRight: compact ? 28 : 48 }).clip(true)
    .linearGradient({ angle: 180, colors: [['#FFFCF5', 0.0], ['#FFF9F0', 1.0]] })
  }

  build() {
    KpRoot() {
      if (this.isCompact()) {
        Stack({ alignContent: Alignment.TopStart }) {
          KpSubSky({ compact: true })
          Column() {
            KpSubTop({
              compact: true,
              eyebrow: this.eyebrow(),
              title: '我的收藏',
              showParent: true,
              onBack: () => {
                this.onBack();
              },
              onOpenParent: () => {
                this.onOpenParent();
              }
            })
            this.Panel(true)
          }
          .width('100%').height('100%')
        }
        .width('100%').height('100%')
      } else {
        Stack({ alignContent: Alignment.TopStart }) {
          KpSubSky({ compact: false })
          Column() {
            KpSubTop({
              compact: false,
              eyebrow: this.eyebrow(),
              title: '我的收藏',
              showParent: true,
              onBack: () => {
                this.onBack();
              },
              onOpenParent: () => {
                this.onOpenParent();
              }
            })
            this.Panel(false)
          }
          .width('100%').height('100%')
        }
        .width(1536).height(1024)
      }
    }
  }
}
