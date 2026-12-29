# 原生双端接入说明（Android / HarmonyOS）

本仓库在原有 Next.js 儿童端 + 管理后台 + SQLite 服务端之上，新增两套原生客户端骨架，共用同一套 REST 契约与核心规则：

| 目录 | 技术栈 | 状态 |
|---|---|---|
| `android/` | Kotlin 1.9.24 + Jetpack Compose + Media3 ExoPlayer + Coil | 已在本机用 Gradle 8.9 / AGP 8.7.3 / JDK 20 / Android SDK 35 构建出 Debug APK，并通过 9 项 JVM 单元测试 |
| `harmony/` | ArkTS + ArkUI（Stage 模型，compatibleSdkVersion 5.0.0(12)） | 已用 hvigor 5.19.8 + OpenHarmony 5.0.0.71 (API 12) 公共 SDK 完成 ArkTS 编译并打包出 HAP；待 DevEco Studio + HarmonyOS SDK 签名后上机/上模拟器实测 |

## 1. 启动服务端

```bash
npm install
npm run build
npm run start        # http://localhost:3000
```

- 数据库与上传文件位于 `data/`（已 gitignore），首次启动自动建表，**不写入任何演示数据**，内容全部由后台上传导入。
- 管理后台 `/admin` 上传的封面与视频，通过 `/api/media/...` 提供给原生端播放；后台填写的外链视频由服务端解析并统一以 `/api/video/<分集ID>` 代理输出，原生端与浏览器共用同一播放地址。
- **后台授权密钥 + 家长中心访问密码（职责分离）**：未设置 `BABY_ADMIN_KEY` 时，首次启动自动生成 512-bit 复杂随机密钥（64 字节 → 86 字符 base64url）写入 `data/admin-key.txt`（权限 0600）；设置 `BABY_ADMIN_KEY` 可覆盖。粘贴到 `/admin` 或原生端调用 `/api/auth/login` 换取 7 天签名令牌（Web 写 HttpOnly Cookie，原生端保存后用 `X-Admin-Token`）；也可在写接口直接传 `X-Admin-Key: <授权密钥>`。该密钥拥有全部后台与观看设置权限（生日 / 每日与单次时长 / 慢节奏）。家长中心另设 6~32 位访问密码（scrypt 加盐哈希存 `data/parent-pin.txt`，连续错 5 次锁 5 分钟），可在宝宝端家长中心首次设置与自行修改；通过 `/api/parent-auth` 换取 12 小时门禁会话（HttpOnly Cookie `baby_parent` 或 `X-Parent-Token`，原生端独立保存为 `baby.parent.token`，令牌绑定当前密码摘要，改密后旧令牌立即失效）；**访问密码仅放行「进入家长中心」，不授予任何业务写权限**。宝宝端所有跳转入口（家长中心、修改生日、管理后台）均需访问密码解锁；忘记访问密码时可在门禁内凭后台授权密钥直接重设，或在 `/admin` 重设/关闭。
- **AI 攻击拦截**：`proxy.ts` + `lib/server/ai-guard.ts` 在所有页面与 API 前拦截 AI/LLM 爬虫、漏洞扫描器 UA、常见探测路径（`.env`/`.git`/`wp-*`/`xmlrpc.php` 等），并按 IP 分级限流（读 600/分、写 120/分、登录 30/分）；返回 403/429 与 `X-Robots-Tag: noindex, nofollow`。浏览器与 Android/鸿蒙原生端不受影响，本机 curl 诊断放行。

## 2. 接口契约（双端与 Web 共用）

统一响应：`{ "ok": true, "data": ... }` 或 `{ "ok": false, "error": "中文错误信息" }`。
无需设备标识或设备配对请求头；所有终端共享同一家庭默认额度（`default`），客户端自报的设备标识一律忽略，无法靠换 ID 或清缓存重置限额。

| 接口 | 方法 | 请求体 / 参数 | 返回 |
|---|---|---|---|
| `/api/bootstrap` | GET | — | `collections`、`episodes`、`settings`（含 `age`、`zone`、`dailyLimitSec`、`onceLimitSec`、`dailyUsedSec`、`dailyLocked`、`remainDailySec`、`dayKey`） |
| `/api/gate/evaluate` | POST | `{ episodeId, sessionUsedSec, dayKey? }` | `{ result: Allow \| NotVisible \| DailyLock \| OnceLimit, context: { ...limits, remainDailySec, remainOnceSec } }` |
| `/api/usage` | GET / POST | POST `{ sec, dayKey? }`（`sec` 0~3600） | `{ usedSec, dailyLimitSec, dailyLocked, remainDailySec }`，服务端按当日上限封顶 |
| `/api/settings` | GET / PATCH / **POST**（写需后台令牌） | `{ birthday?, dailyLimitMin?, onceLimitMin?, paceOnly?, resetLimits? }` | 完整 `settings` |
| `/api/auth/login` | POST | `{ key }` | `{ token }`，同时下发 HttpOnly Cookie |
| `/api/auth/session` | GET | — | `{ authenticated }` |
| `/api/auth/logout` | POST | — | 清除 Cookie |
| `/api/parent-auth` | GET / POST | GET 查门禁状态；POST `{ action: setup\|verify\|change\|disable\|logout, pin?, newPin?, adminKey? }` | `{ configured, authenticated, lockedSec, token? }` |
| `/api/collections`、`/api/episodes` | GET / POST / PATCH / DELETE | 管理端使用 | 合集 / 分集 CRUD |
| `/api/import/expand` | POST（需后台令牌） | `{ url }` / `{ urls: string[] }` / `{ raw }`（多行链接文本） | **采集站合集页展开**：抓取入口页 HTML，从 `anthology-list-play` 等剧集列表提取同线路全部分集页面（按集数排序、避免混入其它播放线路），逐集读取 macCMS `player_aaaa` 的 `url`/`link_next` 与页面标题，拼成逐集包装链接 `analysis.php?v=<m3u8>&next=<下一集页面>&tittle=<标题>`（默认播放器为 `https://p.dqplayer.top:8899/player/analysis.php`，`tittle` 取自去掉 `-站点名` 的页面标题）；多链接会合并去重（最多 10 个页面）；返回 `{ expanded, collectionTitle, coverUrl, items, pages, total }`，供后台批量导入预览确认后录入；单集播放页也可展开为 1 条 |
| `/api/import/bulk` | GET / POST（需后台令牌） | GET `?jobId=` 查询后台导入任务；POST `{ mode?, raw?, baseUrl?, template?, items?, collectionId?, newCollection?, resolveVideos?, skipDuplicates?, async? }` | 解析页面 HTML 长文本 / 条目并一键写入合集与分集：`mode` 可选 `collection`（合集页链接，raw 为多行链接，自动展开）、`html`（剧集列表 HTML，`template` 单独传包装链接模板）、`lines`（逐行链接，支持相对链接 + `baseUrl`），不传时保持旧版自动识别；小批量同步返回 `{ collection, created, skipped, failed, details }`；`async: true` 或在线解析且待导入超过 8 条时转后台任务，立即返回 `{ jobId, status, total, skipped, collection }`，轮询 GET 至 `status` 为 `done` / `error`，可取 `{ processed, total, created, skipped, failed, details, collection }`（单进程内存保存 30 分钟，避免百条解析触发反向代理 504）；在线解析额外识别 macCMS 播放页 `player_aaaa.url` 中的 m3u8 / mp4，并读取 `player_aaaa.link_next` 供包装模板重建逐集链接；支持「包装模板 + 相对链接列表」拼接导入（详见后台管理端交互约定）；缺省集数按列表顺序自增，导入已有合集时接续已有最大集数 |
| `/api/admin/batch-delete` | POST（需后台令牌） | `{ type: "collections" \| "episodes", ids: string[] }` | 单事务批量删除（单次最多 500 个去重 ID，合集级联清理分集），返回 `{ deleted, requested }` |
| `/api/upload` | POST | multipart：`kind=cover\|video`、`file` | `{ url, name, size, kind, durationSec? }` |
| `/api/video/resolve` | POST（需后台令牌） | `{ url }`（直链 / HLS / 平台分享链接或文案） | 解析结果 `{ url, kind, platform, sourceLabel, title, durationSec, coverUrl, cover, embedUrl, streamUrl, note }` |
| `/api/video/[id]` | GET | 分集 ID，支持 `Range`（206） | 外链视频代理流；HLS 播放列表自动改写为签名分片；`kind=embed` 返回 415；`page` 分集优先代理已保存的 `videoStream`（失效时才回源解析并回写），通用网页解析的流使用来源页 Referer，上游 403/401/400 按「来源页 → 空 Referer → 上游 Origin」自动重试并记忆有效策略 |
| `/api/video/[id]/index.m3u8` | GET | 同 `/api/video/[id]` | HLS 后缀别名（响应完全一致），供依赖 `.m3u8` 后缀识别 HLS 的播放器（HarmonyOS Video、Safari）使用 |
| `/api/video/stream` | GET | `u`（base64url 目标）、`r`（Referer）、`s`（HMAC 签名） | 仅代理已解析 / HLS 派生的签名地址，未签名或伪造签名返回 403 |
| `/api/media/[...path]` | GET | 支持 `Range`（206） | 封面 / 视频流 |
| `/api/app/version` | GET | `platform=android\|harmony`、`versionCode`（客户端当前整数版本号，可省略） | 在线更新检查：`{ platform, currentVersionCode, hasUpdate, forceUpdate, latest: { id, versionName, versionCode, notes, forceUpdate, size, sha256, fileName, publishedAt, downloadUrl, storeUrl } \| null, checkedAt }`；`latest` 为该端**已发布**中 `versionCode` 最大者，未发布任何版本时 `hasUpdate=false`、`latest=null` |
| `/api/app/releases` | GET | — | 公开下载页汇总：`{ android, harmony }`，分别为两端当前最新已发布版本（含 `downloadUrl`），未发布为 `null` |
| `/api/app/download/[platform]` | GET / HEAD | `platform=android\|harmony`；可选 `releaseId` 指定历史版本（未发布版本仅后台授权可下载）；支持 `Range`（206） | 下载最新 / 指定安装包：`Content-Disposition: attachment`（`babyvideo-<platform>-v<versionName>.<ext>`）、APK 类型 `application/vnd.android.package-archive`、HAP 为 `application/octet-stream`；外链发布返回 302 跳转；GET 累计下载次数 |
| `/api/admin/app-releases` | GET / POST（需后台令牌） | POST multipart：`platform`、`versionName`、`versionCode`、`notes`、`forceUpdate`、`published`、可选 `storeUrl`；`source=upload` + `file`（安卓 `.apk`，鸿蒙 `.hap`/`.app`）或 `source=url` + `url`（外链分发）；也接受同字段 JSON 外链发布 | 发布记录列表 / 新建发布（201）；同平台 `versionCode` 重复返回 409，服务端自动计算 `size` 与 `sha256` 并落盘到 `data/uploads/apps/<platform>/` |
| `/api/admin/app-releases/[id]` | GET / PATCH / POST / DELETE（需后台令牌） | PATCH / POST `{ versionName?, notes?, forceUpdate?, published?, storeUrl? }` | 修改发布状态（上线/下线）、强制更新、说明与应用市场链接；DELETE 删除记录并清理本地安装包文件 |

### 原生端兼容约定

- **`/api/settings` 同时提供 `POST` 别名**：Android `HttpURLConnection` 不支持 `PATCH`，鸿蒙 `http.RequestMethod` 也不含 `PATCH`；原生端统一用 `POST /api/settings`，与 `PATCH` 行为完全一致。
- **后台授权与家长中心访问密码**：所有写接口（设置、合集/分集 CRUD、上传、链接解析）均需 `X-Admin-Token`（或 `X-Admin-Key` 直传授权密钥）或后台 Cookie；访问密码门禁令牌（`baby_parent` Cookie / `X-Parent-Token`）**不能调用任何写接口**。`/api/parent-auth` 提供 `GET` 状态与 `POST` `setup` / `verify` / `change` / `disable` / `logout`：`setup` 仅用于首次设置（无需后台授权），`change` 需当前密码或后台授权，`disable` 仅后台授权；原生端在家长中心输入访问密码调用 `verify` 换取门禁令牌并独立保存，切换服务端地址或密码变更时清除。
- **不提供设备管理**：无 `/api/devices*` 接口、无设备配对与设备凭证，所有终端统一落到 `default` 共享家庭额度；`X-Device-Id`、`X-Device-Token` 与 `deviceId` 参数一律忽略。
- **时间以服务端为准**：请求体里的 `dayKey` 一律忽略，服务端只按当天记账；原生端回到前台时若本地日期与 `settings.dayKey` 不一致会重新 `bootstrap`。
- **闸门是唯一权威**：两端起播前必须调用 `/api/gate/evaluate`；本地 `Core` 规则只用于首页/合集页的展示过滤，不参与最终放行。三端共用 `shared/rule-vectors.tsv` 校验规则一致性。
- **媒体播放**：`file` 以 `/api/media/`、`/api/video/` 或 `http(s)://` 开头时走真实播放器；其他空/非流媒体路径仅显示封面，不进入模拟播放。
- **三端 + 后台预览统一播放源决策**：Web 儿童端（`app/player/[id]/page.tsx`）与后台多尺寸预览（`components/video-preview.tsx`）共用 `lib/playback-source.ts` 的 `playbackPlan`；Android（`ui/PlayerScreen.kt`）与 HarmonyOS（`view/PlayerView.ets`）遵循同一回退链：① `videoKind=embed` 且有 `videoEmbed` → 直接纯净内嵌；② 否则原生播放 `file`（本地上传 `/api/media/...` 或外链代理 `/api/video/<分集ID>`），HLS 自动识别并启用 hls.js / ExoPlayer HLS；③ 代理失败且 `file` 以 `/api/video/` 开头、`videoStream` 为 http(s) → 客户端直连 `videoStream`；④ 代理与直连均失败且存在 `videoEmbed` → 回退纯净内嵌（仅显示视频画面，需点击起播）；⑤ 仍失败 → 显示错误并提供「重试播放」，重置回服务端代理。后台预览与儿童端使用完全相同的代理地址、HLS 判定与直连/内嵌回退。
- **三端统一播放交互与本地观看记录**：Web（`app/player/[id]/page.tsx` + `lib/watch-progress.ts`）、Android（`ui/PlayerScreen.kt` + `data/WatchProgress.kt` + `data/Prefs.kt`）、HarmonyOS（`view/PlayerView.ets` + `common/WatchProgress.ets` + `common/Prefs.ets`）统一实现：
  - **进度可拖动**：真实视频与模拟播放均提供大触控进度条，支持拖动/点击跳转；拖动期间不计入观看时长，拖动与暂停/后台/退出时保存位置。平台纯净内嵌（B站/YouTube 等 iframe/WebView）无法取得底层进度，进度条保留展示但不可拖动，由内嵌播放器自身控制。
  - **自动下一集**：播完先写入本机「已看完」记录，再按集数升序自动切换同合集下一集可播放分集（跳过未绑定分集），默认开启，控制栏提供「⏭ 自动下一集 开/关」开关并持久化本机偏好；每日上限 / 单次上限到点始终优先跳结束页（同样保留已完成记录），最后一集播完或开关关闭时跳「看完啦」。
  - **本地续播记录**：各端在本机保存 `baby.watch.progress`（JSON map：`episodeId → { collectionId, posSec, durationSec, updatedAt, completed }`）与 `baby.auto.next`（`"1" | "0"`，默认 `"1"`），仅本机生效，不影响服务端共享的家庭额度。进度 >= 3 秒且未看完的分集在再次进入播放页时自动跳到上次位置并提示「已从上次位置 … 继续」，播完标记已看完；距片尾不足 5 秒视为已看完；已看完的分集重新打开后不足 3 秒即退出时保留「已看完」标记，不覆盖为未完成。**平台内嵌（B站 / YouTube 等 iframe / WebView）无法观测或控制播放位置，不保存中途位置、不做断点续播，仅在计时走完时标记已看完。** 合集详情页据此计算最近未看完分集（候选只在当前年龄 / 分区 / 节奏过滤后仍可看的分集里挑选），展示醒目的「继续观看」卡片（含上次看到时间/进度条），并在分集列表标注「上次看到」「✓ 已看完」；重试播放会先保存当前进度，重新装载后回到断点位置。
  - **合集详情页紧凑化**：三端统一将合集封面/简介压缩为顶部紧凑信息卡（小封面 + 单行简介 + 标签），下方为「继续观看 / 开始观看」主操作卡，选集区改为紧凑行并在固定高度区域内滚动，避免合集信息占比过大与长列表一直往下翻。
- **外链视频**：后台解析后外链分集的 `file` 统一为 `/api/video/<分集ID>`，同时附带 `videoKind`（`direct` / `hls` / `page` / `embed`）、`videoPlatform`、`videoEmbed` 等字段；代理会自动补齐 `Referer`/`User-Agent`、透传 `Range`，HLS 播放列表改写为签名分片地址。解析阶段会实际请求校验候选源（`.m3u8` 需真实返回 `#EXTM3U`，404/410 或非视频页视为死链跳过），避免把失效地址保存为可用源；解析那刻或播放期（旧记录无 `videoStream` 时）解析出的流会回写分集，之后播放直接命中缓存，不再每次回源抓页面或做时长探测。**Referer 策略**：央视等已知平台按平台约定；通用网页（如 macCMS 采集站）的播放列表与分片统一使用「来源页」Referer 而非 CDN 自身；上游返回 403/401/400 时自动按「来源页 → 空 Referer → 上游 Origin」重试，同一主机命中后记住有效策略并用于后续分片签名。**HLS 识别**：Web `SourceVideo` 对 `/api/video/<id>` 的 HLS 地址自动使用 `/api/video/<id>/index.m3u8` 别名；Android 构建 `MediaItem` 时显式 `setMimeType(application/x-mpegURL)`，确保 ExoPlayer 走 `HlsMediaSource` 而不是依赖直连回退；HarmonyOS `realUrl()` 对 HLS 分集同样追加 `/index.m3u8`。Android ExoPlayer 已引入 `androidx.media3:media3-exoplayer-hls`，可直接播放直链与 HLS；HarmonyOS `Video` 组件对 HLS 的支持取决于系统解码能力，直链代理通用。已内置识别的平台包括 B站、YouTube、腾讯视频、优酷、土豆网（`play.tudou.com` / `www.tudou.com`，已并入优酷，从 `id_<vid>` 提取 vid 并复用优酷纯净内嵌播放器，同时解析页面标题、封面与时长）、抖音与央视网（`tv.cctv.cn` / `cntv.cn` / `cctv.com` / `cntv.com`）：央视网从页面 `var guid` 提取分集视频 ID（不使用 `parentGuid` 整期节目 ID，**保留 GUID 原始大小写**，公开视频信息接口 `getHttpVideoInfo.do?pid=` 对大小写敏感，老视频 GUID 常含大写字母），调用公开视频信息接口解析出 HLS 流、标题、封面与时长，返回 `kind="hls"` 且 `videoStream` 保存 HLS 地址（`/api/video/<id>` 优先代理 `videoStream`）；macCMS 播放页（`player_aaaa` 脚本变量）在 `encrypt=0` 时直接取 `url` 中的 m3u8 / mp4 作为来源，播放期无需再访问采集站页面；**播放器包装链接**（如 dqplayer 的 `p.dqplayer.top:8899/player/analysis.php?v=<m3u8>&next=<来源页>&tittle=<标题>` 或 `/player/?url=<m3u8>`）直接从查询参数 `v`/`url`/`src` 等提取视频源并校验，不再抓取 JS 播放器页面，`tittle` 用于展示标题，`next` 的来源页 Origin 作为通用流的 Referer；旧版 `page` 类型外链若解析出 `.m3u8` 流，Web 播放页与后台预览同样自动启用 hls.js。若公网服务器出口 IP 被央视主 CDN 拒绝（上游返回 403），代理会自动切换 `hls.cntv.lxdns.com` / `dh5ws01.v.cntv.cn` / `dhls2.cntv.cdn20.com` / `dhls.cntv.qcloudcdn.com` 备用线路（可用 `BABY_CCTV_ALTERNATE_BASES` 覆盖）；Web 播放页与后台预览在服务端代理彻底失败时还会回退到 `videoStream` 直连（央视 CDN 允许 CORS），三端回退顺序与上一条完全一致。`videoKind=embed` 的平台内嵌（B站 / YouTube / 腾讯视频 / 优酷 / 土豆网 / 抖音等）三端统一支持：Web 使用 `CleanEmbed` iframe，Android 使用纯净 WebView（`ui/EmbedStage.kt`），HarmonyOS 使用 `Web` 组件（`view/PlayerView.ets`）；三端均按 `autoplay=1/0` 起播、关闭推荐/弹幕、拦截平台跳转与弹窗、用上下遮罩覆盖平台标题与底栏，点击画面仅控制暂停/继续，且初始需用户点击起播。原生端对 `embed` 分集直接渲染内嵌播放器，不再请求 `/api/video/<id>`（避免 415）。内嵌播放的观看时长由客户端每秒计时并经 `/api/gate/evaluate` 权威判定、`/api/usage` 上报封顶，与直链 / HLS 规则完全一致。

### 宝宝端 0.2.0 三端统一界面与首启规范

- **首启极简**：三端首次打开只需填写宝宝出生年月日（年/月/日），服务端地址固定 `http://47.96.161.5`（`Prefs.kt` / `Prefs.ets` `DEFAULT_BASE`，Web 同源），不再输入后台授权密钥。提交走 `POST /api/setup`（免授权，仅首次允许；`settings.birthday_set` 标记，重复调用返回 403，之后修改生日必须走 `/api/settings` 后台授权）。
- **固定视口**：首页、合集详情、首启页整页不滚动（`100dvh` + `overflow: hidden`），顶栏、状态卡、分类 chips、分区标题固定，仅卡片列表区域内部滚动；卡片尺寸固定（0.2.2 起为封面 152dp/132dp + 信息 88dp/76dp，总高 240dp/208dp；此前为 156dp/128dp + 132dp/124dp，总高 288dp/252dp），标题与简介单行截断、标签单行不换行。
- **统一配色与组件**：背景 `#FFF9F0`、卡片 `#FFFFFF`、主蓝 `#4DA8FF` / 深蓝 `#2F80ED`、主文字 `#263238`、次文字 `#5B6470`；卡片圆角 24、按钮圆角 20、标签圆角 12。
- **统一播放页排版**：深色 `#141A21` 全屏壳；顶部栏 48px 返回按钮 + 合集/分集标题 + 横竖屏切换；居中 16:9 / 9:16 舞台（圆角 24）；底部 `#1E2730` 圆角控制面板（进度条 + 主播放按钮 + 选集 + 自动下一集/单次剩余/今日剩余状态胶囊），三端布局、字号、间距一致。

### 宝宝端 0.2.1 极简观感与全屏播放

- **列表无滚动条**：首页卡片列表、合集选集列表、播放页选集弹窗均可滚动但不显示滚动条（Web 隐藏 `::-webkit-scrollbar`，Android Compose 默认无滚动条，HarmonyOS `scrollBar(BarState.Off)`）。
- **去掉重复回显**：首页合集卡片只保留封面与标题，移除简介行与标签行；合集详情顶部信息卡封面铺满左侧整块容器（Web `aspect="auto"` + `!h-full`，Android `fixedHeight`，HarmonyOS `CoverTile.fixedHeight`），右侧移除标签行。
- **默认全屏、纯图标控制**：进入播放页即沉浸全屏（Web 默认铺满视口并尝试原生全屏，Android 隐藏系统栏，HarmonyOS `setWindowLayoutFullScreen(true)` + `setWindowSystemBarEnable([])`），控制栏 3 秒后自动隐藏，轻点画面唤出；播放/暂停、选集、自动下一集（默认开启）、剩余时长、横竖屏、全屏全部改为纯图标，悬停（Web/HarmonyOS）或长按（Android）显示文字提示，不再展示时间数字与状态胶囊；轻点画面仅显隐控制栏，不会误暂停。Web 全屏容器补 `text-white`，移除图标按钮 `title` 避免浏览器原生提示与自定义提示重叠。

### 宝宝端 0.2.2 卡片比例与合集简介恢复

- **合集详情恢复简介**：三端合集详情信息卡右侧在标题与「共 X 集 · 时长」之间恢复最多 2 行简介（`collection.desc`，为空时回退「适合宝宝的动画合集」），卡片高度由 124/154dp 调整为 140/172dp，封面仍铺满左侧整块容器。
- **首页卡片尺寸收紧**：因删减简介与标签后信息区留白过大，三端统一收紧卡片为封面 152/132dp + 信息 88/76dp（总高 240/208dp），标题改为顶部对齐、最多 2 行、字号 16/17sp(px)，封面占比更高、一屏可看到更多合集。

### 宝宝端 0.2.3 输入框三端统一

- **统一规格**：Web `.k-field`、Android `KidField`、HarmonyOS `SettingsView.Field` / `SetupView.DateField` 全部统一为高 56、圆角 20、字号 16、字重 600、占位文字 500 / `#9AA3AF`、左右内边距 18；Web 家长中心「后台授权密钥」由 `textarea + font-mono 13px` 改为与其它输入框一致的单行 `input`，不再出现字体/字号/高度不一致。
- 涉及 `app/globals.css`、`components/parent-pin-gate.tsx`、`app/birthday/birthday-view.tsx`、`android/.../ui/Components.kt`、`harmony/.../view/SettingsView.ets`、`SetupView.ets`。

### 后台管理端交互约定

- **应用下载与在线更新入口**：`/admin` 顶部新增「🎬 内容管理 / 📱 应用下载」视图切换，右侧「📲 下载页」打开公开下载页 `/download`。应用下载视图为安卓端 / 鸿蒙端各提供一张下载卡片（最新版本号、体积、更新说明、下载次数、下载链接、更新检测接口、一键复制链接、直接下载最新版、上传新版本）以及「发布记录」表（复制指定版本链接、下载、上线/下线、强制更新切换、删除）。上传新版本弹窗支持「上传安装包文件」或「使用外链下载地址」两种来源、版本名称（`versionName`）、版本号（`versionCode`，自动预填现有最大值 +1）、更新说明、应用市场链接（鸿蒙端可选，填写后客户端优先跳转应用市场更新）、强制更新与立即发布选项，并带上传进度。公开下载页 `/download` 展示两端最新已发布版本与安装说明（无需登录）。
- **统一弹窗**：所有弹窗/抽屉（新建/编辑合集、新建/编辑分集、批量导入、删除确认、多尺寸预览、家长中心密码、儿童端选集）统一由 `components/modal.tsx` 通过 Portal 渲染，不会因点击遮罩空白处或按 Esc 自动取消，仅支持弹窗内按钮（✕ / 取消 / 完成 / 确认）关闭；下拉选择列表 `components/select-menu.tsx` 同样仅按钮关闭，滚动/缩放时跟随触发元素重新定位并按视口空间自动上翻，避免溢出。
- **列表分页与批量删除**：合集管理与分集列表支持 10/20/50/100 条每页切换、页码跳转与跨页勾选；批量删除走 `/api/admin/batch-delete` 单事务接口，删除确认会提示合集级联影响的分集数。
- **批量导入与序号**：后台「📥 批量导入」顶部用 **radio 选择导入方式**，按方式切换输入参数：**① 合集页链接**：输入一条或多条采集站合集/播放页链接（每行一条，最多 10 条），解析时逐页展开该页下同线路全部分集，逐集读取真实 m3u8、下一集页面与页面标题并生成 `analysis.php` 包装链接进入预览（对应 `/api/import/expand` 的 `url`/`urls`/`raw` 与 `/api/import/bulk` 的 `mode: "collection"`）；**② 剧集列表 HTML**：粘贴 `@long-text:"..." <long_text_quote>...</long_text_quote>` 包裹的 CCTV 等页面 HTML 或采集站 `<ul>` 列表，可另填「播放器包装链接模板」与「站点地址」；**③ 逐行链接**：每行一条播放页 / `analysis.php` 包装链接 / m3u8、mp4 直链（可在链接前写标题），可填「站点地址」补全 `/vodplay/...` 相对链接。每种方式输入内容各自保留，切换 radio 时清空上一方式的预览结果。预览并编辑链接、标题、集数、封面后一键录入。dqplayer 等**播放器包装链接**可从 `tittle` 参数识别剧名与集数（如 `动漫《微观小世界》第01集在线观看` → 剧名「微观小世界」、第 1 集，标题「第01集」）。**包装模板 + 列表拼接**：HTML 模式中把「播放器包装链接模板」（如 `https://p.dqplayer.top:8899/player/analysis.php?v=<m3u8>&next=https://www.iysdq2.com`）填入模板输入框（也兼容与 HTML 一起粘贴），解析器自动以模板 `next` 的来源站为基准补全相对链接，并把每条列表链接拼进模板 `next` 参数（无需再填站点地址）；导入解析时逐集访问页面 `player_aaaa` 取得该集真实 m3u8 与 `link_next`，将最终保存的 `videoUrl` 重建为逐集包装链接（`v=该集真实 m3u8`、`next=下一集页面`），避免所有分集共用模板里的旧源；解析失败时回退保存页面链接。**多集共用同一 `v` 的包装链接**（浏览器里复制到的 `analysis.php?v=<同一集m3u8>&next=<各分集页面>`，只有 `next` 不同）解析器会自动识别为「模板残留的当前集源」，改为按每条 `next` 页面逐集回源解析真实 m3u8 并重建包装链接（`link_next` 为空时 `next` 回退为当前集页面），避免整批分集都播同一集；每条 `v` 各不相同时保持原样直接使用。明确集数保留原值，缺省集数按列表顺序自增（导入已有合集时接续该合集已有最大集数），同批次不重复。

## 3. Android 工程（`android/`）

### 目录

```
android/
  settings.gradle.kts / build.gradle.kts / gradle.properties
  app/build.gradle.kts
  app/src/main/java/com/babyvideo/app/
    MainActivity.kt            导航（Home / Collection / Player / Settings / End）+ 返回栈
    BabyViewModel.kt           启动加载、闸门、用量串行上报、设置保存
    data/Models.kt             接口数据模型与 JSON 解析（含在线更新 AppUpdateInfo）
    data/BabyApi.kt            HttpURLConnection 客户端（X-Admin-Token / X-Parent-Token、/api/app/version）
    data/Core.kt               服务端 lib/core.ts 的规则镜像
    data/Prefs.kt              服务端地址（固定 http://47.96.161.5）、授权令牌与本机观看记录
    data/WatchProgress.kt      三端统一的本机观看进度与自动连播偏好
    data/Categories.kt         分类定义
    UpdateInstaller.kt         在线更新：下载 APK 到 cacheDir/updates、校验 SHA-256、FileProvider 拉起系统安装器
    ui/Theme.kt / Components.kt
    ui/Screens.kt              Setup / Home / Collection / Settings / End
    ui/PlayerScreen.kt         闸门 → ExoPlayer 真实播放 / 模拟播放 → 计时与结束页
    ui/UpdateDialog.kt         新版本更新弹窗（可选 / 强制更新、下载进度、安装引导）
  app/src/test/java/.../CoreTest.kt
```

### 已实现能力

- 首次启动填写服务端地址、宝宝生日与后台授权密钥；地址不可达或密钥错误时回退到该引导页并回滚地址。
- 首页：年龄 / 分区徽标、今日进度条、分类 chips、合集宫格（封面图或渐变动效+emoji、分集数、已绑定数），锁定时整页置灰并跳结束页。
- 合集详情：紧凑封面/简介/标签 + 本机「继续观看」主操作卡 + 紧凑可滚动分集列表（上次看到 / 已看完标记）。
- 播放页：`/api/gate/evaluate` 判定（检查中 / 失败重试 / 不可见 / 每日锁 / 单次锁）；真实视频用 Media3 `ExoPlayer`（自动起播、缓冲、失败重试、切后台暂停、屏幕常亮）；演示数据模拟播放；按 `currentTime` 真实推进计时（暂停 / 缓冲 / 跳转不计），退出时结算尾数；支持拖动进度条、断点续播与自动下一集；到点 / 最后一集播完跳结束页。
- 设置页（家长中心）：先凭访问密码解锁（首次可直接设置、解锁后可修改）；解锁后修改生日/时长仍需后台授权密钥；含生日、每日时长（5~60 分）、单次时长（按分区上限过滤）、只看慢节奏、服务端地址切换。
- 在线更新：启动加载完成后自动请求 `/api/app/version?platform=android&versionCode=<BuildConfig.VERSION_CODE>`，有新版本时弹出更新窗口展示版本号、体积与更新说明；点击「立即更新」下载 APK 到应用缓存（`cacheDir/updates`），按服务端返回的 SHA-256 校验后通过 FileProvider 拉起系统安装器；未授予「安装未知应用」权限时自动跳转系统授权页，返回后重试即可。`forceUpdate=true` 的版本弹窗不可关闭，只能更新；普通版本可点「稍后再说」。Manifest 已声明 `REQUEST_INSTALL_PACKAGES` 与 FileProvider（`${applicationId}.fileprovider`），`build.gradle.kts` 已开启 `buildConfig` 以读取当前版本号。
- 用量上报经 `Mutex` 串行化，响应以「服务端回执 + 仍在队列中的本地增量」校正，防止并发乱序回退。

### 构建

```bash
cd android
# 需设置 JAVA_HOME（JDK 17+）与 ANDROID_HOME（Android SDK，已装 platform 35）
# Debug 调试包
gradle :app:testDebugUnitTest :app:assembleDebug
# 产物：app/build/outputs/apk/debug/app-debug.apk
# 正式发布包（读取 android/keystore.properties 自动签名）
gradle :app:testDebugUnitTest :app:assembleRelease
# 产物：app/build/outputs/apk/release/app-release.apk
```

**发布签名**：`android/keystore.properties`（`storeFile=keystore/babyvideo-release.jks`、`storePassword`、`keyAlias`、`keyPassword`）与 `android/keystore/` 均已加入 `.gitignore`，不随仓库提交；两者需与安装包一并妥善备份。后续版本**必须使用同一密钥签名**，否则已安装用户无法覆盖升级（安卓系统会以签名不一致拒绝安装）。若缺少 `keystore.properties`，`assembleRelease` 会产出未签名包，正式分发前请先生成密钥：

```bash
keytool -genkeypair -keystore android/keystore/babyvideo-release.jks -alias babyvideo \
  -keyalg RSA -keysize 2048 -validity 10000
```

```bash
# 校验签名
$ANDROID_HOME/build-tools/35.0.0/apksigner verify --verbose --print-certs \
  android/app/build/outputs/apk/release/app-release.apk
```

打包产物统一复制到 `dist/`（已忽略，不入库）：`dist/babyvideo-android-v0.2.3.apk`（Release 签名，versionCode=6 / versionName=0.2.3；上一版 `v0.2.2`、`v0.2.1`、`v0.2.0` 保留），可上传到后台「应用下载 → 安卓端 → 上传新版本」。

### 运行

- 服务端地址固定为 `http://47.96.161.5`（三端写死，首启无需填写）；家长中心仍可按需覆盖以兼容局域网调试，Manifest 已开启 `usesCleartextTraffic`。
- 后台令牌与家长门禁令牌存于 SharedPreferences（`baby.admin.token`、`baby.parent.token`）；与 Web 端共享 `default` 家庭额度。

### 安装包与平板适配

- 安装包：`android/app/build/outputs/apk/release/app-release.apk`（Release 签名，可直接侧载到平板/手机）；`dist/babyvideo-android-v0.2.3.apk` 为本次发布副本。构建产物与签名材料不入库；Debug 包 `app/build/outputs/apk/debug/app-debug.apk` 与 Release 签名不同，已装 Debug 包的设备需先卸载再装 Release 包。
- 0.1.1 修复：`BabyApi` 的令牌/地址读取改走 `SharedPreferences`（`prefs.adminToken` / `prefs.parentToken`），不再在 `Dispatchers.IO` 后台线程读取 Compose `mutableStateOf`（会抛 `Reading a state that was created after the snapshot was taken...`，导致每次启动 `bootstrap` 失败、退回设置页重复输入服务端地址/生日/授权密钥）。Compose 状态仅用于界面展示。
- 首启只需在引导页填写出生年月日（年/月/日），调用 `/api/setup` 免后台授权保存一次；服务端地址已固定 `http://47.96.161.5`，服务端不可达时展示「↻ 重试连接」。
- 平板 / 横屏布局：内容区最大 1040dp 居中；宽度 ≥900dp 时首页合集自动 3 列、合集详情封面限高 280dp；播放页按可用区域等比缩放画面（`BoxWithConstraints` 计算宽高），横屏 / 竖屏下均不会遮挡顶栏与底部控制条。
- 验证环境：2560×1600、320dpi（1280×800dp）平板模拟器，横屏与竖屏均验证了首页、合集详情、模拟播放计时与设置页。

## 4. HarmonyOS 工程（`harmony/`）

### 目录

```
harmony/
  AppScope/app.json5                       bundleName=com.babyvideo.harmony
  build-profile.json5 / hvigorfile.ts / oh-package.json5
  hvigor/hvigor-config.json5               hvigor 工程配置（modelVersion 5.0.0）
  entry/oh-package.json5                   模块描述（version 1.0.0）
  entry/src/main/module.json5              INTERNET 权限、EntryAbility
  entry/src/main/ets/
    entryability/EntryAbility.ets
    common/Models.ets                      与接口一致的数据模型（含在线更新 AppUpdateInfo）
    common/Core.ets                        规则镜像（年龄/分区/钳制/可见性/可播判定）
    common/Api.ets                         http 客户端（POST 别名、X-Admin-Token / X-Parent-Token、/api/app/version）
    common/Prefs.ets                       preferences 保存地址、授权令牌与本机观看记录
    common/WatchProgress.ets               三端统一的本机观看进度与自动连播偏好
    common/Categories.ets
    pages/Index.ets                        单页容器：启动 / 页面切换 / 用量队列 / 设置
    view/SetupView.ets / HomeView.ets / CollectionView.ets
    view/PlayerView.ets                    闸门 → Video 组件 / 模拟播放 → 计时与结束页
    view/SettingsView.ets / EndView.ets
    view/UpdateView.ets                    在线更新弹窗（可选 / 强制更新、下载进度、应用市场跳转）
```

### 使用

1. 用 DevEco Studio（5.0 及以上，API 12）打开 `harmony/`，等待 hvigor 同步与 ohpm 依赖安装，按提示配置自动签名。
2. 服务端地址固定 `http://47.96.161.5`（`common/Prefs.ets` DEFAULT_BASE），首启无需填写；家长中心可按需覆盖。
3. 运行到模拟器 / 真机。

### 命令行编译校验（已执行）

本机未安装 DevEco Studio，改用官方公开的 OpenHarmony 5.0.0.71（API 12）SDK + hvigor 5.19.8 做了离线编译校验：

```bash
# HarmonyOS SDK 目录由 DevEco 提供；OpenHarmony SDK 目录结构为 <sdkRoot>/12/{ets,js,native,previewer,toolchains}
export OHOS_BASE_SDK_HOME=<sdkRoot>
export DEVECO_SDK_HOME=$OHOS_BASE_SDK_HOME
export NODE_PATH=<含 @ohos/hvigor 与 @ohos/hvigor-ohos-plugin 的 node_modules>
node <...>/@ohos/hvigor/bin/hvigor.js --no-daemon --mode module -p product=default assembleHap
# 产物：entry/build/default/outputs/default/entry-default-unsigned.hap
```

校验时只在临时副本中把 `runtimeOS` 改为 `OpenHarmony`、`compatibleSdkVersion/compileSdkVersion/targetSdkVersion` 改为整数 `12`、`deviceTypes` 临时改为 `default`（OpenHarmony 公共 SDK 无 `phone` 设备画像与 HMS 组件）；仓库内仍保持 `runtimeOS: HarmonyOS`、`compatibleSdkVersion: 5.0.0(12)` 与 `phone/tablet`。

结果：`CompileArkTS` 与 `PackageHap` 均成功（仅因未配置签名而跳过签名），生成的 HAP 含 `module.json`、`resources.index`、`ets/modules.abc` 等。

编译过程中修复的问题：
- `FontWeight.ExtraBold` 在 ArkUI 枚举中不存在（仅 Lighter/Normal/Regular/Medium/Bold/Bolder），各页面标题字重改为数值 `800`。
- 补齐 `hvigor/hvigor-config.json5`，否则新版 hvigor 直接报「项目结构与配置需升级」。
- 模块 `entry/oh-package.json5` 的 version 由 `0.1.0` 改为 `1.0.0`（hvigor 的 SemVer 校验要求主版本号非 0 开头）。
- `build-profile.json5` 增加 `targetSdkVersion: 5.0.0(12)`，消除 hvigor 提示。

### 说明与待办

- 播放页舞台通过 `onAreaChange` 测量可用区域，按 16:9 / 9:16 等比缩放画面并居中，避免横屏 / 平板下溢出顶栏与底部控制条；顶栏与控制区最大宽度 1040vp 居中。
- 安装包：已改用本机 DevEco Studio 26 + HarmonyOS SDK（API 26）构建。调试签名经 File → Project Structure → Signing Configs 勾选 Automatically generate signature 生成（材料在 `~/.ohos/config/`，`material/` 为其加密缓存，均不入库），DevEco 命令行构建产出 `entry-default-signed.hap`；`dist/babyvideo-harmony-v0.2.3-signed.hap` 为本次发布副本（versionName 0.2.3 / versionCode 1000004）（`hap-sign-tool verify-app` 校验通过，证书链 Huawei CBG Root CA G2 → Developer Relations CA G2，profile type=debug）。仓库不提交任何构建产物与签名材料。
- 命令行构建（含签名）：`DEVECO_SDK_HOME=D:/Tools/hm/command-line-tools/sdk hvigorw.bat --no-daemon --mode module -p product=default -p buildMode=release assembleHap`（自动读取 `harmony/.sign/sign-config.json5` 完成 SignHap；校验签名需用该工具自带 JRE：`/d/Tools/hm/command-line-tools/tool/jre/bin/java.exe -jar .../hap-sign-tool.jar verify-app -inFile <hap> -outCertChain <chain.cer> -outProfile <profile.p7b>`）。
- **调试签名限制**：自动生成的调试证书/Profile 有效期约 14 天（本次至 2027-01-12），到期需在 DevEco 重新生成签名并重新构建；调试 Profile 绑定设备 UDID（当前仅含本机模拟器），换设备安装需在 DevEco 连接该设备/模拟器重新生成 Profile 或在 AGC 添加 UDID。正式分发（不限设备、长期有效）需在 AGC 申请发布证书与 Profile 或上架应用市场。在线更新覆盖安装要求新旧包签名一致。
- 真实播放使用 ArkUI 内置 `Video` 组件，通过 `onUpdate` 的时间回调做增量计时，`VideoController.setCurrentTime` 支持进度拖动与断点续播；播放完成自动下一集、错误重试保留断点位置、单次 / 每日到点跳结束页与 Android 对齐；服务端代理与直连均失败回退到纯净内嵌时切换为每秒模拟计时，观看时长仍正常累计并受上限约束。
- 已通过 ArkTS 编译与 HAP 打包，但尚未在真机 / 模拟器上运行验证交互与播放；在 DevEco 中打开后如遇 HarmonyOS SDK 专有差异（`phone` 设备画像、HMS Kit、签名配置）按 IDE 提示处理即可。
- API 12 下 Network Kit 默认允许明文 HTTP，开发期无需额外 `network_config.json`；若后续升级到默认禁止明文的系统版本（API 18+ / 20+ 策略收紧），需在 `resources/base/profile/network_config.json` 中开启 `cleartextTrafficPermitted` 并配置信任锚。
- 尚未实现：屏幕常亮、后台自动暂停、完整横竖屏全屏切换，可参照 Android 端逐项补齐。
- 家长中心访问密码与后台授权密钥已在引导页、设置页接入，与 Android/Web 共用同一套鉴权和 `shared/rule-vectors.tsv` 规则向量；宝宝端所有进入家长设置的入口均需访问密码解锁。
- 在线更新：启动加载完成后自动读取自身 `versionCode`（`bundleManager.getBundleInfoForSelfSync`）并请求 `/api/app/version?platform=harmony&versionCode=...`，有新版本时弹出更新弹窗展示版本号、体积与更新说明；强制更新不可跳过重试。若管理员在发布记录中填写了「应用市场链接（`storeUrl`）」，点击「前往应用市场更新」直接拉起应用市场详情页（官方合规更新路径）；未填写时通过 `@ohos.request.downloadFile` 将 HAP 下载到应用沙箱 `filesDir/updates/babyvideo-<versionCode>.hap`，用 `@ohos.file.hash` 校验 SHA-256 后尝试通过 `ohos.want.action.viewData` + `application/vnd.harmony.hap` 拉起系统安装界面；若系统未提供对应安装入口，则在弹窗中提示安装包已下载完成并引导通过应用市场或管理员提供的安装方式完成更新。**注意**：HarmonyOS NEXT 系统安全策略禁止普通应用静默安装 HAP，应用内无法保证拉起系统安装器；正式分发请优先配置应用市场链接（`storeUrl`），或由用户用 `hdc install` 安装签名后的 HAP。仓库内仍保持未签名 HAP 的离线编译校验方式（见上方命令行编译校验）。
