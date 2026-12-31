# BabyVideo 宝宝端 UI/UX 升级 — 源码审计报告（阶段 1 交付物）

> 依据《BabyVideo 宝宝端产品 UI/UX 设计与开发标准 V2.0》第 8 章执行：只读分析，未修改任何业务代码。
> 审计时间：2026-12-31 · 技术栈：Next.js 16 + React 19 + Tailwind CSS 4 + hls.js 1.7.5

## 1. 审计范围

已读取：`AGENTS.md`、`package.json`、`app/`（全部路由与 API）、`components/`、`lib/`、`shared/`、`tests/`、`android/`（Kotlin Compose 原生工程）、`harmony/`（ArkTS 原生工程）、`.workbuddy` 项目日志。

## 2. 真实页面路由表（Web 端）

| 路由 | 文件 | 性质 | 功能 |
| --- | --- | --- | --- |
| `/` | `app/page.tsx` | 宝宝端 P0 | 首页：状态卡（年龄/分区/今日进度+家长入口）、新一天提示、每日锁定提示、搜索、分类栏、最近播放、收藏、合集网格、空状态 |
| `/collection/[id]` | `app/collection/[id]/page.tsx` | 宝宝端 P0 | 合集详情：返回、收藏、封面续播（断点/第一集）、简介展开收起、选集分段 Tab（全部/1~10/…）、数字方块选集、进度标记 |
| `/player/[id]` | `app/player/[id]/page.tsx` | 宝宝端 P0 | 播放器：进页即沉浸全屏、自动隐藏控制层、上一集/播放暂停/下一集/分集/更多、清晰度/倍速/自动连播/观看时长、断点续播、缓冲/错误/重试、闸门到点跳结束页 |
| `/birthday` | `app/birthday/page.tsx` + `birthday-view.tsx` | 宝宝端 | 生日设置（首次引导 + 家长中心修改，需后台授权） |
| `/end` | `app/end/page.tsx` + `end-view.tsx` | 宝宝端 | 结束页：单次到点 / 今日到点 / 播完三态 |
| `/settings` | `app/settings/page.tsx` | 家长端 | 家长中心：宝宝生日、观看规则、外链开关、内容管理、家长验证入口 |
| `/admin` | `app/admin/page.tsx` + `admin-gate.tsx` 等 | 家长端 | 管理后台：合集/分集 CRUD、批量导入（B 站/央视/逐行）、上传、应用发布管理 |
| `/download` | `app/download/page.tsx` | 家长端 | 应用下载页 |

无底部导航结构：当前为「首页 → 合集 → 播放器」单线浏览结构，符合标准 3.1「不强行新增 Tab」的要求，维持不变。

## 3. 数据结构（lib/data.ts，三端共享语义）

- 分类（`CATEGORIES`，固定 7 个：习惯/情绪/数理/语言/科普/艺术/安抚）→ 合集（Collection：封面 CoverSpec、cat[]、zones[]、月龄区间、pace、orientation、playable）→ 分集（Episode：no、title、时长、pace、本地文件或外链 videoUrl/videoKind/videoPlatform/videoEmbed/videoStream、orientation）。
- 封面回退链：分集封面 → 合集封面 → 默认渐变 + emoji 主视觉（`components/Cover.tsx`）。

## 4. 核心能力清单（必须保留）

| 能力 | 源码位置 | 保留结论 |
| --- | --- | --- |
| 年龄分区闸门（启蒙/探索/进阶/成长，单次+每日上限、硬顶 60 分钟） | `lib/core.ts`、`/api/gate/evaluate`、服务端权威复核 | 保留，UI 只换皮肤 |
| 合集可见性过滤（分区/月龄/慢节奏/可播） | `lib/core.ts visibleCollection` | 保留 |
| 播放源解析与代理（B 站/CCTV/dqplayer/直链/HLS，签名代理、坏流自愈、最高画质择优） | `lib/server/video-source.ts`、`lib/server/video-playback.ts`、`lib/playback-source.ts` | **禁止触碰**，仅 UI 解耦展示 |
| 统一播放清单 `/api/video/manifest/[id]`（多清晰度 qualities、签名代理地址） | `lib/playback-manifest.ts` | 保留 |
| hls.js 初始化/错误监听/销毁与直连回退 | `components/source-video.tsx` | 保留生命周期，不改 |
| 平台纯净内嵌回退（CleanEmbed） | `components/clean-embed.tsx` | 保留 |
| 观看进度（断点续播、3 秒节流保存、云端同步、最近 8 条上限） | `lib/watch-progress.ts`、`/api/me/progress` | 保留 |
| 收藏（合集级，本机+云同步） | `/api/me/favorites`、content-context | 保留 |
| 自动连播 / 清晰度记忆 / 倍速记忆 | `lib/watch-progress.ts` | 保留 |
| 搜索（首页按标题跨分类筛选） | `app/page.tsx` query | 保留 |
| 家长验证（PIN 门 parent-pin-gate、parent-auth、服务端 parent-auth） | `lib/parent-auth.tsx`、`/api/parent-auth` | 保留，不得弱化 |
| 每日锁定 → `/end?type=daily`、单次到点 → `/end?type=rest` | baby-context、player/collection 跳转 | 保留 |
| 批量导入 / 上传 / 应用发布 | admin 相关 | 不在宝宝端范围，仅配色跟随 |

## 5. 功能 → 新 UI 映射表

| 现有功能 | 当前实现位置 | 当前交互 | 新 UI 入口（V2.0） | 保留与风险 |
| --- | --- | --- | --- | --- |
| 首页浏览/分类/搜索 | `app/page.tsx` | 分类 chips + 网格 | 同结构重皮肤：状态卡、分类栏、最近播放、收藏、网格统一新 Token | 保留；无新增入口 |
| 合集详情/选集/收藏/续播 | `app/collection/[id]/page.tsx` | 封面续播 + 数字方块 | 同结构重皮肤，触控目标 48→56px | 保留；选集逻辑不动 |
| 播放器 | `app/player/[id]/page.tsx` + `source-video` | 沉浸全屏 + 自动隐藏控制层 | 控制层配色/尺寸更新，播放逻辑零改动 | **风险**：不得改 hls.js 生命周期与闸门逻辑 |
| 生日引导 | `app/birthday` | 年/月/日选择 | 同结构重皮肤 | 保留 |
| 结束页 | `app/end` | 三态卡片 | 同结构重皮肤 | 保留 |
| 家长中心 | `app/settings` | PIN 验证后管理 | 配色统一（家长端跟随新 Token） | 保留验证机制 |
| 管理后台 | `app/admin`、`components/admin-*` | 表单/表格 | 配色统一 | 不改业务 |
| Android 原生 | `android/…/ui/Theme.kt` 等 | Compose 独立 UI | 主题令牌同步新配色 | 源码同步，不重打包 |
| Harmony 原生 | `harmony/…/common/Theme.ets` 等 | ArkTS 独立 UI | 主题令牌同步新配色 | 源码同步，不重打包 |

## 6. 多端工程关系

- 三端**不共享 UI 运行时**：Web（Next.js）、Android（Jetpack Compose）、Harmony（ArkTS）各自实现同一套设计规范，靠「Theme 令牌一一对应」约定保持一致（当前注释明确记录）。
- 因此本次改造 = Web 全量重皮肤 + Android `Theme.kt` / Harmony `Theme.ets` 令牌同步；原生端页面级布局不变，不声称完成原生端整体重设计（列入未完成事项）。

## 7. 风险清单

1. 播放器 UI 与逻辑耦合在同一文件：改造时只动 JSX 样式层与颜色常量，禁止触碰 `useEffect` 播放生命周期、`SourceVideo` 回调、闸门逻辑。
2. 白字对比度：现主按钮为蓝底白字 3.55:1；新主色 #FFB879 配白字仅 1.7:1，**必须改为墨棕字（#51483F，5.27:1）**或深橙底白字（#C9660F，3.90:1），已在 Token 方案中固定。
3. 规范辅助字色 #968B80 对比度仅 3.25:1，只用于装饰性辅助信息；实际弱化正文使用加深暖灰 #7E7163（4.63:1），规范 Token 原值保留在 `--baby-text-muted`。
4. 图片/渐变封面色来自数据库数据（CoverSpec.from/to），属于业务数据，不随主题改动。
5. `.kid-*`/`.k-*` 类被三端注释互引：类名保持不变，只改样式值，避免牵连原生端注释语义。

## 8. 设计 Token 对照（旧 → 新，全部通过 WCAG 校验）

| Token | 旧值 | 新值 | 说明 |
| --- | --- | --- | --- |
| bg | #FFF9F0 | **#FFFCF6** | 规范 Background |
| card | #FFFFFF | #FFFFFF | 规范 Surface |
| field | #FFFDF9 | #FFFDF8 | 微调同族 |
| line | #E9E2D6 | **#F0E9DF** | 规范 Border |
| ink | #263238 | **#51483F** | 规范 Text Primary（on bg 8.73:1） |
| sub | #52606D | **#6B5E52**（6.12:1） | 暖化 |
| muted | #647283 | **#7E7163**（4.63:1） | 规范 #968B80 仅 3.25:1，装饰用 |
| primary | #2D8AE8 | **#FFB879** | 规范 Primary；填充底 + 墨棕字 |
| primary-deep | #1F6CC9 | **#A85710** | 深橙文字/图标（on bg 5.08:1、on soft 4.69:1） |
| primary-strong | — | **#C9660F** | 新增：深橙填充 + 白字（3.90:1 ≥3:1 UI 组件） |
| primary-soft | #E6F2FF | **#FFF1E0** | 主色浅底 |
| secondary | — | **#A9DDF7** | 规范 Secondary（装饰/分类辅助） |
| accent | #9B8CFF | **#DCC5F4**（token）/ #C9A6EE（装饰） | 规范 Accent |
| success | #2E7D55 / #E8F7EE | **#4F7A2E / #EEF6E3** | 对应规范 Success #BFE3A1 的文字/浅底对 |
| error | #B83C3C / #FFF0F0 | **#B0483D / #FBEFEA** | 对应规范 Error #E88989 的文字/浅底对 |
| warning | #9A5B00 / #FFF4E0 | 保留 | 已属暖色系 |
| shadow | rgba(38,50,56,…) | **rgba(90,75,55,0.06~0.18)** | 规范暖棕低透明阴影 |
| 年龄分区色 | 4 色 | 保留（探索蓝 #1F6CC9→#2F7BA8 微调区分度） | 语义色，不随主题 |
| 视频舞台 | #141A21 | 保留 | 行业暗底 |

同时新增规范要求的 `--baby-*` 变量组与 `--baby-radius-*`/`--baby-shadow`（22/28/20px、`0 6px 24px rgba(90,75,55,0.06)`）。

## 9. 交互规范落地项

- 触控目标：图标按钮 48→**56×56**（普通点击 ≥56 标准）、主要按钮保持 64（k-btn-lg）。
- 键盘焦点：新增全局 `:focus-visible` 深橙描边（Web 端验收项）。
- 动效：沿用现有 120~260ms 体系与 `prefers-reduced-motion` 降级（已达标，不动）。
- 页面状态：加载/空/错误/缓冲/重试均已存在，按新 Token 重皮肤，无新增功能。

## 10. 实施顺序（阶段 3~6）

1. globals.css Token 与公共类（组件层）
2. 宝宝端 P0 页面：首页 → 合集 → 播放器 → 生日/结束页
3. 家长端与公共组件配色统一
4. Android `Theme.kt` / Harmony `Theme.ets` 令牌同步
5. 验证：`tsc --noEmit`、`next build`、`node --test`、无头浏览器多尺寸截图
