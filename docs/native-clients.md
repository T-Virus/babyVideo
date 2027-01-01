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
- **AI 攻击拦截**：`proxy.ts` + `lib/server/ai-guard.ts` 在所有页面与 API 前拦截 AI/LLM 爬虫、漏洞扫描器 UA、常见探测路径（`.env`/`.git`/`wp-*`/`xmlrpc.php` 等），并按 IP 分级限流（读 600/分、写 120/分、登录 30/分；已持后台授权密钥的写请求不受通用写限流约束）；返回 403/429 与 `X-Robots-Tag: noindex, nofollow`。浏览器与 Android/鸿蒙原生端不受影响，本机 curl 诊断放行（须 `Host` 与转发链均为回环地址，且可通过 `BABY_TRUST_LOCAL_DIAGNOSTICS=0` 关闭；伪造 `X-Forwarded-For` 不再抬高限流配额）。后台登录与家长门禁采用「来源桶 + 全局桶」双轨失败计数，单一来源错密不会误锁其他来源，轮换 IP 爆破仍会命中高阈值全局桶。外链解析与流代理恒拒绝云元数据 / 链路本地地址（169.254.0.0/16、fe80::/10、fc00::/7 等），公网部署可设 `BABY_BLOCK_PRIVATE_UPSTREAM=1` 一并拒绝回环与内网上游。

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
- **固定视口**：首页、合集详情、首启页整页不滚动（`100dvh` + `overflow: hidden`），顶栏、状态卡、分类 chips、分区标题固定，仅卡片列表区域内部滚动；卡片尺寸固定（0.2.4 起为封面 152dp/132dp + 信息 52dp/48dp，总高 204dp/180dp；0.2.2 起为封面 152dp/132dp + 信息 88dp/76dp，总高 240dp/208dp；此前为 156dp/128dp + 132dp/124dp，总高 288dp/252dp），封面徽标与标题单行截断左对齐，不显示滚动条。
- **统一配色与组件**：背景 `#FFF9F0`、卡片 `#FFFFFF`、主蓝 `#4DA8FF` / 深蓝 `#2F80ED`、主文字 `#263238`、次文字 `#5B6470`；卡片圆角 24、按钮圆角 20、标签圆角 12。
- **统一播放页排版**：深色 `#141A21` 全屏壳；顶部栏 48px 返回按钮 + 合集/分集标题 + 横竖屏切换；居中 16:9 / 9:16 舞台（圆角 24）；底部 `#1E2730` 圆角控制面板（进度条 + 主播放按钮 + 选集 + 自动下一集/单次剩余/今日剩余状态胶囊），三端布局、字号、间距一致。

### 宝宝端 0.2.1 极简观感与全屏播放

- **列表无滚动条**：首页卡片列表、合集选集列表、播放页选集弹窗均可滚动但不显示滚动条（Web 隐藏 `::-webkit-scrollbar`，Android Compose 默认无滚动条，HarmonyOS `scrollBar(BarState.Off)`）；Web 端后扩展为全站统一隐藏滚动条（含管理后台），保留滚动能力但任何区域都不显示滚动条。
- **去掉重复回显**：首页合集卡片只保留封面与标题，移除简介行与标签行；合集详情顶部信息卡封面铺满左侧整块容器（Web `aspect="auto"` + `!h-full`，Android `fixedHeight`，HarmonyOS `CoverTile.fixedHeight`），右侧移除标签行。
- **默认全屏、纯图标控制**：进入播放页即沉浸全屏（Web 默认铺满视口并尝试原生全屏，Android 隐藏系统栏，HarmonyOS `setWindowLayoutFullScreen(true)` + `setWindowSystemBarEnable([])`），控制栏 3 秒后自动隐藏，轻点画面唤出；播放/暂停、选集、自动下一集（默认开启）、剩余时长、横竖屏、全屏全部改为纯图标，悬停（Web/HarmonyOS）或长按（Android）显示文字提示，不再展示时间数字与状态胶囊；轻点画面仅显隐控制栏，不会误暂停。Web 全屏容器补 `text-white`，移除图标按钮 `title` 避免浏览器原生提示与自定义提示重叠。

### 宝宝端 0.2.2 卡片比例与合集简介恢复

- **合集详情恢复简介**：三端合集详情信息卡右侧在标题与「共 X 集 · 时长」之间恢复最多 2 行简介（`collection.desc`，为空时回退「适合宝宝的动画合集」），卡片高度由 124/154dp 调整为 140/172dp，封面仍铺满左侧整块容器。
- **首页卡片尺寸收紧**：因删减简介与标签后信息区留白过大，三端统一收紧卡片为封面 152/132dp + 信息 88/76dp（总高 240/208dp），标题改为顶部对齐、最多 2 行、字号 16/17sp(px)，封面占比更高、一屏可看到更多合集。

### 宝宝端 0.2.6 简介内联「…展开」
- **行业标准内联折叠**：取消另起一行的独立展开按钮，改为基于真实溢出检测按 2 行宽度截断文本后，在末尾内联「…展开」（蓝色文字链接，无边框/底色）；展开后在全文末尾内联「收起」。简介 2 行内完整显示时不渲染任何展开按钮。
- **三端测量方式**：Web 用 canvas `measureText` + `ResizeObserver` 逐字符模拟 2 行排版；Android `ClickableText` + `onTextLayout.getLineEnd(1)` 计算截断点并预留尾部宽度；HarmonyOS `Text/Span` + `onAreaChange` 按字符加权宽度估算。切换合集时重置展开状态。

### 宝宝端 0.2.5 合集详情简介展开/收起与高度自适应
- **高度自适应、统计不挤压**：信息卡去掉固定高度，改为最小高度 140/172dp + 内容撑开，封面铺满整块高度（Android `CoverImage.fillHeight`、HarmonyOS `CoverTile.fillHeight` + `Flex` + `ItemAlign.Stretch`）；「共 X 集 · 时长」统计独占一行、单行省略，不再与简介/按钮互相挤压。涉及 Web `app/collection/[id]/page.tsx`、Android `ui/Screens.kt` / `Components.kt` / `Adaptive.kt`、HarmonyOS `view/CollectionView.ets` / `Adaptive.ets`。

### 宝宝端 0.2.4 首页卡片左对齐单行省略
- **去除信息区留白**：三端首页合集卡片标题改为左对齐单行 `ellipsis`（16 / 600），信息区高度由 88/76dp 收紧为 52/48dp，卡片总高由 240/208dp 收紧为 **204/180dp**，封面仍为 152/132dp；列表仍固定尺寸、内部滚动且隐藏滚动条。涉及 Web `app/globals.css`、`app/page.tsx`，Android `ui/Screens.kt`，HarmonyOS `view/HomeView.ets`。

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

打包产物统一复制到 `dist/`（已忽略，不入库）：`dist/babyvideo-android-v0.2.6.apk`（Release 签名，versionCode=9 / versionName=0.2.6；上一版 `v0.2.5`、`v0.2.4`、`v0.2.3`、`v0.2.2`、`v0.2.1`、`v0.2.0` 保留），可上传到后台「应用下载 → 安卓端 → 上传新版本」。

### 运行

- 服务端地址固定为 `http://47.96.161.5`（三端写死，首启无需填写）；家长中心仍可按需覆盖以兼容局域网调试，Manifest 已开启 `usesCleartextTraffic`。
- 后台令牌与家长门禁令牌存于 SharedPreferences（`baby.admin.token`、`baby.parent.token`）；与 Web 端共享 `default` 家庭额度。

### 安装包与平板适配

- 安装包：`android/app/build/outputs/apk/release/app-release.apk`（Release 签名，可直接侧载到平板/手机）；`dist/babyvideo-android-v0.2.6.apk` 为本次发布副本。构建产物与签名材料不入库；Debug 包 `app/build/outputs/apk/debug/app-debug.apk` 与 Release 签名不同，已装 Debug 包的设备需先卸载再装 Release 包。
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
- 安装包：已改用本机 DevEco Studio 26 + HarmonyOS SDK（API 26）构建。调试签名经 File → Project Structure → Signing Configs 勾选 Automatically generate signature 生成（材料在 `~/.ohos/config/`，`material/` 为其加密缓存，均不入库），DevEco 命令行构建产出 `entry-default-signed.hap`；`dist/babyvideo-harmony-v0.2.6-signed.hap` 为本次发布副本（versionName 0.2.6 / versionCode 1000007）（`hap-sign-tool verify-app` 校验通过，证书链 Huawei CBG Root CA G2 → Developer Relations CA G2，profile type=debug）。仓库不提交任何构建产物与签名材料。
- 命令行构建（含签名）：`DEVECO_SDK_HOME=D:/Tools/hm/command-line-tools/sdk hvigorw.bat --no-daemon --mode module -p product=default -p buildMode=release assembleHap`（自动读取 `harmony/.sign/sign-config.json5` 完成 SignHap；校验签名需用该工具自带 JRE：`/d/Tools/hm/command-line-tools/tool/jre/bin/java.exe -jar .../hap-sign-tool.jar verify-app -inFile <hap> -outCertChain <chain.cer> -outProfile <profile.p7b>`）。
- **调试签名限制**：自动生成的调试证书/Profile 有效期约 14 天（本次至 2027-01-12），到期需在 DevEco 重新生成签名并重新构建；调试 Profile 绑定设备 UDID（当前仅含本机模拟器），换设备安装需在 DevEco 连接该设备/模拟器重新生成 Profile 或在 AGC 添加 UDID。正式分发（不限设备、长期有效）需在 AGC 申请发布证书与 Profile 或上架应用市场。在线更新覆盖安装要求新旧包签名一致。
- 真实播放使用 ArkUI 内置 `Video` 组件，通过 `onUpdate` 的时间回调做增量计时，`VideoController.setCurrentTime` 支持进度拖动与断点续播；播放完成自动下一集、错误重试保留断点位置、单次 / 每日到点跳结束页与 Android 对齐；服务端代理与直连均失败回退到纯净内嵌时切换为每秒模拟计时，观看时长仍正常累计并受上限约束。
- 已通过 ArkTS 编译与 HAP 打包，但尚未在真机 / 模拟器上运行验证交互与播放；在 DevEco 中打开后如遇 HarmonyOS SDK 专有差异（`phone` 设备画像、HMS Kit、签名配置）按 IDE 提示处理即可。
- API 12 下 Network Kit 默认允许明文 HTTP，开发期无需额外 `network_config.json`；若后续升级到默认禁止明文的系统版本（API 18+ / 20+ 策略收紧），需在 `resources/base/profile/network_config.json` 中开启 `cleartextTrafficPermitted` 并配置信任锚。
- 尚未实现：屏幕常亮、后台自动暂停、完整横竖屏全屏切换，可参照 Android 端逐项补齐。
- 家长中心访问密码与后台授权密钥已在引导页、设置页接入，与 Android/Web 共用同一套鉴权和 `shared/rule-vectors.tsv` 规则向量；宝宝端所有进入家长设置的入口均需访问密码解锁。
- 在线更新：启动加载完成后自动读取自身 `versionCode`（`bundleManager.getBundleInfoForSelfSync`）并请求 `/api/app/version?platform=harmony&versionCode=...`，有新版本时弹出更新弹窗展示版本号、体积与更新说明；强制更新不可跳过重试。若管理员在发布记录中填写了「应用市场链接（`storeUrl`）」，点击「前往应用市场更新」直接拉起应用市场详情页（官方合规更新路径）；未填写时通过 `@ohos.request.downloadFile` 将 HAP 下载到应用沙箱 `filesDir/updates/babyvideo-<versionCode>.hap`，用 `@ohos.file.hash` 校验 SHA-256 后尝试通过 `ohos.want.action.viewData` + `application/vnd.harmony.hap` 拉起系统安装界面；若系统未提供对应安装入口，则在弹窗中提示安装包已下载完成并引导通过应用市场或管理员提供的安装方式完成更新。**注意**：HarmonyOS NEXT 系统安全策略禁止普通应用静默安装 HAP，应用内无法保证拉起系统安装器；正式分发请优先配置应用市场链接（`storeUrl`），或由用户用 `hdc install` 安装签名后的 HAP。仓库内仍保持未签名 HAP 的离线编译校验方式（见上方命令行编译校验）。

### 宝宝端 0.2.7 播放页行业标准布局（三端统一）

- **全屏黑底舞台**：移除原有的圆角视频卡片与底部独立圆角控制面板；视频/内嵌/封面直接铺满整个视口等比居中（`object-contain` / `ImageFit.Contain`），竖屏片源两侧黑边与背景融为一体，不再出现「画中画」盒子感。
- **上下渐变悬浮控制层**：顶部 88px 从上到下透明渐变，返回 + 合集/分集标题 + 横竖屏切换；底部从下到上透明渐变，3 秒后自动隐藏、轻点画面唤出，控制层不占据画面空间。
- **全宽细进度条 + 圆形图标按钮**：进度条细轨 4px（触控区 28~36px）、主蓝已播 + 白色圆点，不再显示时间数字；控制行左右分布（左：主播放/暂停 + 选集，右：自动下一集 + 剩余时长 + 全屏切换），按钮统一圆形半透明毛玻璃、主播放按钮蓝色圆形；Web 新增 `components/PlayerIcons.tsx` 线性 SVG 图标，Android/Harmony 同步为单色几何符号 + 圆形按钮。
- **保留交互与约束**：纯图标 + 悬停/长按提示、进入即全屏、默认自动下一集、断点续播、选集弹窗、闸门与计时规则均不变。
- 版本 0.2.7：Android versionCode=10 `dist/babyvideo-android-v0.2.7.apk`（apksigner v2 通过）、Harmony versionCode=1000008 `dist/babyvideo-harmony-v0.2.7-signed.hap`（hap-sign-tool verify-app 通过，debug profile 至 2027-01-12）；`npx tsc --noEmit`、`npm test` 65/65 通过。

### 宝宝端 0.2.8 全尺寸适配、图标按钮统一与数字方块选集

- **图标按钮统一规格**：三端所有宝宝端界面图标按钮统一 **48×48**（Web `.k-icon-48` / Android `48.dp` / Harmony `48`），播放页主播放按钮统一 **56×56**（`.k-icon-56` / `56.dp` / `56`）；不再按 `sm:` 断点或机型跳变，圆形徽标与行尾播放/锁图标同步对齐 48。
- **选集数字方块卡片**：三端选集弹窗由「封面缩略图 + 长列表」改为自适应数字方块网格（Web `.kid-ep-grid` `repeat(auto-fill, minmax(60px, 1fr))`、Android `LazyVerticalGrid(GridCells.Adaptive(64.dp))`、Harmony `Flex(wrap: FlexWrap.Wrap)` 64×64 方块）：`01/02/…` 两位数字，当前播放集蓝底白字 + 底部白点，可播放集浅蓝底蓝字，未绑定分集灰底灰字 + 锁角标；列数随屏幕宽度自适应（手机 4~5 列 / 平板 6~12 列 / 桌面 12 列），无横向溢出。
- **全尺寸适配根因修复**：播放页图标悬停提示 `.k-tip::after` 在靠右按钮上向视口外探出，造成所有尺寸恒定 +44px 横向溢出，模拟器横向滚动后左侧按钮被裁。新增 `.k-tip-left` / `.k-tip-right` 边缘对齐与 `max-width: min(260px, 80vw)` 换行，控制层边距统一 16px 并移除 `sm:px-6` 断点跳变，根容器 `overflow-hidden`；关闭开发浮标（`devIndicators: false`）。已在 320×568 / 360×640 / 414×896 / 768×1024 / 1024×768 / 1280×800 / 1920×1080 七种尺寸与首页/播放页/合集页/设置页逐一验证：`scrollWidth === innerWidth`、所有图标按钮无裁切且尺寸统一。
- 版本 0.2.8：Android versionCode=11 `dist/babyvideo-android-v0.2.8.apk`、Harmony versionCode=1000009 `dist/babyvideo-harmony-v0.2.8-signed.hap`，签名均校验通过；`npx tsc --noEmit`、`npm test` 65/65 通过。

### 宝宝端 0.2.9 全按钮统一 48、移除悬停/长按提示、合集详情数字方块选集

- **移除全部图标提示**：Web 删除 `.k-tip` / `.k-tip-left` / `.k-tip-right` 样式及所有 `data-tip` 属性与原生 `title`；Android `IconControl` 删除 `tip` 参数与长按 `Toast`；Harmony `IconButton` 删除 `tip` 参数、`bindPopup` 与 `onHover`。横竖屏切换、自动下一集、剩余时长、全屏等按钮不再弹出任何文字提示（点击时钟按钮仍显示时长中心提示，属于按钮本身的反馈）。
- **图标按钮全部统一 48×48**：三端播放页主播放按钮与中央暂停播放标识由 56/76 统一为 48（Web `.k-icon-48` / Android `48.dp` / Harmony `48`），其余返回、横竖屏、选集、自动下一集、时长、全屏与全部业务页图标按钮同为 48×48，符号字号统一 20 / 20sp。
- **合集详情「选一集」改为数字方块卡片**：与播放页选集弹窗完全一致的数字方块网格（Web `.kid-ep-grid` + `.kid-ep-cell`、Android `LazyVerticalGrid(GridCells.Adaptive(64.dp))`、Harmony `Flex(wrap)` 64×64）；续播集蓝底白字 + 底部圆点，观看中蓝框 + 圆点，已看完绿勾，未绑定灰底灰字 + 🔒；列数随宽度自适应，消除原「封面缩略图 + 长列表」的排版割裂。
- 版本 0.2.9：Android versionCode=12 `dist/babyvideo-android-v0.2.9.apk`（apksigner v2 通过）、Harmony versionCode=1000010 `dist/babyvideo-harmony-v0.2.9-signed.hap`（hap-sign-tool verify-app 通过，debug profile 至 2027-01-12）；`npx tsc --noEmit`、`npm test` 65/65 通过。

### 宝宝端 0.2.10 合集信息与继续观看合并卡片

- 将原「合集信息卡」与「继续观看卡」合并为**同一张圆角卡片**：上半部为封面铺满 + 标题/简介（内联展开收起）/统计标签，下半部以 1px 分隔线接浅蓝续播操作条（⏱ 状态标签 + 分集标题 + 上次看到进度 + 48×48 播放按钮），去掉重复的分集缩略图、卡片间距与双层边框，减少纵向占用。三端（Web / Android / Harmony）同步实现。
- 版本 0.2.10：Android versionCode=13 `dist/babyvideo-android-v0.2.10.apk`（apksigner v2 通过）、Harmony versionCode=1000011 `dist/babyvideo-harmony-v0.2.10-signed.hap`（hap-sign-tool verify-app 通过，debug profile 至 2027-01-12）；`npx tsc --noEmit`、`npm test` 65/65 通过。

### 宝宝端 0.2.11 首页/合集详情去冗余与行业化排版（三端统一）

- **首页移除重复分区标题**：分类 chips 已含分类名与合集数量，删除其下方「😊 情绪合集 · 共 1 个合集」整行，卡片列表直接跟随分类栏，减少纵向冗余（Web `app/page.tsx`、Android `HomeScreen`、Harmony `HomeView`）。
- **合集详情顶栏精简**：移除「合集详情 / 分类」双行说明，顶栏仅保留返回按钮 + 右对齐的合集名称；信息卡内不再重复展示大标题，仅保留封面 + 简介（内联 `…展开 / 收起`）+ 统计标签，卡片高度由 140/172 收紧为 124/152（Android 124/152dp、Harmony 124/152）。
- **续播条配色排版优化**：底色调整为更克制的 `#F2F8FF`，浅蓝状态胶囊替代 `⏱` 表情、标题加粗深色、次级信息降权、4px 蓝色进度轨、48×48 深蓝播放按钮；标题本身已含「第XX集」时不再重复拼集号（避免「第 1 集 · 第01集」）。
- **「选一集」改「分集」**：合集详情与播放页选集弹窗统一为「分集」，右侧仅保留「共 X 集」，移除「可拖动进度 / 自动下一集」「点击分集立即切换」等冗余说明；数字方块网格与状态标记不变。
- 版本 0.2.11：Android versionCode=14 `dist/babyvideo-android-v0.2.11.apk`（apksigner v2 通过，SHA-256 `ecae691c…99cdff`）、Harmony versionCode=1000012 `dist/babyvideo-harmony-v0.2.11-signed.hap`（hap-sign-tool verify-app 通过，debug profile 至 2027-01-12，SHA-256 `7ddaf67a…878455`）；`npx tsc --noEmit`、`npm test` 65/65 通过。

### 宝宝端 0.2.12 提示居中换行、播放页仅显集号与首页入口图标化（三端统一）

- **时长提示居中两行**：点击播放页时钟按钮的中心提示由「单次还能看 X 分钟 · 今日剩余 Y 分钟」改为两行居中「单次还能看 X 分钟」换行「今日剩余 Y 分钟」，去掉 `·` 分隔符；三端统一 `textAlign = Center` + 行高 22。
- **播放页顶栏仅显分集序号**：顶栏主标题由「第 1 集 · 第01集」改为「第 1 集」，移除分集具体标题；合集标题仍保留在上方小字行。
- **首页去标题栏 + 家长中心入口图标化**：移除「宝宝专属动画 / 宝宝动画」标题行与「🔒 家长中心」文字按钮，改为状态卡右上角 48×48 圆形 🔒 图标入口（`#FFF4E5` 浅暖底），三端同步。
- 版本 0.2.12：Android versionCode=15 `dist/babyvideo-android-v0.2.12.apk`（apksigner v2 通过，SHA-256 `fbfbf722…a9c55`）、Harmony versionCode=1000013 `dist/babyvideo-harmony-v0.2.12-signed.hap`（hap-sign-tool verify-app 通过，debug profile 至 2027-01-12，SHA-256 `ceea1900…df633`）；`npx tsc --noEmit`、`npm test` 65/65 通过。

### 宝宝端 0.2.13 婴幼儿配色体系升级与家长中心三端同步

- **婴幼儿友好配色体系（全页面覆盖，WCAG AA 对比度校验）**：
  - 暖奶油护眼底色 `#FFF9F0`、纯白卡片 `#FFFFFF`、暖白输入底 `#FFFDF9`、暖边框 `#E9E2D6`；主文字 `#263238`（12.57:1）、次级文字 `#52606D`（6.17:1）、弱化文字 `#647283`（4.69:1，替换原 `#9AA3AF` 的 2.44:1 不达标值）。
  - 晴空蓝主色 `#2D8AE8`（白字 3.55:1，满足 UI 组件 ≥3:1，替换原 `#4DA8FF` 的 2.51:1）；深主色 `#1F6CC9`（白字 5.19:1，正文 AA）；浅蓝底 `#E6F2FF`、分隔/描边 `#D3E8FF`。
  - 语义色文字与浅底严格配对：成功 `#2E7D55` / `#E8F7EE`、提醒 `#9A5B00` / `#FFF4E0`、错误 `#B83C3C` / `#FFF0F0`；`#FFC93C` 仅作进度/装饰不承载小字。
  - 年龄分区色：启蒙 `#247A55`、探索 `#1F6CC9`、进阶 `#5B4BC4`、成长 `#B45309`；分区与月龄映射由核心层统一派生（启蒙 0~35 月、探索 36~47 月、进阶 48~59 月、成长 60 月以上不限），后台适用规则随分区自动计算；分类色低饱和马卡龙色并配深色文字（习惯 `#B44824`、情绪 `#6654C7`、数理/科普 `#1F6CC9`、语言 `#247A55`、艺术 `#946300`、安抚 `#5B4BC4`）。
  - 视频播放器仍保留行业标准暗舞台 `#141A21` 与半透明黑遮罩，降低眩光。
  - 令牌落地：Web `app/globals.css`、Android `android/ui/Theme.kt`、Harmony `common/Theme.ets` 一一对应；三端首页、生日页、合集详情、播放页、结束页、家长中心、访问密码门禁、空态卡、更新弹窗、封面渐变默认色全部替换为新色值，后台管理页面未改动。
- **家长中心排版与文案三端同步（以 Web 端为基准）**：
  - 卡片顺序统一：后台管理（🔒 +「需后台授权密钥」+「进入后台」）→ 宝宝生日 → 每日观看时长 → 单次观看时长 → 只看慢节奏 → 底部说明 → 访问密码（🔑 +「修改密码 / 锁定」）。
  - 原生端将「后台授权密钥」与「服务端地址」收进「后台管理」卡展开区，避免功能丢失；访问密码卡统一移至底部并移除描述行。
  - 门禁文案统一：设置「设置家长中心访问密码 / 设置 6~32 位访问密码，之后进入家长中心都需要输入；可随时在家长中心内修改」、解锁「请输入访问密码 / 家长设置仅限大人进入，输入访问密码后才能查看与操作」，新增「忘记密码？用后台授权密钥重设」（Android `recoverParentPin`、Harmony `onRecoverPin`）与「返回儿童端」。
  - 选项按钮统一 52 高、圆角 16、未选中加 `#E9E2D6` 浅边框；小按钮统一 48 高、浅蓝底 `#E6F2FF` + 深蓝字。
- 版本 0.2.13：Android versionCode=16 `dist/babyvideo-android-v0.2.13.apk`（apksigner v2 通过，SHA-256 `40a6fd6c…2accf`）、Harmony versionCode=1000014 `dist/babyvideo-harmony-v0.2.13-signed.hap`（hap-sign-tool verify-app 通过，debug profile 至 2027-01-12，SHA-256 `1f613a68…0e8`）；`npx tsc --noEmit`、`npm test` 65/65 通过。

### 2026-12-30 后台能力与三端封面/锁定态同步（源码）

- **全站隐藏滚动条**：Web 从「仅宝宝端隐藏、后台保留蓝色细滚动条」改为全站（含后台管理）统一隐藏，保留滚动能力；Harmony `UpdateView` 更新说明区 `BarState.Auto` → `BarState.Off`，Android Compose 默认无滚动条。
- **首页今日额度用完态**：三端去掉卡片整体降透明/灰度（Web `opacity-55 grayscale`、Android `.alpha(0.55f)`、Harmony `.opacity(0.55)`），保留原配色并在封面中央叠加 56×56 白底 + `#D93934` 红圈斜杠禁用徽标；点击仍跳转结束页。
- **后台每日时长重置**：`PATCH/POST /api/settings` 增加 `resetDailyUsage: true`（需后台授权），调用 `resetDailyUsage` 仅清零当天 `daily_usage`，不改时长上限；后台顶栏右侧图标下拉菜单展示「今日已看 X 分钟」与二次确认的「重置今日时长」，重置后三端下次 bootstrap / 起播闸门即时生效。
- **封面图片链接与回退链**：后台合集/分集表单新增图片链接输入（允许 `http(s)://` 与 `/` 站内路径，拒绝其他协议）；三端封面渲染按「分集封面 → 合集封面 → 默认渐变 + 主视觉」回退，且图片加载失败自动降级下一级（Web `Cover.fallbackCover` + `onError`、Android `CoverImage.fallbackCover` / `EmbedStage` + Coil `onError`、Harmony `CoverTile.fallbackCover` / `PlayerView.embedPoster` + `Image.onError`）。
- 验证：`npx tsc --noEmit`、生产构建、安卓 `:app:compileDebugKotlin` 通过；新增 API 用例「后台重置今日时长与封面图片链接校验」通过。本次仅源码同步，未重打 APK/HAP 发布包。

### 2026-12-30 后台内容筛选栏调整
- 管理后台「分集列表」移除「绑定状态」下拉筛选（全部状态 / 已绑定 / 待绑定）；列表行内状态标签与搜索关键词「已绑定/待绑定」保留。
- 合集下拉筛选移至搜索输入框左侧，布局为「📂 全部合集 ▾ ｜ 🔍 搜索… ｜ ✕ 清空筛选」。
- Android / Harmony 宝宝端不含后台内容管理筛选栏，无需对应改动；三端现有界面保持一致。

### 2026-12-30 合集页与选集界面重设（三端）
- **分段选集**：三端统一每 10 集分组，Tab 标签按真实集号生成 `1~10`、`11~20`、…、`41~43`（不足 10 集按实际末尾）；合集页默认定位到续播集所在分段，播放页选集弹窗默认定位到当前播放集所在分段；Tab 横向可滑动且无滚动条。
- **合集页重设**：顶栏改为「返回 + 左对齐粗体合集标题 + 集数胶囊」；合集信息卡改为圆角封面 + 统计胶囊（集数/时长）+ 两行可展开简介；「继续观看」独立成蓝色渐变主行动卡（白色播放圆钮 + 进度条）；选集区仅展示当前分段的 10 个数字方块（大号集数 + 「集」字 + ✓/🔒/进度点）。
- 三端共享规则：Web `lib/core.ts`、`android/.../Core.kt`、`harmony/.../Core.ets` 的 `episodeRanges` / `episodeRangeIndex`；Web `app/globals.css` 新增 `.kid-ep-tabs` / `.kid-ep-tab`，`.kid-ep-cell` 改双行排版。
- 涉及文件：Web `app/collection/[id]/page.tsx`、`app/player/[id]/page.tsx`、`app/globals.css`；Android `ui/Screens.kt`、`ui/PlayerScreen.kt`、`data/Core.kt`；Harmony `view/CollectionView.ets`、`view/PlayerView.ets`、`common/Core.ets`；测试 `tests/core.test.mjs`。
- 验证：`npx tsc --noEmit`、生产构建、Android `:app:compileDebugKotlin --offline`、新增「选集分段」单测通过；390×844 浏览器截图确认合集页与播放页选集弹窗的分段 Tab 与 10 集网格切换正常。本次仅源码同步，未重打 APK/HAP 发布包。

### 2026-12-30 合集页上下结构与暖橙配色（三端）
- **信息卡改上下结构**：通栏封面置顶（手机 136 / 大屏 210），统计胶囊与两行可展开简介移至封面下方；竖版封面在通栏容器内采用 contain / Fit 避免裁切头部主体。
- **配色调整**：三端主题令牌新增暖橙 `#B84D14`（白字 5.11:1）、`#E8833A`、`#FFF0E2`、`#FFD9BA`、`#FFF3E6`→`#FFE2C6`；「继续观看」主行动卡改暖橙渐变 + 白色播放圆钮，分段 Tab（合集页与播放页选集弹窗）改暖橙选中 / 浅杏未选中，与晴空蓝选集方块形成层次。
- **分集方块去「集」字**：只保留两位集号并加大字号（Web 23px / Android 23sp / Harmony 22vp）；Web 移除 `.kid-ep-suffix`。
- 涉及文件：Web `app/globals.css`、`app/collection/[id]/page.tsx`、`app/player/[id]/page.tsx`；Android `ui/Theme.kt`、`ui/Screens.kt`、`ui/PlayerScreen.kt`；Harmony `common/Theme.ets`、`view/Adaptive.ets`、`view/CollectionView.ets`、`view/PlayerView.ets`。
- 验证：`npx tsc --noEmit`、生产构建、Android `:app:compileDebugKotlin --offline` 通过；390×844 截图与 DOM 确认上下结构、暖橙配色、无「集」字且分段切换正常。Harmony 无本地编译器，本次仅源码同步，未重打 APK/HAP 发布包。

### 2026-12-30 合集页按宝宝端规范整体重设（覆盖上一版暖橙方案）
- **顶栏**：合集标题改为右对齐（`text-right` / `TextAlign.Right` / `TextAlign.End`），18px 粗体、单行省略；返回按钮保持 48×48。
- **配色回归统一设计令牌**：移除上版暖橙令牌，继续观看主行动卡与分段 Tab 回归晴空蓝 `#2D8AE8` / 深蓝 `#1F6CC9` / 浅蓝 `#E6F2FF` + 奶油白卡片，与首页及播放页一致。
- **宝宝端大触控尺寸**：继续观看卡高 76px（蓝渐变 + 白字 + 48px 白色播放圆钮，与首页 56px 主按钮同色系）；分段 Tab 高 48px、最小宽 84px、16px 字号；选集方块手机 4 列、每格约 80px、圆角 20px、集号 26px 粗体；信息卡通栏封面 132px（大屏 200px）、统计胶囊沿用首页 `.k-tag` 规格、简介 15/16px。
- 三端文件：Web `app/globals.css`、`app/collection/[id]/page.tsx`、`app/player/[id]/page.tsx`；Android `ui/Theme.kt`、`ui/Screens.kt`、`ui/PlayerScreen.kt`；Harmony `common/Theme.ets`、`view/CollectionView.ets`、`view/PlayerView.ets`。
- 验证：`npx tsc --noEmit`、生产构建、Android `:app:compileDebugKotlin --offline` 通过；390×844 截图与 DOM 确认标题右对齐、蓝色配色、Tab 48px、网格 4 列 × 80.5px、整页无溢出。Harmony 无本地编译器，仅源码同步，未重打 APK/HAP 发布包。

### 2026-12-30 合集页合并「继续观看」到信息卡
- 移除独立「继续观看」蓝色卡片及全部文字提示（含「上次看到 / 从头开始看这一集」与进度条），功能合并进信息卡：整张信息卡点击即续播或看第一集，封面右下角以 56px 蓝色圆形 `▶` 图标示意播放。
- Web `app/collection/[id]/page.tsx`：`absolute inset-0` Link 覆盖整卡，内容层 `pointer-events-none`，简介「展开/收起」按钮 `pointer-events-auto` 并 `stopPropagation`。
- Android `ui/Screens.kt`：整卡 `Column` 增加 `.clickable`，封面叠加 56.dp `▶` 圆钮；`ClickableText` 子级消费展开点击。
- Harmony `view/CollectionView.ets`：删除 `ResumeCard()` 与 `resumeLabel/Title/Sub/Pct`，`InfoCard` 根 `Column` 增加 `.onClick`，`Span('展开'/' 收起')` 调 `event.stopPropagation()`，封面叠加 56×56 `▶` 圆钮。
- 验证：`npx tsc --noEmit`、生产构建、Android `:app:compileDebugKotlin --offline` 通过；390×844 截图与 DOM 命中测试确认整卡点击播放、展开按钮不触发跳转。Harmony 仅源码同步，未重打 APK/HAP 发布包。

### 2026-12-30 上次播放回显 + 选集「全部」Tab
- 信息卡封面左下角新增紧凑胶囊「上次播放 第 X 集 · 时长」（无观看记录时不显示），封面底边增加 3px 细进度条；播放图标与整卡点击逻辑不变。
- 三端 WatchProgress 统一新增 `lastPlayedEpisode / lastPlayed`：Web `lib/watch-progress.ts`、Android `data/WatchProgress.kt`、Harmony `common/WatchProgress.ets`。
- 选集 Tab 首位新增「全部」并设为默认（取消进入合集自动跳到续播分段），其后保持 `1~10 / 11~20 …`；Web `app/collection/[id]/page.tsx`、Android `ui/Screens.kt`、Harmony `view/CollectionView.ets` 同步。
- 验证：`npx tsc --noEmit`、生产构建、Android `:app:compileDebugKotlin --offline` 通过；390×844 校验默认「全部」显示 43 集、切 `1~10` 显示 01..10、上次播放胶囊与进度条回显正常。Harmony 仅源码同步，未重打 APK/HAP 发布包。

### 2026-12-30 首页分类选择返回后保留（三端）
- 三端首页分类 chips 不再把选中类别放在页面局部状态，改为本机持久化偏好 `baby.active.cat`（默认 `habit`）：从选中的分类进入合集详情、播放页或结束页后返回首页，仍高亮并展示进入前选中的分类，而不是回到默认「习惯」。
- 实现：Web `lib/watch-progress.ts`（`getActiveCat/setActiveCat`）+ `app/page.tsx`（水合后恢复、切换分类即写入）；Android `data/Prefs.kt` + `BabyViewModel.kt`（`activeCat/selectCat`）+ `ui/Screens.kt`；Harmony `common/Prefs.ets`（`getActiveCat/setActiveCat`）+ `pages/Index.ets`（`@State activeCat`）+ `view/HomeView.ets`（`@Prop activeCat` + `onSelectCat`）。
- 若保存的分类在当前年龄/分区/节奏过滤后已无可见合集，`currentCat` 仍自动回退到首个可见分类，不会出现空态。
- 本次仅源码同步，未重打 APK/HAP 发布包。

### 2026-12-30 合集页选集分段保留与初始定位（三端）
- **分段选择保留**：新增本机偏好 `baby.active.range`（JSON map `{ [collectionId]: 分段索引 }`，`0` = 「全部」），点击选集分段 Tab 即写入；返回合集页时恢复上次手动选中的分段，不再跳回「全部」。
- **初始分段定位**：从未手动选过分段的合集，打开时按「上次播放」对应的续播分集定位到其所在分段（`1~10` / `11~20` …，保证蓝色高亮分集可见）；没有任何观看记录时才落在「全部」并高亮第一集。手动选中优先于自动定位，避免覆盖用户显式选择。
- 实现：Web `lib/watch-progress.ts`（`getActiveRange/setActiveRange`）+ `app/collection/[id]/page.tsx`（水合后恢复）；Android `data/Prefs.kt` + `BabyViewModel.kt`（`activeRangeOf/selectRange`）+ `ui/Screens.kt`；Harmony `common/Prefs.ets`（`getActiveRange/setActiveRange`）+ `pages/Index.ets`（`@State activeRange` + `initialRangeOf`）+ `view/CollectionView.ets`（`@Prop activeRange` + `onSelectRange`）。
- 本次仅源码同步，未重打 APK/HAP 发布包。

### 2026-12-30 横竖屏感应仅限播放页
- 原生端默认固定竖屏，手持重力感应横竖屏仅在播放页生效；离开播放页立即锁回竖屏，首页/合集/设置/结束/首启页不再随手转动。
- Android：`AndroidManifest.xml` 的 `screenOrientation` 由 `sensor` 改为 `portrait`；`MainActivity.kt` 在 `AppRoot` 按 `screen is Screen.Player` 动态切换 `requestedOrientation`（播放页 `SCREEN_ORIENTATION_SENSOR`，其余 `SCREEN_ORIENTATION_PORTRAIT`）。
- HarmonyOS：`module.json5` 的 `orientation` 由 `auto_rotation` 改为 `portrait`；`EntryAbility.ets` 移除启动时的全局 `setPreferredOrientation(AUTO_ROTATION)`；`pages/Index.ets` 的 `setImmersive(enable)` 在进入播放页时设 `AUTO_ROTATION`、其余页面设 `PORTRAIT`，并在 `boot()` 显式固定竖屏。
- Web 端无全局方向感应设置，播放页仍由浏览器全屏 API 决定方向，无需改动。
- 本次仅源码同步，未重打 APK/HAP 发布包。

### 2026-12-30 后台批量导入支持 B 站视频分P展开
- 「合集页链接」模式（以及 HTML/逐行方式下粘贴单条 B 站视频链接）现在支持 `https://www.bilibili.com/video/BV.../`（含 `?vd_source`、`spm_id_from` 等分享参数、av 号及 b23.tv 短链）：通过 B 站视频信息接口读取全部分P列表，展开为逐集 `?p=N` 条目，包含分集标题、原始集号、时长与首帧封面；剧名优先取标题中 `【】` / `《》` 内容。
- 分P链接播放时按 `?p=N` 由现有 B 站解析流程获取对应 cid 的真实视频源，经 `/api/video/<分集ID>` 代理输出，三端均可播放；离线测试通过 `BABY_BILIBILI_API_BASE` 指向模拟上游。
- 涉及文件：`lib/bulk-import.ts`（`isBilibiliHost` / `isBilibiliVideoUrl` / `isExpandablePageUrl` / `durationSec`）、`lib/server/video-source.ts`（`fetchBilibiliView` / `followLinkRedirects` / `BILIBILI_API_BASE`）、`lib/server/collection-import.ts`（`expandBilibiliVideo`）、`lib/server/bulk-import-jobs.ts`（时长兜底）、`app/api/import/bulk/route.ts`、`components/bulk-import.tsx`、测试 `tests/api.test.mjs` 与 `tests/bulk-import.test.mjs`。

### 2026-12-30 B 站资源播放不走跨域内嵌 iframe
- 问题：`player.bilibili.com/player.html` 在第三方域名的 iframe 内加载 `mbplayer.html?bvid=...&ku=0&autoplay=1` 时会向父窗口写 `window.player`，触发 `Uncaught SecurityError: Blocked a frame with origin "https://www.bilibili.com" from accessing a cross-origin frame`，导致播放页无法播放。
- 约定：B 站视频（含历史数据中 `videoKind=embed` 的条目）一律由服务端解析真实直链并经 `/api/video/<分集ID>` 代理输出；客户端不初始启用、也不失败回退到 `player.bilibili.com` 内嵌播放器。直链带 `deadline` 时效签名，临近过期时服务端直接回源重解析并回写 `videoKind=page` / `videoStream`，失败时展示重试提示而非黑屏 iframe。
- 涉及：`lib/playback-source.ts`（`playbackPlan` 对 B 站豁免 embed 与回退）、`lib/server/video-playback.ts`（B 站 embed 豁免 415、签名过期预判、回写 `videoKind=page`）、`lib/server/video-source.ts`（playurl 双参数回退）、Android `ui/PlayerScreen.kt`、Harmony `view/PlayerView.ets`、测试 `tests/playback-source.test.mjs` 与 `tests/api.test.mjs`。

### 2026-12-30 B 站分P解析风控加固与逐行链接元数据补全
- 问题：逐行粘贴 `https://www.bilibili.com/video/BV1gJkHYZEbp/?p=1..59` 导入后，线上 59 条仅 1 条拿到 `videoStream`，其余播放 `/api/video/<id>` 返回 502「暂时无法解析 B 站视频源」，且标题被写成 `?p=1` 等裸文本。
- 根因：云主机出口 IP 无匿名 Cookie 高频请求 `api.bilibili.com` 易触发 `-412` 风控；逐行导入 6 并发下每条重复请求 1 次 view + 1 次 playurl（共 118 次）。
- 方案：服务端访问 B 站首页获取并缓存匿名 `buvid3`/`b_nut`/`b_lsid` 风控 Cookie；B 站 API 单进程串行化 + 120ms 最小间隔，遇 `-412`/`412`/`429` 刷新 Cookie 退避重试一次，playurl 增加第三套参数兜底；同一 BV 的 view 结果缓存 10 分钟；逐行导入多同 BV 分P链接时按一次 view 补全标题/集号/剧名/首帧封面/时长，重新导入同链接还会自动回写历史 `?p=N` 裸标题记录；播放代理 502 时再回源重解析一次并回写。
- 涉及：`lib/server/video-source.ts`、`lib/server/collection-import.ts`（`enrichBilibiliPartItems`）、`app/api/import/bulk/route.ts`、`lib/server/video-playback.ts`、`tests/api.test.mjs`。

### 2026-12-30 央视 / HLS 高清画质优化
- 问题：`https://tv.cctv.cn/.../VIDExWQrtbh20lidtjtB5y2p260110.shtml` 等央视视频播放像素很低（480×270）。根因是 `getHttpVideoInfo.do` 返回的 `hls_url`（网宿新线路）只提供 450kbps / 480×270 单码率，而同一响应的 `manifest.hls_enc2_url` / `hls_h5e_url` / `hls_enc_url` / `hls_audio_url` 均含 450/850/1200/2000 四档（最高 1280×720）；原解析固定优先 `hls_url`，且多码率 master 会被客户端 ABR / capLevelToPlayerSize 从低档起播。
- 方案：`resolveCctv` 改为探测全部候选 master 变体，优先选 1280×720 线路；服务端代理改写 HLS master 时只保留像素面积/带宽最高的一路变体（三端统一从第一帧即最高清，避免 ABR 爬升与发糊，可用 `BABY_HLS_KEEP_ALL_VARIANTS=1` 关闭）；扩展央视备用 CDN 线路正则与主机表以覆盖 enc2/h5e/enc/hlsaudio；历史已导入的低清央视分集（网宿 `main.m3u8` 或 `/450/` 子列表）在播放时自动回源升级并回写 `videoStream`，无需重新导入；Web hls.js 关闭 `capLevelToPlayerSize`。
- 涉及：`lib/server/video-source.ts`（`parseHlsVariantQualities` / `bestHlsMaster` / `selectBestHlsVariant` / `resolveCctv` / `cctvAlternateStreams`）、`lib/server/video-playback.ts`（`isCctvLowQualityStream` 与自动升级）、`components/source-video.tsx`、`tests/api.test.mjs`。

### 2026-12-30 全链路播放源最高画质优化（三端同步）
- 实测三类片源：dqplayer `analysis.php?v=<m3u8>` 清单标 `1080x608/800kbps` 但实际 TS 为 1920×1080；B 站 `BV1gJkHYZEbp` 投稿名「高清 720P」但实际片源上限 960×540；央视 `hls_url` 480×270 而 manifest 含 1280×720。统一策略为「服务端按片源上限取最高档 + 三端播放器从最高码率起播」，不再被错误标签或 ABR 初始爬升拉低清晰度。
- 服务端：`lib/server/video-source.ts` 的 `resolveBilibili` 将 playurl 请求从固定 `qn=64` 提升为 `qn=127` 优先，并按返回 `data.quality` 在多组参数中择优；拿到 `quality>=64` 即结束，避免加重 B 站 `-412` 风控；解析结果 `note` 标注实际清晰度档位（如 720P / 1080P）。`bestHlsMaster` 探测 Referer 由写死央视改为按候选 URL 自身 Origin（央视仍显式传 `https://tv.cctv.cn/`），通用 HLS 线路同样适用。
- 三端播放器：Web `components/source-video.tsx` 在 hls.js `MANIFEST_PARSED` 后对多码率列表设 `nextLevel` 为最高码率档（覆盖直连回退绕过服务端定档的场景），保留 `capLevelToPlayerSize: false`；Android `ui/PlayerScreen.kt` 用 `DefaultTrackSelector` 开启 `setForceHighestSupportedBitrate(true)`，并修正 `useDirect` 时无条件把 MP4 直连也标记为 HLS MIME 的问题；Harmony `view/PlayerView.ets` 与 Web `lib/playback-source.ts`、Android 同步把 `videoUrl` 含 `.m3u8` 纳入 HLS 识别。
- B 站历史已缓存流在签名临近过期或代理 502 时自动回源，按新 `qn=127` 策略刷新并回写；老片源仍回落到自身最高档。
- 涉及：`lib/server/video-source.ts`、`components/source-video.tsx`、`lib/playback-source.ts`、Android `ui/PlayerScreen.kt`、Harmony `view/PlayerView.ets`、`tests/api.test.mjs`、`tests/playback-source.test.mjs`。

### 2026-12-30 央视 HLS 花屏修复：默认回退稳定兼容线路
- 现象：上一轮「最高画质优化」把央视解析改为探测 `manifest` 多线路并选 720p 最高档后，Web / Android / Harmony 三端播放均出现彩色垂直条纹花屏。
- 根因实测：央视 `manifest` 中网宿 `h5e` / `enc` / `enc2` 与腾讯云 `enc`、kcdn 等高清线路的部分片源 H.264 码流损坏（ffmpeg 解码报 `top block unavailable for requested intra mode; error while decoding MB 9 0`），标准播放器（hls.js / ExoPlayer / AVPlayer）统一解出彩条；同一批次的 `hls_url`（腾讯云 `/asp/hls/`，480×270）无论直连还是经服务代理均解码正常。损坏与码率档位无关，h5e 450 档同样花屏。
- 策略：`lib/server/video-source.ts` 的 `resolveCctv` 默认优先探测并使用 `info.hls_url` 稳定兼容线路，仅在该线路不可达时才回退 `bestHlsMaster`；`CCTV_ALT_PREFIXES` 移除已知花屏的网宿 h5e/enc/enc2 与 kcdn 线路，仅保留 `/asp/hls/` 兼容备用。显式设置 `BABY_CCTV_PREFER_HD=1` 可恢复高清择优（用于确认片源正常的其他节目）。
- `lib/server/video-playback.ts` 的历史低清自动升级同样受 `BABY_CCTV_PREFER_HD=1` 控制，默认不把正常可播的腾讯云流升级到会花屏的网宿高清流。
- 三端播放器保持最高码率优先策略（对单变体线路无副作用）；非央视通用 HLS 多档定档与 `selectBestHlsVariant` 保留。
- 验证：`npx tsc --noEmit`、生产构建、全量 **82/82 通过**；真实央视链接经修复版服务解析并浏览器实测 `480×270` 画面正常、无彩条。

### 2026-12-30 三端统一播放系统能力补齐（按方案开发，Web / Android / HarmonyOS 同步）
- 统一播放源清单：`lib/playback-manifest.ts` + `lib/server/playback-manifest.ts` 输出 `PlaybackManifest`（`videoId / title / episode / sources[].qualities[] / defaultQuality / supportsSpeed`），HLS master 解析实际变体并逐档生成签名代理地址；新增 `GET /api/video/manifest/[id]`（60 秒内存缓存）。三端播放器共用同一份清晰度表，auto 档仍走服务端定档。
- 云端家庭共享：`db.ts` 新增 `watch_progress`、`favorites` 表与 `settings.block_external_links`；新增 `GET /api/me/library`（`recent / favorites: string[] / favoriteCollections / progress`）、`POST /api/me/progress`（按 `updatedAt` 合并）、`POST /api/me/favorites`；`bootstrap` 带出 `favorites` 与 `progress`，`gate/evaluate` 返回 `context.blockExternalLinks`。三端本机优先写入，联网后按 `updatedAt` 合并云端，避免跨终端覆盖。
- Web：`app/player/[id]/page.tsx` 接入清单实现清晰度 / 倍速 / 上一集下一集 / 自动连播开关 / 进度云同步；`app/page.tsx` 新增跨分类搜索、最近播放、我的收藏；`app/collection/[id]/page.tsx` 新增收藏按钮；`app/settings/page.tsx` 新增「限制外部链接」开关。
- Android：`Models.kt / BabyApi.kt / Prefs.kt / WatchProgress.kt / BabyViewModel.kt` 同步清单、清晰度、倍速、收藏与外链开关契约；`PlayerScreen.kt` 接入清单与上一集下一集、倍速、云同步；`Screens.kt` 首页搜索 / 最近播放 / 收藏、合集收藏按钮、家长中心外链管控；`MainActivity.kt` 打通跳播放入口。
- HarmonyOS：`Models.ets / Api.ets / Prefs.ets / WatchProgress.ets / Core.ets` 同步契约与外链拦截；`Index.ets` 注入进度同步钩子、合并 bootstrap 收藏与进度、提供收藏切换；`HomeView.ets` 新增搜索 / 最近播放 / 我的收藏；`CollectionView.ets` 新增收藏按钮；`PlayerView.ets` 接入清单（`currentProgressRate` + 变更 src 应用倍速）、清晰度切换保进度、上一集下一集与设置面板；`SettingsView.ets` 新增外链管控开关。
- 家长控制：`blockExternalLinks` 仅阻断第三方平台内嵌页面，B 站等已由服务端解析为原生代理流的分集豁免。
- 验证：`npx tsc --noEmit`、生产构建、Android `:app:compileDebugKotlin --offline`、全量 **85/85 通过**（新增清单 / 云同步 / 收藏 / 外链管控用例）；无头 Edge 实测 Web 首页搜索/最近播放/收藏、合集收藏、家长中心外链开关、播放页清晰度与倍速入口均正常，无运行时异常。

### 2026-12-31 修复视频代理 `failed to pipe response`（HTTP/2 content-length 不匹配）
- 现象：播放代理日志出现 `Error: failed to pipe response`，cause 链为 `TypeError: terminated` → `ResponseContentLengthMismatchError: Response body length does not match content-length header`（undici `ClientHttp2Stream.onError`，`UND_ERR_RES_CONTENT_LENGTH_MISMATCH`，`http2ErrorCode: 2`）。
- 根因：`proxyRemote` 把上游 `fetch` 的 `upstream.body` 直接交给 Next.js 响应管道，并透传上游 `Content-Length`。部分 CDN 在 HTTP/2 下声明的 `content-length` 与实际 body 字节数不符（Range / 边缘转码），undici 严格校验后 terminate fetch，管道随之中断，整条播放请求失败。
- 方案：媒体流数据面新增 `streamViaHttp1`（Node `http`/`https` HTTP/1.1，绕开 undici HTTP/2 严格校验），跟随重定向并沿用 SSRF 校验、Referer / UA / Range 与 `Accept-Encoding: identity`；转 Web ReadableStream 时包容错读取，上游异常断开优雅收尾（交由播放器按 Range 续传），不再把异常抛给 Next.js；响应头不再透传上游 `Content-Length`（chunked 传输），保留 `Content-Range` 与 `Accept-Ranges` 维持 Range 语义。HLS 播放列表仍走原 fetch 分支（完整缓冲后改写）。
- 涉及：`lib/server/video-source.ts`（`streamViaHttp1` / `proxyRemote`）、`tests/api.test.mjs`（新增上游长度声明异常 mock 与无 `Content-Length` 断言）。
- 验证：`npx tsc --noEmit`、生产构建、全量 **85/85 通过**。

### 2026-12-31 最近播放记录上限（Web / Android / HarmonyOS / 云端一致）
- 需求：最近播放需有上限，超出上限移除最旧数据、写入最新数据，仅保留最近几条。
- 契约：三端核心规则新增 `RECENT_PROGRESS_LIMIT = 8`（`lib/core.ts` / `Core.kt` / `Core.ets`），与首页最近播放展示上限一致；Web `lib/watch-progress.ts` 保持同值常量以避免 Node 直接加载 TS 时的路径别名问题。
- 服务端：`lib/server/db.ts` 的 `watch_progress` 在启动迁移与 `mergeWatchProgress` 写入后按 `updated_at DESC, episode_id DESC` 裁剪，仅保留最新 8 条；`bootstrap`、`/api/me/library`、`/api/me/progress` 的 `recent` 输出上限统一为 8 条。
- 三端本机：`baby.watch.progress` 在写入 / 合并云端进度后按 `updatedAt` 淘汰最旧，仅保留 8 条；待上传同步条目同步收敛到 8 条，避免旧记录被重新合并回云端；云端合并时即使无新增也会顺手清理历史超限本机记录。
- 验证：`npx tsc --noEmit`、Android `:app:compileDebugKotlin --offline`、生产构建、全量 **87/87 通过**（新增云端与本机上限、淘汰最旧、重看置顶用例）。

### 2026-12-31 播放控制栏统一图标与「更多」点选列表（三端同步）
- 问题：原生端播放页控制栏使用 Unicode 字符（⏮ ⏸ ▤ ⏭ ⏩ ◷ ⚙），不同字形宽度/视觉大小不一致；竖屏一行排 7 个 48dp 按钮超出屏宽，圆形按钮被压成椭圆。
- 统一规范：
  - 图标：24×24 网格、2px 描边、实心播放三角/暂停条，三端同一套 SVG 视觉规范；Web `components/PlayerIcons.tsx`（新增 `IconMore`）、Android `ui/PlayerIcons.kt`（Canvas 矢量绘制）、Harmony `resources/base/media/player_ic_*.svg`（8 个统一 SVG 资源）。全部禁用 Unicode 字符作图标。
  - 按钮：统一 48×48 圆形容器 + 24×24 图标；横竖屏均只保留 5 个常用按钮，两组分布「上一集 / 播放暂停 / 下一集」与「分集 / 更多」，总宽 ≤ 302dp，竖屏不挤压。
  - 非常用功能合并进「更多」点选列表：自动连播（开关）、清晰度（当前档位 + 展开选择）、播放速度（当前倍速 + 展开选择）、观看时长（单次 / 今日剩余）；Web 端另含全屏切换。打开面板时暂停控制栏自动隐藏计时。
- 涉及：`components/PlayerIcons.tsx`、`app/player/[id]/page.tsx`、Android `ui/PlayerIcons.kt` / `ui/PlayerScreen.kt`、Harmony `view/PlayerView.ets` 与 `resources/base/media/player_ic_*.svg`。

### 2026-12-31 央视花屏坏流自愈与高清合集检索
- 现象：`/player/ep-my78a72q-pb56`（《布鲁伊1》第1集 神奇的木琴）播放花屏；原始链接为 `https://tv.cctv.com/2026/03/27/VIDEHGpvqAVbzO23fh3NtJtm260327.shtml?srcfrom=baidualading&event2=bdtg_pc_hkafjzpq`。
- 根因实测：数据库 `videoStream` 存的是 `https://dhlsbd.v.cntv.cn/asp/enc/hls/main/.../main.m3u8?maxbr=2048`。对 2000kbps 档首片 0.ts 做 ffmpeg 解码，enc / enc_bd / enc2 / h5e 全部报 `top block unavailable for requested intra mode`、`error while decoding MB ...`，首帧纯灰/垂直彩条；而腾讯云 `/asp/hls/850/.../850.m3u8` 解码无错误，实测 640×360 正常画面（1200/2000 档回落到 480×270）。
- 花屏修复：
  - `lib/server/video-source.ts` 新增 `isCctvBrokenStream`，识别 `/asp/(enc|enc2|h5e|hlsaudio)/hls/` 花屏线路；`CCTV_CDN_HOSTS` 补入 `dhlsbd.v.cntv.cn`、`dhls.cntv.lxdns.com`，`CCTV_ALT_PREFIXES` 移除实测无视频流的 `hlsaudio` 备用。
  - 新增轻量 TS H.264 SPS 宽高解析 `h264SpsSize` 与 `bestStableCctvBitrate`：在腾讯云 `/asp/hls/main/` 稳定线路下探测 2000/1200/850 候选档，按首片真实分辨率优先，避免误选回落到低清的档位；`BABY_CCTV_PREFER_HD=1` 时也排除已知坏线路。
  - `lib/server/video-playback.ts` 对历史坏流无条件触发回源重解析并回写 `videoStream`，播放即自愈，无需手工重导。
- 高清合集检索：
  - `lib/bulk-import.ts` 新增 `isCctvHost` / `isCctvCollectionPageUrl`，央视真实 `VIDE...shtml` / `VIDAA...shtml` 页纳入可展开入口（旧短 ID 仍按单集处理）。
  - `lib/server/collection-import.ts` 新增 `expandCctvVideo`：单集页经 `api.cntv.cn/NewVideoset/getVideoAlbumInfoByVideoId` 反查所属专辑（本例得到《布鲁伊》（第一季）专辑页，含 51 集 `jsonData2` 分集清单），解析 `var jsonData1/jsonData2` 中的 title/img/url，提取剧名、集号、短标题、封面并生成逐集央视链接；专辑页链接可直接展开。
  - 「合集页链接」模式、自动展开模式均支持；后台 placeholder / 提示文案同步更新。每集播放时由服务端解析腾讯云稳定最高画质。
- 涉及：`lib/server/video-source.ts`、`lib/server/video-playback.ts`、`lib/bulk-import.ts`、`lib/server/collection-import.ts`、`app/api/import/bulk/route.ts`、`components/bulk-import.tsx`、`tests/api.test.mjs`、`tests/bulk-import.test.mjs`。
- 真实链接实测：`/api/import/expand` 返回《布鲁伊1》全 51 集（第1集 神奇的木琴 → 第51集 爸爸陪我们），封面统一升级 https；`/api/video/resolve` 输出 `https://hls.cntv.lxdns.com/asp/hls/850/0303000a/3/default/d1c381eff616491ba690eff2f6548ac6/850.m3u8`（850kbps / 640×360，ffmpeg 解码无错误）。旧坏流记录在播放 `/api/video/<id>` 时自动回写为此类稳定线路。

### 2026-12-31 后台发布版本号与安装包一致性（在线更新修复）
- 在线更新判定契约：`GET /api/app/version?platform=android|harmony&versionCode=<客户端当前 versionCode>` 返回 `hasUpdate = latest.versionCode > currentVersionCode`。发布记录的 `versionCode` **必须与安装包内的真实 versionCode 一致**；填小会导致所有客户端永远提示「当前已是最新版本」。
- 服务端防护：
  - 新增 `lib/server/app-package.ts`：解析 APK ZIP 内二进制 `AndroidManifest.xml` 的字符串池与 `ResXMLTree_attrExt`，提取真实 `versionCode` / `versionName`（实测 `dist/babyvideo-android-v0.2.21.apk` → 24 / 0.2.21）。
  - `POST /api/admin/app-releases` 上传 APK 时自动以包内真实版本覆盖表单填写值，再做同平台 versionCode 唯一性校验。
  - 新增 `POST /api/admin/app-releases/inspect`（管理员授权，multipart file）：上传前读取包内版本号供后台自动回填。
  - `PATCH/POST /api/admin/app-releases/[id]` 支持直接修正 `versionCode` / `versionName`（含正整数与同平台重复校验），已发布记录无需删除重传即可修正。
- 后台 UI：`components/app-releases.tsx` 选择 APK 后自动读取并回填版本、显示包内版本提示；发布记录操作列新增「修正版本」弹窗，可选择对应 APK 一键读取真实 versionCode 后保存。外链发布无法自动校验，表单提示需手工保持一致。
- 验证：`npx tsc --noEmit`、生产构建、全量 **91/91 通过**（新增真实 APK 版本自动校正、inspect 接口、versionCode 修正与重复拦截用例）。

### 2026-12-31 央视 cdn20.com enc2 坏流自愈（布鲁伊第一集播放失败）
- 现象：线上《布鲁伊》（第一季）第 1 集 `ep-myayoj9z-a90v`（`https://tv.cctv.com/2026/03/27/VIDEHGpvqAVbzO23fh3NtJtm260327.shtml`）后台预览与三端播放均报「视频加载失败」，`/api/video/ep-myayoj9z-a90v` 返回 `502 Upstream error 403`。库中 `videoStream` 为 `https://dhls2.cntv.cdn20.com/asp/enc2/hls/main/0303000a/3/default/d1c381eff616491ba690eff2f6548ac6/main.m3u8?maxbr=2048&contentid=161251027175538`。
- 根因：`isCctvBrokenStream` 旧版只按 `cntv.cn / cntv.com / cctv.cn` 后缀匹配，漏掉以 `cdn20.com` 结尾的 `dhls2.cntv.cdn20.com`，因此这条 `enc2` 坏流没有触发回源重解析；该 CDN 对云主机出口返回 403。
- 修复：`CCTV_STREAM_HOST_SUFFIXES` 扩展覆盖 `cdn20.com / lxdns.com / qcloudcdn.com / kcdnvip.com`；`brokenCctv` 同时检查 `videoStream` 与 `videoUrl`；`direct / hls` 分支代理返回 502 时也回源重解析并回写稳定线路。
- 真实链接实测：`resolvePlaybackStream` 输出 `https://newcntv.qcloudcdn.com/asp/hls/850/0303000a/3/default/d1c381eff616491ba690eff2f6548ac6/850.m3u8`（850kbps / 640×360）。部署最新服务端代码后，播放第一集即自动回写该稳定流，无需手工修改数据库。
- 验证：`npx tsc --noEmit`、生产构建、全量 **92/92 通过**（新增 cdn20 enc2 坏流自愈用例）。

### 2026-12-31 宝宝端 UI 全端统一后的冗余清理与 v0.4.0 发布
- 冗余清理（三端均保持编译通过）：
  - 根目录：删除 `.next-*` 历史验证缓存、`.tmp-edge-profile*`、`tsconfig.tsbuildinfo`、旧交付画布 `根据要求开发交付.miora` 与上一版根目录 APK；`data/`、`dist/` 归档、`prototype/` 设计原型与 `docs/` 保留。
  - Android：`KidV3.kt` 仅保留分类元数据（删除 V3 旧组件与未用色板）；`KidUi.kt` 仅保留家长中心在用的 V2 组件（VBackButton/VCtaButton/VPill/VSmallButton/VSwitch/VChip/VSectionCard）；`Adaptive.kt` 仅保留 CoverImage/coverRatio；`Components.kt` 删除未用 BackButton/Tag/InfoRow；`Theme.kt` 删除无引用令牌；清理 `KidHome.kt` / `PlayerScreen.kt` 中未使用变量。
  - Harmony：`KidV3.ets` 仅保留分类数据与工具；`KidUi.ets` 仅保留设置页在用的 4 个 V2 组件；`Adaptive.ets` 仅保留 CoverTile/coverAspect；删除未引用的 `common/Categories.ets`、8 个旧 `player_ic_*.svg`；`Theme.ets` 仅保留实际使用的令牌；移除 HomeView 未使用的 `onOpenCategories`。
- 验证：Web `npx tsc --noEmit` + 生产构建 + `node --test` **93/93 通过**；Android `:app:testDebugUnitTest` **14/14 通过**；Harmony `assembleHap` **BUILD SUCCESSFUL**。
- 发布：Android v0.4.0（versionCode=26，versionName=0.4.0）`dist/babyvideo-android-v0.4.0.apk`（副本 `BabyVideo-v0.4.0-release.apk`，SHA-256 `4fa1450608b3430b57e279f1b3f4982d8dd92d5d415d32a861b57cba7417f6ce`，apksigner v2 校验通过）。

### 2026-12-31 真机截图反馈 7 项 UI/UX 修复与 v0.4.1 发布
- Android：
  - 合集详情 `KidCollection.kt`：分段下拉触发层由 2000dp 占位 Box 改为 Material `Popup` 浮层（不占布局高度，修分集列表被挤没）。
  - 首页 `KidHome.kt`：今日时长横幅先 `padding(top = 10.dp)` 再 `height(44.dp)`，对齐 Web `.hl-banner`。
  - 家长设置 `KidSettings.kt`：删除「完成，返回宝宝模式」、说明文字与「访问密码」整卡；页头改为眉标「家长中心 · 已解锁」+ 标题 + 说明 + 右侧「返回宝宝端」；宝宝资料卡改只读，「修改生日」跳转滚轮页。
  - 生日滚轮 `Screens.kt` / `MainActivity.kt`：`SetupScreen` 新增 `editing/initialBirthday/onSaved`，新增 `Screen.Birthday` 路由，保存走 `PATCH /api/settings`，失败提示对齐 Web。
  - 分类/收藏 `KidBrowse.kt`：标题胶囊子项改 `.requiredHeight()` 防压扁截断；角标改为相对卡片左上角 `.offset`；宽屏收藏进度条间距对齐 Web。
  - 播放器 `KpUi.kt` / `PlayerScreen.kt`：`KpRoot` 新增 `phoneFullScreen`，手机横屏短边 < 600dp 直接铺满，不再套 1536×1024 缩放舞台。
  - 家长门禁 `KidParentPin.kt`：返回圆钮移到最上层，修全屏滚动内容拦截点击。
- Harmony：同步 `KpUi.ets` / `PlayerView.ets`（`phoneFullScreen`）、`SettingsView.ets`（删区块 + `onOpenBirthday` + 页头）、`SetupView.ets`（`editing` 模式）、`Index.ets`（`birthday` 路由）；图2/图5/图7 核对原实现已对齐 Web。
- 验证：Android `compileDebugKotlin` 通过；Harmony `assembleHap` **BUILD SUCCESSFUL**。
- 发布：Android v0.4.1（versionCode=27，versionName=0.4.1）`dist/babyvideo-android-v0.4.1.apk`（副本 `BabyVideo-v0.4.1-release.apk`，SHA-256 `80aa95ef549225d2b2943cbbe34478f0604e3dc8a2428ac05765298db9b65b57`，apksigner v2 校验通过）。

### 2027-01-01 横屏播放器选集改版、门禁与滚轮修复及 v0.4.2 发布
- 横屏播放页交互（Android `PlayerScreen.kt` + `KidEpisodeSheet.kt` / Harmony `PlayerView.ets`）：紧凑横屏底部改为左侧「上一集 / 播放·暂停 / 下一集」、右侧「选故事」、全宽进度条；选集改为右侧抽屉（上方分集选择下拉 + 下方滚动列表 + 「关　闭」），不再套缩放舞台；面板打开时隐藏顶/底控制栏。
- 家长入口每次进入都必须输入访问密码：Web `app/parent/page.tsx` 加载时检测到已认证先 `logout` 清 cookie 并强制未认证；Android `KidParentPin.kt` 进入门禁先 `vm.logoutParent()`，不再按 `hasParentToken` 自动成功；Harmony `Index.ets` 新增 `openParentGate()` 清 token 后跳转，`ParentPinView.aboutToAppear` 移除自动通过。
- 生日滚轮支持触摸上下滑动选择（保留 ▲/▼ 点击）：Android `Screens.kt` `BirthWheel` 增加 `pointerInput` + `detectVerticalDragGestures`；Harmony `SetupView.ets` `BirthWheel` 增加纵向 `PanGesture`；下滑上一档、上滑下一档，每 30/46（dp/vp）一档。
- 验证：Web `tsc --noEmit` 通过；Android `compileDebugKotlin` 通过；Harmony `assembleHap` **BUILD SUCCESSFUL**。
- 发布：Android v0.4.2（versionCode=28，versionName=0.4.2）`dist/babyvideo-android-v0.4.2.apk`（副本 `BabyVideo-v0.4.2-release.apk`，SHA-256 `ae193b11c120fcb029938ffb3d12b603bd744c4e2d63f54f6b85e6dce3038168`，apksigner v2 校验通过）。

### 2027-01-01 平板横屏适配及 v0.4.3 发布
- 屏幕方向：Android `MainActivity.kt` 以 `smallestScreenWidthDp >= 600` 判定平板，平板所有页面用 `SCREEN_ORIENTATION_SENSOR` 自动旋转（手机非播放页仍锁竖屏）；Harmony `Index.ets` 新增 `isTabletDevice()`，`setImmersive` 对平板非播放页也设 `AUTO_ROTATION`。
- 播放页全屏：Android `KpUi.kt` 的 `KpRoot(phoneFullScreen = true)` 恒为铺满布局（不再进入 1536×1024 缩放舞台）；Harmony `KpUi.ets` 的 `phoneFullScreen` 使 `isCompact()` 恒为 true。
- 平板横屏控制栏与选集抽屉：Android `PlayerScreen.kt` / Harmony `PlayerView.ets` 横屏时底部左侧「上一集 / 播放 / 下一集」、右侧「选故事」，点开右侧抽屉选区（上方分集选择下拉 + 下方滚动列表 + 「关　闭」）。
- 发布：Android v0.4.3（versionCode=29，versionName=0.4.3）`dist/babyvideo-android-v0.4.3.apk`（副本 `BabyVideo-v0.4.3-release.apk`，SHA-256 `923680714b45e2bf07cb423e09d6b1898a2ca241aecf19d0e9c23fffa3cf1078`，apksigner v2 校验通过）。

### 2027-01-01 平板竖向/二级页间距/图标统一修复及 v0.4.4 发布
- 平板二级页面间距：Android `KpPaperPanel` 宽屏分支移除多余的 `padding(top = 138.dp)`，消除顶栏下方空白（分类/合集/收藏/播放错误页共用）。
- 头部图标统一：从 `kp_home_reference.png` 提取品牌标志 `brand-logo.png`（`kid_logo.png`）与横幅星标 `banner-star.png`（`kid_banner_star.png`）；Web `BRAND_SVG` 改为图片、`page.tsx` 横幅改用 `banner-star.png`；Android `KpBrandLogo` / `KidHome.HlBanner`、Harmony `KpBrandLogo` / `HomeView.HlBanner` 同步。
- 平板竖屏选集：Android `KidEpisodeSheet` 与 `PlayerScreen.KpStateSubScreen` 的 `KpRoot` 改为 `phoneFullScreen = true`，选集面板始终为全屏底部抽屉（与手机竖屏一致），不再被套进 1536×1024 缩放外框；Harmony 播放页 `isCompact()` 恒 true，原本即符合。
- 发布：Android v0.4.4（versionCode=30，versionName=0.4.4）`dist/babyvideo-android-v0.4.4.apk`（副本 `BabyVideo-v0.4.4-release.apk`，SHA-256 `663845d21035eb06bea13ebebca5d0a9c51022cd25f7bf0d267043457c4d28f9`，apksigner v2 校验通过）。

### 2027-01-01 生日页品牌头部点击回首页及 v0.4.5 发布
- Web `app/birthday/birthday-view.tsx`：非首次引导（家长中心修改生日）时品牌头部改为 `<Link href="/">` 返回宝宝端首页；首次引导无首页可回保持不可点；`app/kid-proto.css` 的 `.birth-brand` 增加 `cursor:pointer;text-decoration:none;color:inherit`。
- Android `Screens.kt` `SetupScreen` 新增 `onHome: (() -> Unit)?`，紧凑/宽屏品牌头部在非空时可点击；`MainActivity.kt` 的 `Screen.Birthday` 传入 `onHome = { screen = Screen.Home }`。
- Harmony `SetupView.ets` 新增 `homeEnabled` 与 `onHome`，紧凑/宽屏品牌头部可点击；`Index.ets` 的 `birthday` 分支传 `homeEnabled: true` 与 `onHome = () => { this.page = 'home' }`。
- 验证：Web `tsc --noEmit` 通过；Android `compileDebugKotlin` 通过；Harmony `assembleHap` 输出 BUILD SUCCESSFUL。
- 发布：Android v0.4.5（versionCode=31，versionName=0.4.5）`dist/babyvideo-android-v0.4.5.apk`（副本 `BabyVideo-v0.4.5-release.apk`，SHA-256 `bb6eb5bc5f48d1a43399520a39d3466270b15da33c2fce48e3ca63a66ef01132`，apksigner v2 校验通过）。

### 2027-01-01 央视教育频道（edu.cctv.com）合集页展开
- 现象：`https://edu.cctv.com/2024/10/23/VIDEfybrjX8eKHTHtNdxxptZ241023.shtml`（《依娜和恰恰》第1集）导入时「下面的视频合集」无法识别展开。
- 根因：
  - `isCctvHost` 只认 `tv.cctv.com` / `tv.cctv.cn`，`edu.cctv.com` 被当作普通站点走 macCMS 路径，专辑接口返回的 edu 专辑地址也被「专辑地址不属于央视网」拒绝。
  - edu 专辑页（`https://edu.cctv.com/2024/10/22/VIDAQgYwAe7x4VDLkB2lIX5L241022.shtml`）的 `var jsonData1/jsonData2` 为空数组，100 集分集以静态 `<dl id="fpy_ind04"><dd>` 卡片服务端渲染，原 `parseCctvJsonDataEpisodes` 解析不到；页面另有排行榜等推荐位的其他 `VIDE...shtml` 链接。
- 修复：
  - `lib/bulk-import.ts`：`isCctvHost` 扩展为 `cctv.com/cctv.cn/cntv.cn/cntv.com` 及其子域，`edu.cctv.com` 等央视系页面均纳入单集/专辑入口。
  - `lib/server/collection-import.ts`：新增 `parseCctvHtmlEpisodes`，只读 `fpy_ind` 列表容器内的 `<dd>`（title 取 `a[title]`/`.text a` 文本，封面取 `img[lazy]` 并过滤占位 gif），排除列表外推荐位；新增 `parseCctvEpisodesFromHtml`（jsonData 优先、静态列表兜底）；`parseCctvEpisodeTitle` 支持无书名号时用专辑名/首集前缀补出剧名并剥离标题前缀（`依娜和恰恰 第1集 拥抱新的一天` → 剧名 `依娜和恰恰`、标题 `拥抱新的一天`）。
- 验证：真实 edu 专辑页实测解析出 100 集、每集均带高清封面；`npx tsc --noEmit` 通过；新增单元断言与离线集成用例（edu 单集 → 专辑接口 → 静态分集列表 → 3 集，且不含排行榜链接）后，`tests/bulk-import.test.mjs` 20/20、`tests/api.test.mjs` 46/46 全部通过。

### 2027-01-01 安卓/鸿蒙直连回退央视坏流花屏修复及 v0.4.6 发布
- 现象：Web 播放《布鲁伊》（第一季）第 6 集《周末》正常，Android APP 同样分集花屏（灰色噪点画面，进度与时长 6:20 正常）。
- 根因：线上该分集 `videoStream` 为 `https://dhls2.cntv.cdn20.com/asp/enc2/hls/main/.../main.m3u8`（网宿 enc2 坏流）。线上旧服务端 `/api/video/<id>` 对其返回 502（cdn20 拒绝云主机出口 403），三端都走客户端直连回退。Web `lib/playback-source.ts` 的 `playbackPlan().fallbackSrc` 会先经 `cctvClientFallback` 改写为腾讯云 `https://newcntv.qcloudcdn.com/asp/hls/850/.../850.m3u8` 稳定线路；Android `PlayerScreen` 与 Harmony `PlayerView.directStream()` 直接回退原始 `episode.videoStream`（cdn20 enc2 多码率 master，ExoPlayer 强制最高码率取到损坏码流）→ 花屏。
- 修复（三端统一改写规则）：
  - Android：`Core.kt` 新增 `cctvClientFallback()`（与 Web 同逻辑：央视系域名 + `/asp/(enc|enc2|h5e|hlsaudio|hls)/...` 或 cdn20 主机时，`main/.../main.m3u8` → `https://newcntv.qcloudcdn.com/asp/hls/850/<tail>/850.m3u8`，其他情况原样返回）；`PlayerScreen` 的 `onPlayerError` 与直连装载分支改用改写后的地址；`CoreTest` 补单测。
  - Harmony：`PlayerView.ets` 新增 `cctvClientFallback()`，`directStream()` 返回改写后的地址。
  - 说明：本地服务端 `isCctvBrokenStream` 已含 `cdn20.com`（播放 `/api/video/<id>` 时自动回源修复并回写），但线上尚未部署该修复；本次客户端修复使旧服务端下三端也一致可用。
- 验证：`npx tsc --noEmit` 通过；Android `compileDebugKotlin`、`testDebugUnitTest` 通过；Harmony `assembleHap` BUILD SUCCESSFUL；真实 cdn20 链接改写结果与 Web 完全一致且改写目标 850.m3u8 返回 200。
- 发布：Android v0.4.6（versionCode=32，versionName=0.4.6）`dist/babyvideo-android-v0.4.6.apk`（副本 `BabyVideo-v0.4.6-release.apk`，SHA-256 `d6895edc9eebff813791657278e0d0598fdc4d1bef9b51e7ea7f5b782eca7198`，apksigner v2 校验通过）。
