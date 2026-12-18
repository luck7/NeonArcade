# NeonArcade
 路线图与开发进度

> 版本：v1.0（首个正式版） · 更新日期：2026-12-18
> 配套文档：[DESIGN.md](./DESIGN.md)（整体设计与架构） · [DEVELOPMENT.md](./DEVELOPMENT.md)（开发环境与测试）
>
> **进度更新规则**：每个里程碑状态变更时更新本文件（状态徽章 + 日期 + 变更记录）；任务勾选以 PR 合并为准，不以本地完成为准。

## 1. 总览

| 里程碑 | 主题 | 状态 | 完成日期 |
|---|---|---|---|
| M0 | 仓库初始化 | ✅ 已完成 | 2026-12-17 |
| M1 | 工程脚手架与 CI | ✅ 已完成 | 2026-12-17 |
| M2 | 游戏框架核心（场景/输入/像素渲染） | ✅ 已完成 | 2026-12-17 |
| M3 | 首个可玩小游戏（垂直切片） | ✅ 已完成 | 2026-12-18 |
| M4 | 街机大厅、排行榜与设置 | ✅ 已完成 | 2026-12-18 |
| M5 | 多游戏扩展与体验打磨 | ✅ 已完成 | 2026-12-18 |
| M6 | 发布上线（GitHub Pages / v1.0.0） | ✅ 已发布 | 2026-12-18 |

**当前版本：v1.0.0 已发布。** 在线试玩：<https://luck7.github.io/NeonArcade/>；发布说明见 [CHANGELOG.md](../CHANGELOG.md)。详细技术方案见 [DESIGN.md](./DESIGN.md)。

## 2. 里程碑详情

### ✅ M0 · 仓库初始化 — 已完成（2026-12-17）

- [x] 创建仓库，README 写入项目名与简介（中英标题）
- [x] 引入 GPLv3 `LICENSE`
- [x] 引入 `.gitignore`（Node 模板，M1 中按实际栈精简）
- [x] 建立 `docs/` 文档（DESIGN / DEVELOPMENT / ROADMAP）

**验收标准**：仓库可访问、许可明确、文档骨架就位 —— 已达成。

### ✅ M1 · 工程脚手架与 CI — 已完成（2026-12-17）

- [x] `package.json` + 锁文件，固定依赖：Vite 8 / TypeScript 6.0 / Phaser 4.3 / Vitest 5 / ESLint 10
- [x] `vite.config.ts`、`tsconfig.json`（strict）、`eslint.config.js`、`index.html`
- [x] 目录结构落地：`src/`（main/config/core/scenes/games/services/ui）、`tests/`、`assets/`、`public/`
- [x] 基础命令可用：`dev` / `build` / `preview` / `test` / `typecheck` / `lint`
- [x] 一个空场景渲染出像素测试画面（验证 `pixelArt` 渲染配置）
- [x] CI：GitHub Actions 工作流（lint → typecheck → test → build）
- [x] 精简 `.gitignore`：补 `.DS_Store`、`Thumbs.db`、`.idea/`，删除与实际栈不符的条目
- [x] README 补全：项目简介、截图占位、快速开始、文档链接、License 说明

**验收标准**：`git clone` 后三条命令（`npm install && npm test && npm run build`）全绿；CI 在 PR 上强制通过。

> 备注：TypeScript 采用 6.0.3 而非 7.x —— `typescript-eslint@8` peer 上限 `<6.1.0`，待生态支持后升级（见 M5）。

### ✅ M2 · 游戏框架核心 — 已完成（2026-12-17）

- [x] 场景流水线：`BootScene → MenuScene → GameScene → GameOverScene`
- [x] `InputService`：键盘 / 触屏虚拟按键 → 统一动作意图
- [x] 像素渲染管线：基准分辨率 + 整数倍缩放 + 黑边策略（`core/display.ts` 数学 + `services/display.ts` 适配）
- [x] `core/` 与渲染层的 ESLint import 边界规则（M1 已就位，M2 新增代码全部遵守）
- [x] `ScoreService` / `SettingsService`（版本化 localStorage schema + 内存降级）
- [x] 占位游戏「得分挑战」接入大厅：进入 → 游玩 → 结算 → 分数入本机 Top 10 → 返回

**验收标准**：从大厅进入占位游戏再返回，分数可写入本地纪录；核心逻辑有单元测试。 —— 已达成（76+ 用例，core/services 覆盖率 96%）

### ✅ M3 · 首个可玩小游戏（垂直切片） — 已完成（2026-12-18）

> 范围扩展：应需求一次交付 **三款**正式小游戏（原计划 1 款），M5 的"新增第 2、3 个小游戏"提前完成。

- [x] 选定并实现第 1 个小游戏（最终交付：**贪吃蛇、打砖块、陨石躲避** 三款）
- [x] 三款游戏核心规则 `core/` 实现 + 单元测试覆盖 ≥ 80%（实际：snake 100% / brick 100% 行 / dodge 100%）
- [x] 完整闭环：开始 → 游玩 → 死亡 → 结算 → 重开/返回大厅（统一 `finishGame` 入口）
- [x] 表现打磨：屏幕震动、碎片粒子、得分飘字、食物/星星脉动、音效（8 个程序生成 WAV，接入音量/静音设置）
- [x] 占位游戏「得分挑战」已由三款正式游戏替换

**验收标准**：新玩家无需说明即可完成一局并理解重开方式；核心规则测试全绿。 —— 已达成（122 用例全绿，覆盖率 98%）

### ✅ M4 · 街机大厅、排行榜与设置 — 已完成（2026-12-18）

- [x] 游戏注册表 + 大厅菜单（游戏选择、8×8 像素封面图标、每游戏最佳分展示）
- [x] 本地排行榜（每游戏 Top 10、名次配色、两步确认清空、←→ 切换游戏）
- [x] 设置界面：主音量/音效音量（25% 步进）、静音、语言切换（zh-CN/en 即时生效并持久化）
- [x] i18n 文案键值化（`core/i18n.ts` 目录 + 场景层 `t()`，中英键集与占位符由测试强制一致），大厅/结算/排行榜/设置/HUD 全部走翻译

**验收标准**：排行榜与设置在刷新后保持；清空 localStorage 不崩溃。 —— 已达成（145 用例全绿，覆盖率 98%）

### ✅ M5 · 多游戏扩展与体验打磨 — 已完成（2026-12-18）

- [x] 新增第 2、3 个小游戏（按 DESIGN.md §9 扩展指南，验证「不改框架核心」的可扩展性）——已在 M3 提前完成
- [x] 移动端触控体验走查与适配：`activePointers: 3`（D-pad 支持双指对角线）、虚拟按键按指针独立按下/抬起（含按住滑入换向）、页面级 `touch-action`/`overscroll-behavior`/安全区适配；`tests/ui/touchControls.test.ts` 7 例
- [x] 性能基准：无头基准 Menu 61.0 / 贪吃蛇 60.7 / 打砖块 59.6 / 陨石躲避 60.0 FPS（jsdom 逻辑循环口径，桌面 60 FPS 达标）；中端手机 ≥ 30 FPS 以预算设计保障（对象池、dt 封顶、整数缩放、每帧零分配路径），M6 发布前真机复测；包体首屏 428.57 kB gzip ≤ 500 kB 预算 ✓
- [x] 按需启用动态 `import()` 游戏分包：三款游戏各自成 chunk（1.65 / 1.94 / 1.93 kB gzip），Boot 预加载后再进大厅（`src/games/scenes.ts`，键位与目录一致性由测试强制）
- [x] 评估升级 TypeScript 7（待 `typescript-eslint` peer 支持 `>=7`）——已评估：typescript-eslint@8.76.0 peer 仍为 `typescript >=4.8.4 <6.1.0`（TS 最新已 7.1.2），维持 6.0.3 并继续跟踪

**验收标准**：≥ 3 个小游戏可稳定游玩；性能与包体达到 DESIGN.md §8 预算。 —— 已达成（162 用例全绿；首屏 428.57 kB gzip < 500 kB；三游戏 M3 起可玩）

### ✅ M6 · 发布上线 — 已发布 v1.0.0（2026-12-18）

- [x] 生产构建验证：CI（lint → typecheck → test → build）全绿，162 用例通过
- [x] 部署 GitHub Pages：<https://luck7.github.io/NeonArcade/>（推送 `main` 自动部署）
- [x] README 补充在线试玩链接、首页功能说明与发布说明入口
- [x] 打 tag `v1.0.0` 并发布 GitHub Release，附带生产构建产物与变更说明

**验收标准**：线上可玩链接可分享；release 附带构建产物与变更说明 —— 已达成。

> 后续迭代（不阻塞 v1.0.0）：真机性能复测（中端手机 ≥ 30 FPS）、大厅/游戏截图与动图、生产资源优化（图集合并、音频压缩、缓存策略）、自定义域名（可选）。构建提示的主包体积与动态导入拆包问题详见 [CHANGELOG.md](../CHANGELOG.md)。

## 3. 后续任务（按优先级）

1. 真机性能复测：中端手机 ≥ 30 FPS 实测（无头基准已过，口径见 M5 详情）
2. 大厅/游戏截图与动图补入 README
3. 生产资源优化（图集合并、音频压缩、缓存策略）与打包拆包改进

> 注：M5 已于 2026-12-18 完成（触控走查、性能基准与包体核对、游戏分包、TS7 评估）；M5 原第 1 项「新增第 2、3 个小游戏」已在 M3 提前完成。M6 发布范围见 [CHANGELOG.md](../CHANGELOG.md)。

## 4. 变更记录

| 日期 | 变更 |
|---|---|
| 2026-12-18 | v1.0.0 发布：全新 DOM 首页（搜索 / 游戏详情 / 面包屑 / 语言切换）、GitHub Pages 在线试玩与 Release 产物；CI 162 用例全绿，首屏 gzip 约 436.55 kB；发布说明见 [CHANGELOG.md](../CHANGELOG.md) |
| 2026-12-18 | M5 完成：移动端触控走查（多指 D-pad/按指针抬起/页面手势与安全区）、性能基准（Menu/三游戏 ≈60 FPS，首屏 428.57 kB gzip ≤ 500 kB）、三游戏动态 `import()` 分包（各 ~2 kB chunk）、TS7 评估（typescript-eslint peer 仍 `<6.1.0`，维持 6.0.3）；162 用例全绿 |
| 2026-12-18 | M4 完成：排行榜场景（Top 10/两步清空/切换游戏）、设置场景（音量步进/静音/语言即时切换）、大厅像素图标 + 最佳分 + 系统入口、完整 i18n（中英键集测试强制一致）；145 用例全绿、覆盖率 98% |
| 2026-12-18 | M3 完成（范围扩展为三款游戏）：贪吃蛇 / 打砖块 / 陨石躲避，纯核心逻辑 + 41 项游戏单测、8 个程序生成音效、震屏/粒子/飘字反馈；占位游戏下线；122 用例全绿、覆盖率 98% |
| 2026-12-17 | M2 完成：场景流水线、InputService（键鼠/触屏统一意图）、整数倍缩放管线、Score/Settings 版本化存储服务、占位游戏「得分挑战」全流程闭环；测试 76+ 用例，core/services 覆盖率 96% |
| 2026-12-17 | M1 完成：Vite 8 + TypeScript 6.0.3 + Phaser 4.3 + Vitest 5 + ESLint 10 脚手架、CI 工作流、README/文档更新；TS 采用 6.0.3（typescript-eslint peer 上限），TS 7 升级移入 M5 |
| 2026-12-17 | 初版：确立 M0–M6 里程碑；M0 完成；技术基线确定为 Vite 8 + TypeScript + Phaser 4.3 + Vitest 5 |
