# 签名与安装说明（轻鸿体育 v1.1.0）

交付包为**未签名**产物：

- `轻鸿体育-v1.1.0-unsigned-final.app` — 推荐，直接交给自行签名工具；
- `轻鸿体育-v1.1.0-unsigned-final.hap` — 单 HAP（BIN-only，Lite bin 结构）。

## 1. 基本信息（签名/安装核对用）

| 字段 | 值 |
| --- | --- |
| bundleName | `com.liteharmony.sports` |
| vendor | `liteharmony` |
| versionName / versionCode | `1.1.0` / `1100` |
| 设备类型 | `liteWearable` |
| 屏形态过滤（distroFilter） | `rect` 408*480；`circle` 466*466 |
| API 基线 | **10**（compatible/target = `4.0.0(10)` / `40000010`） |
| 入口 Ability | `MainAbility`（`.MainAbility`） |

包名与「轻鸿股票」（`com.liteharmony.stocks`）、「轻鸿浏览器」（`com.example.litewearbrowser`）均不冲突，可与它们同时安装；如手表上装有其他来源的同包名旧包，请先卸载。

## 2. 签名

按你惯用的自行签名流程（把 `.app` 交给签名工具，填写/沿用 profile 与证书）生成签名包后安装即可。签名工具会重写包内的 `bundleName` 规范化字段，与原工程配置无关，**无需为本应用新建 profile**（与轻鸿股票 1.0.2 起的结论一致）。

若使用 DevEco Studio 手动签名：`File → Project Structure → Signing Configs` 勾选自动签名，或使用已有 `.p12` / `.cer` / `.p7b` 配置后执行 `Build → Build Hap(s)/APP(s)`，产物在 `entry/build/default/outputs/default/`。

## 3. 安装

1. 手表开启开发者模式与 USB/无线调试；
2. 用签名工具的安装功能或 `hdc install <签名后的包>` 安装；
3. 安装后在应用列表找到蓝色奖杯图标「轻鸿体育」；
4. 首次打开需联网（Wi-Fi 或蓝牙代理），首页拉取赛程约需数秒，期间显示空态属正常。

## 4. 构建校验（可选）

```powershell
tools\build.cmd
```

全流程包含：smoke 639 项断言 → release 构建 → 10 页 JS < 48KB 且 10/10 `.bc` 生成 → BIN-only 打包 → verify-build。若修改源码后出现 `.bc` 转换 `ERR_OUT_OF_MEMORY`，请阅读 `AGENTS.md`「关键约束」第 3/4 条（jerry-snapshot 字节码预算临界），不要盲目继续删代码。

## 5. 常见问题

- **安装失败**：确认签名包由本版 `.app` 生成、versionCode 为 1100；若手表已有同包名旧包先卸载。
- **打开后黑屏**：多为页面 JS 触发 Lite 引擎限制（如混入正则字面量），运行 `node tools/smoke.js` 与 `tools\verify-build.ps1` 可定位；本交付包已通过 Lite 兼容扫描与模拟器抓帧。
- **无数据**：检查手表网络；腾讯赛程接口需要 `Referer: https://sports.qq.com/`（应用内已带）；ESPN 在部分网络环境可能不可达，此时网球/F1 为空但足球篮球不受影响。