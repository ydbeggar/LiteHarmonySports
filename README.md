# 轻鸿体育（LiteHarmony Sports）

面向 HarmonyOS LiteWearable 手表的体育赛事比分应用：方屏（HUAWEI WATCH FIT 5 Pro，408×480）与圆屏（GT 系列 466×466）双形态适配。

- 应用名：轻鸿体育　包名：`com.liteharmony.sports`　版本：v1.1.0 (1100)
- API 基线：**10**（`compatibleSdkVersion` / `targetSdkVersion` 均为 `4.0.0(10)`，`config.json` `apiVersion` = `40000010`）
- 作者：豚鼠　·　非商用，数据来自腾讯体育与 ESPN 公开接口

## 简介

| 页面 | 能做什么 |
| --- | --- |
| 首页（推送） | 「关注动态」优先展示已关注赛事与主队正在/即将进行的比赛；下方「今日赛事」混排足球、篮球、网球、赛车、橄榄球；有直播时每 60 秒自动刷新、无直播时 180 秒刷新（单轮总预算 15 秒），比分变化时自绘「比分提醒」横幅；四宫格进入赛程分类，齿轮进入设置 |
| 赛程（分类） | 顶部 6 个胶囊：全部 / 足球 / 篮球 / 网球 / 赛车 / 橄榄；按日期分组的赛事卡片（联赛、时间、状态、比分、队名/对阵）；单轮抓取总预算 20 秒，切换分类/日期自动取消旧请求 |
| 赛事详情 | 三页垂直滑动：**概况**（大比分、队徽/选手、关注按钮、开赛时间、场地）→ **数据**（分节比分与技术统计；网球为盘分，F1 为正赛成绩与比赛周末）→ **事件/阵容**（足球事件时间线 + 首发阵容，篮球主要球员数据，网球逐盘，F1 排位与练习赛） |
| 我的关注 | 「关注的主队」（上限 12）与「关注的赛事」（上限 10），可单个「取消」；从赛事详情页添加/移除 |
| 设置 | 比分提醒开关、屏幕常亮开关、版本号、作者、数据来源与免责声明 |

关注的主队 / 赛事与详情页交接从 v1.0.1 起改存 `@system.file` 小文件（`sp/tm.txt`、`sp/ev0.txt`/`sp/ev1.txt`、`sp/dt.txt`，单文件 ≤3,900 B），设置与最近分类仍存 `@system.storage`（`sp_set_v1` / `sp_tab_v1`）；重启后保留。

## v1.1.0 更新（API 10 + 低 fetch 性能优化）

- **API 基线 12 → 10**：`build-profile` 兼容/目标 `4.0.0(10)`，`config.json` `apiVersion` `40000010`；全部使用 API 10 之前已有的 `@system.*` 基础模块，页面仍为纯 ES5。
- **腾讯赛程单日查询**：`matchUnion/list` 的 `today/startTime/endTime` 全部传当天日期，只拉当日数据（实测 NBA 今日 32.6KB → 1.2KB，繁忙日 26KB → 20KB，空日约 126B）。
- **单请求限时**：腾讯赛程请求最多 8 秒；详情技术统计 12 秒 → 10 秒。
- **单轮总预算**：首页 15 秒、分类页 20 秒；剩余不足 1.5 秒就收尾并保留已到数据，按「部分来源失败」展示，旧回调按世代号忽略。
- **取消旧请求**：分类页切换分类/日期先取消上一轮请求，弱网下新数据不被旧请求排队阻塞。
- **自适应轮询**：首页有直播 60 秒、无直播 180 秒（原固定 60 秒），单 `setTimeout` 链；有直播时仍会触发比分提醒。
- **ESPN 数据源保持 v1.0.1 原样**：受 Jerry 快照 65,528B 堆上限约束，`index/games` 页无法再容纳 ESPN 超时透传改动；其慢请求由页面总预算兜底。
- 详见 `docs/v1.1.0.md`。

## 界面截图

截图均在无头模拟器中由最终未签名 HAP 抓取（未改动交付包；v1.1.0 复核首页/赛程/详情/设置 7 张，设置页版本为 v1.1.0 (1100)）。

| FIT 5 Pro（408×480） | 圆屏 GT（466×466） |
| --- | --- |
| ![首页](docs/images/fit-01-home.jpg) | ![首页-圆屏](docs/images/round-01-home.jpg) |
| ![赛程](docs/images/fit-02-games.jpg) | ![赛程-圆屏](docs/images/round-02-games.jpg) |
| ![详情-概况](docs/images/fit-03-detail-overview.jpg) | ![详情-概况-圆屏](docs/images/round-03-detail-overview.jpg) |
| ![详情-技术统计](docs/images/fit-04-detail-stats.jpg) | ![详情-技术统计-圆屏](docs/images/round-04-detail-stats.jpg) |
| ![详情-球员](docs/images/fit-05-detail-players.jpg) | ![详情-网球-圆屏](docs/images/round-07-detail-tennis.jpg) |
| ![详情-足球](docs/images/fit-06-detail-football.jpg) | ![详情-F1-圆屏](docs/images/round-08-detail-f1.jpg) |
| ![详情-网球](docs/images/fit-07-detail-tennis.jpg) | ![我的关注-圆屏](docs/images/round-09-follows.jpg) |
| ![详情-F1](docs/images/fit-08-detail-f1.jpg) | ![设置-圆屏](docs/images/round-10-settings.jpg) |
| ![我的关注](docs/images/fit-09-follows.jpg) | ![首页空态-圆屏](docs/images/round-11-home-empty.jpg) |
| ![设置](docs/images/fit-10-settings.jpg) | |
| ![首页空态](docs/images/fit-11-home-empty.jpg) | ![首页空态-圆屏](docs/images/round-11-home-empty.jpg) |

完整 22 张（FIT 11 + 圆屏 11，v1.0.0）见 `交付-轻鸿体育-v1.0.0/screenshots/`；v1.0.1 复核截图 10 张见 `交付-轻鸿体育-v1.0.1/screenshots/`；v1.1.0 复核截图 7 张（首页/赛程/详情/设置，双形态）见 `交付-轻鸿体育-v1.1.0/screenshots/`。

## 覆盖的运动与联赛

| 运动 | 数据源与范围 |
| --- | --- |
| 足球 | 腾讯体育：英超（8）、西甲（23）、意甲（21）、德甲（22）、法甲（24）；还有欧冠/中超等腾讯 `matchUnion` 返回的其他赛事 |
| 篮球 | 腾讯体育：NBA（100000）、CBA（100008） |
| 橄榄球 | 腾讯体育：NFL（100005） |
| 网球 | ESPN：ATP（`tennis/atp` scoreboard） |
| 赛车 | ESPN：F1（`racing/f1` scoreboard） |

- 腾讯体育：`https://matchweb.sports.qq.com/matchUnion/list`（赛程）与 `https://matchweb.sports.qq.com/kbs/matchStat`（技术统计），请求需带 `Referer: https://sports.qq.com/`。
- ESPN：`https://site.api.espn.com/apis/site/v2/sports/` 下的 `tennis/atp`、`racing/f1`。

## 工程结构

```
LiteHarmonySports/
├─ AppScope/app.json5                 包名 com.liteharmony.sports / 1.1.0 (1100)
├─ entry/src/main/
│  ├─ config.json                     distroFilter: rect+circle, 408*480+466*466
│  └─ js/MainAbility/
│     ├─ app.js
│     ├─ common/                      公共模块（ES5、零正则）
│     │  ├─ layout.js                 形态判定 + FIT/圆屏几何缓存（globalThis + 600ms 兜底）
│     │  ├─ ctrl_home/games/detail/follows/settings.js   五个页面控制器
│     │  ├─ home_view / filter_view / view / detail_view 视图模型
│     │  ├─ fmt.js / fmt_detail.js    赛事格式化
│     │  ├─ sports_qq / sports_espn / sports_feed / sports_stat.js  数据源与门面
│     │  ├─ net.js                    封装 @system.fetch（3xx 跟随/超时/序号防串）
│     │  ├─ fsq.js                    @system.file 小文件串行队列（v1.0.1 新增，sp/ 目录）
│     │  ├─ store.js / store_home / store_games / store_detail.js   本地存储（主队/赛事/详情交接走 fsq，设置/分类走 storage）
│     │  ├─ crown.js                  表冠/列表焦点
│     │  ├─ screen.js                 屏幕常亮
│     │  ├─ nav.js / gesture.js       路由与手势
│     │  └─ ic_*.png / shader*.png    图标与渐隐遮罩
│     └─ pages/                       index / games / detail / follows / settings
│                                     （方屏）及 *_r 圆屏共 10 个页面
├─ tools/
│  ├─ build.cmd / build.ps1           一键：smoke → hvigor release → 校验/打包
│  ├─ smoke.js                        639 项断言（Node 跑，含 storage 128B 限制、@system.file mock、低 fetch 预算与 API10 断言）
│  ├─ check-lite-compat.js            正则/箭头函数/模板串/let 等 Lite 兼容扫描
│  ├─ pack-app.ps1 / verify-build.ps1  BIN-only 打包与产物校验
│  ├─ capture-frame.js                无头模拟器抓帧
│  └─ fixtures/                       真实接口样本（腾讯/ESPN）
├─ docs/                              设计规格、开发记录、安装说明
└─ frames/ + 应用图标.png             应用图标（1024 圆形预裁切）
```

## 构建与验证

环境：DevEco Studio 26.0.1.450 / SDK 26.0.1.130 / hvigor 6.26.22。

```powershell
tools\build.cmd
```

全流程依次执行：`smoke.js`（639/639）→ `hvigor assembleHap`（release）→ 校验 10 页 JS < 48KB 且 10/10 页 `.bc` 生成成功 → `pack-app.ps1`（BIN-only）→ `verify-build.ps1`。产物在 `dist/unsigned/`：

| 文件 | 大小 | SHA256 |
| --- | --- | --- |
| 轻鸿体育-v1.1.0-unsigned-final.hap | 173,301 B | `7B35BEF24F01A61661E9EDDBD4867FF11F3DEE76B8680950A58BB353ACD4D3BD` |
| 轻鸿体育-v1.1.0-unsigned-final.app | 148,963 B | `AA55D11E2FBA0915A9DF60D24C6E8B49DC24BDB4F12F82A7BB2E17B51F8F84D1` |

未签名包需自行签名后安装（见 `docs/install.md`）。

## 文档

- `使用说明.txt` — 用户手册
- `docs/design-spec.md` — 界面设计规格（FIT 408×480 与圆屏 466×466 几何、颜色、文字令牌）
- `docs/v1.0.0.md` — v1.0.0 开发记录（数据源、实现要点、测试与已知问题）
- `docs/v1.0.1.md` — v1.0.1 开发记录（详情页空态根因与 `@system.file` 存储方案、首页放大尺寸、构建验证）
- `docs/v1.1.0.md` — v1.1.0 开发记录（API 10 基线、单日查询/预算/取消旧请求/自适应轮询、验证与产物）
- `docs/install.md` — 签名与安装说明

## 作者与声明

作者：豚鼠。本项目非商用。赛事数据来自腾讯体育与 ESPN 公开接口，比分与赛程可能有延迟，仅供参考，不构成任何投注或决策建议。