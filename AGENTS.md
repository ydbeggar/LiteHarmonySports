# AGENTS.md — 轻鸿体育（LiteHarmonySports）

HarmonyOS LiteWearable 手表应用：体育赛事比分（方屏 FIT 5 Pro 408×480 + 圆屏 GT 466×466），包名 `com.liteharmony.sports`，v1.1.0 (1100)，**API 基线 10**（build-profile `4.0.0(10)` / `config.json apiVersion 40000010`）。作者：豚鼠。GitHub 公开仓库：https://github.com/ydbeggar/LiteHarmonySports 。

## 常用命令

```powershell
tools\build.cmd        # 全流程：smoke(639) → hvigor release assembleHap → 10 页 JS<48KB + 10/10 .bc 校验 → pack-app → verify-build
node tools\smoke.js    # 只跑 Node 冒烟（先由 deveco-env.ps1 提供 node：C:\Program Files\Huawei\DevEco Studio\tools\node\node.exe）
```

- 工程目录必须是 ASCII 路径（当前 `C:\Users\Administrator\Documents\DevEcoStudioProjects\LiteHarmonySports`），中文路径 hvigor 会报 `00306003`。
- `.cmd` 必须纯 ASCII（中文注释会让 cmd.exe 解析挂起）；`.ps1` 含中文须存为 UTF-8 **带 BOM**（Windows PowerShell 5.1 需要）。
- 产物在 `dist/unsigned/轻鸿体育-v1.1.0-unsigned-final.{hap,app}`；每次改源码后必须重跑 `tools\build.cmd` 并确认 **10/10 页 .bc 转换成功** 与 verify 通过。

## 关键约束（踩过的坑）

1. **Lite JS 引擎不支持正则字面量**（`/^\s+/` 之类会让整页 `Eval JS file failed` 黑屏）。全部 `common/*.js` 与页面 JS 必须纯 ES5：无正则字面量、无箭头函数、无模板字符串、无 `let/const/class`、无 Promise/async。`tools\check-lite-compat.js` 已接入 smoke 与 verify-build 自动扫描；如必须做字符串处理，用 `indexOf/substring/charCodeAt` 手写。
2. **源码 UTF-8 无 BOM**（JS 可含中文字符串常量，如联赛名/中文文案）；落屏字体只有 `SourceHanSansSC-Regular`，中文/数字/常见拉丁字符正常，避免 emoji 与生僻符号（会缺字或占位）；圆屏文案更短，避免超宽截断。
3. **单页 minified JS 必须 < 48KB（49,152 B）**，否则 hvigor 报错或 `.bc` 不生成。当前页：`detail` 48,138 B / `detail_r` 48,141（最紧，余量约 1 KB），`index` 47,315 / `index_r` 47,321，`games` 46,218 / `games_r` 46,225，`follows` 33,111 / `follows_r` 33,114，`settings` 18,784 / `settings_r` 18,792。为了控体积，首页/分类/详情视图拆成 `home_view.js` / `filter_view.js` / `detail_view.js` 三份独立视图模型，不要合并。改完必看构建日志里每页字节数；新增模块或文案后若某页 `.bc` OOM，按 `docs/v1.0.1.md` §5 与 `docs/v1.1.0.md` §3「未采用的方案」处理。
4. **jerry-snapshot 字节码预算很窄**：`SDK\default\openharmony\js\build-tools\ace-loader\bin\jerry-snapshot.exe` 堆固定 65,528 B，byte code 池约 32,256 B，单页 JS ~48KB 时 bytecode ≈ 31.8–32.2KB 处于临界。**任何微小的合法代码增删（甚至删几字节）都可能让某一页 `.bc` 转换 `ERR_OUT_OF_MEMORY` 失败**。v1.1.0 实测：只要 `sports_espn.js` 有任何新增（即使别名/超时参数）且被 `index/games` 引入，这两页 `.bc` 就会 OOM；当前 `sports_espn.js` 保持 v1.0.1 原样。不要为了几字节做「无害瘦身」；若一页失败，先看总页 JS 大小，再决定精简对象，并在同一轮内确认 10/10 通过。
5. **正式包是 BIN-only**（`pack-app.ps1` 默认去掉原始 `.png` 和 `.bc`，只留 `*.png.bin` 与 `.js`）。这是为避开 Lite 安装器对 `.bc` 的兼容问题，运行时自动回退解析同名 `.js`。校验以 verify-build.ps1 为准（10 页齐全、0 PNG、无 .bc、JS<48KB、Lite 兼容）。
6. **列表/表冠**：`list.rotation({focus:true})` 是唯一表冠焦点接口（Lite 不派发表冠 key 事件），`crown.js` 先全部 `focus:false` 再给唯一活跃 list `focus:true`。注意：在 `applyLater` 里**同步**对刚 `setData` 的 list 调 `rotation` 在无头模拟器圆屏首页冷启动约 3/10 次会出现异步 `TypeError: Argument cannot be converted to an object.`（无可见影响，截图与数据正常；见 `docs/v1.0.0.md` 已知问题）。曾尝试改为只靠定时器延后聚焦：异常消失，但页字节变化触发上述 `.bc` 预算翻转，故未合入；真机验证前不要动 `crown.js`。
7. **`@system.storage` 单值必须 < 128 字节**（真机超限**静默写失败**，总条目 ≤50）→ 所有大 JSON（关注主队/关注赛事/详情交接）必须走 `common/fsq.js`（`@system.file` 小文件队列：`sp/tm.txt`、`sp/ev0.txt`+`sp/ev1.txt` 各 ≤3,900 B、`sp/dt.txt`；readText 上限 4096 B，写前 mkdir，16ms 间隔，守卫定时器 2s/2.5s/0.8s）。仅 `sp_set_v1`（设置）与 `sp_tab_v1`（分类）这类小值留在 storage；`store.js` 的 get 有 600ms 兜底，但不要依赖 storage 存大对象。smoke 的 storage mock 已模拟 128 B 限制、`@system.file` mock 同步回调。
8. **网络（v1.1.0 低 fetch 优化）**：`net.js` 用 `@system.fetch`，全局同一时刻只保留一个请求（`sequence` 取消旧回调），支持调用方传 timeout；手动跟随 3xx（≤2 跳），HTTP≥400 返回 `http-<code>`。腾讯体育接口必须带 `Referer: https://sports.qq.com/`。腾讯赛程 `urlQQList` 为**单日查询**（`today/startTime/endTime=dateKey`，已去掉 prev/next 三日窗口，实测省 60%~96% 流量）；`fetchQQList` 超时上限 8s；技术统计 `matchStat` 超时 10s；首页单轮预算 15s、分类页单轮预算 20s（剩余 <1.5s 收尾并把剩余源记为失败，已到数据保留显示）；分类页 `reload()` 先 `Net.cancel()` 取消旧请求；首页自适应轮询（有 live 60s，否则 180s，单 `setTimeout` 链）。`sports_espn.js` 保持原样（14s 超时，受 `.bc` 预算限制），由页面总预算兜底。
9. **输入法相关**（本应用无 input 控件，仅备忘）：Lite 下 input 不能放首帧 false 的分支、不能 `value="{{绑定}}"`。
10. **形态判定**：`layout.js` 以 `@system.device.getInfo` 的 `screenShape`/宽高判定，宽=高优先判圆屏；结果缓存 `globalThis.__spLayoutProfile`，600ms 兜底 FIT，晚到真实信息若不同会再次通知。页面用 `<stack if="{{ready}}">` 等几何就绪再渲染（根节点直接 `if` 不触发重渲染）。
11. 模拟器无头运行 DOM/JS 上限 512KB 堆（`-hs 524288`）；详情页数据必须用紧凑结构（`PK` 字符串按需解析），不要把大 JSON 直接塞进 setData。
12. Git 仓库已建立并推送 GitHub 公开仓库 `https://github.com/ydbeggar/LiteHarmonySports`（本地 `main`，tag `v1.0.1`、`v1.1.0`）；`.gitignore` 已列 `build-profile.json5`、`.sign/`、`dist/`、`.cache/`、`.hvigor/`、`entry/build/` 等，不提交本机签名/构建配置与产物。

## 模块与数据

- 10 个页面 = 5 个逻辑页 × 双形态：`index`/`index_r`（推送首页）、`games`/`games_r`（分类赛程）、`detail`/`detail_r`（三页详情 swiper）、`follows`/`follows_r`（我的关注）、`settings`/`settings_r`（设置）。
- 控制器 `ctrl_home/games/detail/follows/settings.js` 由对应页 `*.js` 调 `Ctrl.create(page)`；视图模型 `home_view.js`（首页卡片/关注动态/提醒）、`filter_view.js`（分类胶囊+日期分组）、`view.js`（首页共用小件）、`detail_view.js`（详情三页）。格式化 `fmt.js` / `fmt_detail.js`。
- 数据源：`sports_qq.js`（腾讯 `matchUnion/list` 单日查询 + 常量 SOURCES/TABS；cid：英超 8 西甲 23 意甲 21 德甲 22 法甲 24 NBA 100000 CBA 100008 NFL 100005，ESP 的 atp/f1 也登记在 SOURCES 便于统一取名）、`sports_espn.js`（ESPN `tennis/atp`、`racing/f1` scoreboard，日期参数 `?dates=YYYYMMDD`，当日为空时回退无日期 scoreboard 并带近期回顾；大奖赛/赛事中文名表；v1.1.0 保持原样）、`sports_feed.js`（首页/分类门面，按源抓取并透传剩余超时预算）、`sports_stat.js`（腾讯 `kbs/matchStat?mid=…&from=sportsh5`，超时 10s：分节比分、技术统计、事件、首发阵容、球员数据；网球逐盘与 F1 正赛/排位/练习赛数据随事件下发，无需二次请求）。
- 分类胶囊：全部 / 足球 / 篮球 / 网球 / 赛车 / 橄榄（`TABS`）。首页混排「今日赛事」，关注动态优先。
- 存储：文件 `sp/tm.txt`（主队 JSON，上限 12）、`sp/ev0.txt`+`sp/ev1.txt`（关注赛事 JSON，按场次整条装入各 ≤3900B，上限 10；F1 单场约 2.1KB → 约 2 场）、`sp/dt.txt`（详情交接单场 JSON ≤3900B）；storage `sp_set_v1`（设置：比分提醒/常亮）、`sp_tab_v1`（最近分类）。v1.0.0 旧键 `sp_teams_v1/sp_events_v1/sp_detail_v1` 已废弃不迁移。`store_home/store_games/store_detail.js` 为对应页适配。
- 其他：`nav.js`（`router.replace` 封装，圆屏/方屏目标页后缀 `_r`）、`gesture.js`（上下滑切页/返回）、`screen.js`（`@system.brightness.setKeepScreenOn`）、`crown.js`（列表表冠焦点）。
- 刷新节奏：首页前台自适应轮询——本轮有 `live` 赛事 60s，否则 180s（v1.1.0 起，原固定 60s），单轮抓取总预算 15s；仅比分变化时触发自绘「比分提醒」横幅（受设置开关控制）；分类页切换分类/日期自动取消旧请求、单轮预算 20s；详情页腾讯赛事进入后请求一次 `matchStat`（超时 10s），网球/F1 直接用交接数据。

## 文档与交付

- 工程文档：`README.md`、`使用说明.txt`、`docs/design-spec.md`（设计规格 v1.1.0）、`docs/v1.0.0.md`、`docs/v1.0.1.md`、`docs/v1.1.0.md`（开发记录）、`docs/install.md`、`docs/images/`（20 张截图，v1.1.0 更新其中 7 张）。
- 交付目录：`C:\Users\Administrator\Documents\轻鸿蒙开发\交付-轻鸿体育-v1.1.0\`（`.app/.hap`、源码 zip、`应用图标.png`、使用说明、design-spec、`v1.1.0-开发记录.md`、`校验信息.txt`、`screenshots/` 7 张）；旧版保留在 `交付-轻鸿体育-v1.0.0\`、`交付-轻鸿体育-v1.0.1\`。
- 桌面：`轻鸿体育-v1.1.0-unsigned-final.app` / `.hap`（旧版保留）、`轻鸿体育-应用图标.png`。
- 图标源：`frames/app_icon_1024.png`（蓝色圆形底 + 白色奖杯 + 黄星，1024×1024 RGBA 圆标）；应用内 `AppScope/resources/base/media/app_icon.png` 与 `entry/.../media/icon*.png` 为预裁圆标，改图标用 `tools/gen_assets.py` 重新出图。
- 模拟器抓帧（临时工具，不进仓）：`%TEMP%\sp-run.ps1`（v1.0.0）/ `%TEMP%\sp101-run.ps1` + `sp101-patch.py`（v1.0.1）/ `%TEMP%\sp110-run.ps1` + `sp110-patch.py`（v1.1.0：fetchSource 已 5 参）会用 `tools\capture-frame.js` 跑无头模拟器并出图；**静态页（如设置）需 `--count 2`**（连接后先收到首帧空白/过渡帧，再收到渲染帧；`sp-run-stage.ps1` 因此会误判超时，设置页可用手动 `--count 2` 抓）。无头模拟器不驱动 storage/file 回调；`round detail` 需 `:noteams` 减小 staging 体积避免 512KB OOM。fixtures 在 `tools/fixtures/`。
- 真机安装：未签名 `.app` 由用户自行签名安装（同轻鸿股票/轻鸿天气流程）；`bundleName` 已为 `com.liteharmony.sports`，与股票/浏览器互不冲突。