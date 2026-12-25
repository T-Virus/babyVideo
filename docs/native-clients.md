# 原生双端接入说明（Android / HarmonyOS）

本仓库在原有 Next.js 儿童端 + 管理后台 + SQLite 服务端之上，新增两套原生客户端骨架，共用同一套 REST 契约与核心规则：

| 目录 | 技术栈 | 状态 |
|---|---|---|
| `android/` | Kotlin 1.9.24 + Jetpack Compose + Media3 ExoPlayer + Coil | 已在本机用 Gradle 8.9 / AGP 8.7.3 / JDK 20 / Android SDK 35 构建出 Debug APK，并通过 9 项 JVM 单元测试 |
| `harmony/` | ArkTS + ArkUI（Stage 模型，compatibleSdkVersion 5.0.0(12)） | 工程骨架完整，需在 DevEco Studio 中同步依赖与签名后编译（本机无 hvigor/ohpm 工具链，未做编译验证） |

## 1. 启动服务端

```bash
npm install
npm run build
npm run start        # http://localhost:3000
```

- 数据库与上传文件位于 `data/`（已 gitignore），首次启动自动建表并写入 14 个合集 / 33 个分集演示数据。
- 管理后台 `/admin` 上传的封面与视频，通过 `/api/media/...` 提供给原生端播放。

## 2. 接口契约（双端与 Web 共用）

统一响应：`{ "ok": true, "data": ... }` 或 `{ "ok": false, "error": "中文错误信息" }`。
统一请求头：`X-Device-Id: <设备号>`，用于隔离每个设备的家长设置与每日用量。

| 接口 | 方法 | 请求体 / 参数 | 返回 |
|---|---|---|---|
| `/api/bootstrap` | GET | — | `collections`、`episodes`、`settings`（含 `age`、`zone`、`dailyLimitSec`、`onceLimitSec`、`dailyUsedSec`、`dailyLocked`、`remainDailySec`、`dayKey`） |
| `/api/gate/evaluate` | POST | `{ episodeId, sessionUsedSec, dayKey? }` | `{ result: Allow \| NotVisible \| DailyLock \| OnceLimit, context: { ...limits, remainDailySec, remainOnceSec } }` |
| `/api/usage` | GET / POST | POST `{ sec, dayKey? }`（`sec` 0~3600） | `{ usedSec, dailyLimitSec, dailyLocked, remainDailySec }`，服务端按当日上限封顶 |
| `/api/settings` | GET / PATCH / **POST** | `{ birthday?, dailyLimitMin?, onceLimitMin?, paceOnly?, resetLimits? }` | 完整 `settings` |
| `/api/collections`、`/api/episodes` | GET / POST / PATCH / DELETE | 管理端使用 | 合集 / 分集 CRUD |
| `/api/upload` | POST | multipart：`kind=cover\|video`、`file` | `{ url, name, size, kind, durationSec? }` |
| `/api/media/[...path]` | GET | 支持 `Range`（206） | 封面 / 视频流 |
| `/api/reset-demo` | POST | — | 恢复演示数据 |

### 原生端兼容约定

- **`/api/settings` 同时提供 `POST` 别名**：Android `HttpURLConnection` 不支持 `PATCH`，鸿蒙 `http.RequestMethod` 也不含 `PATCH`；原生端统一用 `POST /api/settings`，与 `PATCH` 行为完全一致。
- **时间以服务端为准**：请求可带 `dayKey`（`YYYY-MM-DD`），跨零点后客户端不再携带旧日键，由服务端按当天记账；原生端回到前台时若本地日期与 `settings.dayKey` 不一致会重新 `bootstrap`。
- **闸门是唯一权威**：两端起播前必须调用 `/api/gate/evaluate`；本地 `Core` 规则只用于首页/合集页的展示过滤，不参与最终放行。
- **演示数据兼容**：`file` 以 `/api/media/` 或 `http(s)://` 开头时走真实播放器；`/data/baby/...` 等演示路径走封面动效模拟播放（与 Web 端逻辑一致）。

## 3. Android 工程（`android/`）

### 目录

```
android/
  settings.gradle.kts / build.gradle.kts / gradle.properties
  app/build.gradle.kts
  app/src/main/java/com/babyvideo/app/
    MainActivity.kt            导航（Home / Collection / Player / Settings / End）+ 返回栈
    BabyViewModel.kt           启动加载、闸门、用量串行上报、设置保存
    data/Models.kt             接口数据模型与 JSON 解析
    data/BabyApi.kt            HttpURLConnection 客户端（X-Device-Id）
    data/Core.kt               服务端 lib/core.ts 的规则镜像
    data/Prefs.kt              服务端地址（默认 http://10.0.2.2:3000）与设备号
    data/Categories.kt         分类定义
    ui/Theme.kt / Components.kt
    ui/Screens.kt              Setup / Home / Collection / Settings / End
    ui/PlayerScreen.kt         闸门 → ExoPlayer 真实播放 / 模拟播放 → 计时与结束页
  app/src/test/java/.../CoreTest.kt
```

### 已实现能力

- 首次启动填写服务端地址与宝宝生日；地址不可达时回退到该引导页并回滚地址。
- 首页：年龄 / 分区徽标、今日进度条、分类 chips、合集宫格（封面图或渐变动效+emoji、分集数、已绑定数），锁定时整页置灰并跳结束页。
- 合集详情：封面、简介、标签、分集列表（未绑定 / 不可看状态）。
- 播放页：`/api/gate/evaluate` 判定（检查中 / 失败重试 / 不可见 / 每日锁 / 单次锁）；真实视频用 Media3 `ExoPlayer`（自动起播、缓冲、失败重试、切后台暂停、屏幕常亮）；演示数据模拟播放；按 `currentTime` 真实推进计时（暂停 / 缓冲 / 跳转不计），退出时结算尾数；到点 / 播完跳结束页。
- 设置页：生日、每日时长（5~60 分）、单次时长（按分区上限过滤）、只看慢节奏、服务端地址切换。
- 用量上报经 `Mutex` 串行化，响应以「服务端回执 + 仍在队列中的本地增量」校正，防止并发乱序回退。

### 构建

```bash
cd android
# 需设置 JAVA_HOME（JDK 17+）与 ANDROID_HOME（Android SDK，已装 platform 35）
gradle :app:testDebugUnitTest :app:assembleDebug
# 产物：app/build/outputs/apk/debug/app-debug.apk
```

### 运行

- 模拟器：保持默认 `http://10.0.2.2:3000`（指向宿主机服务端）。
- 真机：手机与电脑同一局域网，服务端地址填 `http://<电脑局域网 IP>:3000`；Manifest 已开启 `usesCleartextTraffic` 以便局域网 HTTP 调试。
- 设备号自动生成并存于 SharedPreferences（`baby.device.id`），与 Web 端设备互相隔离设置与用量。

## 4. HarmonyOS 工程（`harmony/`）

### 目录

```
harmony/
  AppScope/app.json5                       bundleName=com.babyvideo.harmony
  build-profile.json5 / hvigorfile.ts / oh-package.json5
  entry/src/main/module.json5              INTERNET 权限、EntryAbility
  entry/src/main/ets/
    entryability/EntryAbility.ets
    common/Models.ets                      与接口一致的数据模型
    common/Core.ets                        规则镜像（年龄/分区/钳制/可见性/可播判定）
    common/Api.ets                         http 客户端（POST 别名、X-Device-Id）
    common/Prefs.ets                       preferences 保存地址与设备号
    common/Categories.ets
    pages/Index.ets                        单页容器：启动 / 页面切换 / 用量队列 / 设置
    view/SetupView.ets / HomeView.ets / CollectionView.ets
    view/PlayerView.ets                    闸门 → Video 组件 / 模拟播放 → 计时与结束页
    view/SettingsView.ets / EndView.ets
```

### 使用

1. 用 DevEco Studio（5.0 及以上，API 12）打开 `harmony/`，等待 hvigor 同步与 ohpm 依赖安装，按提示配置自动签名。
2. 修改服务端地址：应用内「设置 → 服务端地址」，或首次启动时在引导页填写（默认 `http://10.0.2.2:3000`，真机填电脑局域网 IP）。
3. 运行到模拟器 / 真机。

### 说明与待办

- 真实播放使用 ArkUI 内置 `Video` 组件，通过 `onUpdate` 的时间回调做增量计时；播放完成、错误重试、单次 / 每日到点跳结束页与 Android 对齐。
- 当前为骨架实现，未在 DevEco 中编译验证；如 `Video` 的 `onUpdate` 事件名 / 负载与目标 API 版本有差异，仅需调整 `PlayerView.ets` 中 `Stage()` 的 `onUpdate` 回调及 `VideoTimeEvent` 定义。
- 尚未实现：屏幕常亮、后台自动暂停、完整横竖屏全屏切换，可参照 Android 端逐项补齐。
