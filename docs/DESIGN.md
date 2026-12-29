# NeonArcade
 整体设计与技术架构

> 版本：v1.0（首个正式版） · 更新日期：2026-12-18
> 配套文档：[DEVELOPMENT.md](./DEVELOPMENT.md)（开发环境与测试） · [ROADMAP.md](./ROADMAP.md)（计划与进度）

## 1. 项目概述

**NeonArcade
（霓虹街机）** 是一款基于浏览器的街机游戏合集：玩家进入街机大厅后可选择多个小型街机游戏（mini-game）游玩，统一提供计分、排行榜与设置能力。

### 设计目标

| 目标 | 说明 |
|---|---|
| 秒开 | 纯前端、无需后端，构建后可静态托管（GitHub Pages / CDN） |
| 可扩展 | 新增一个小游戏不应需要改动框架核心代码 |
| 像素风保真 | 普通视口整数倍缩放、最近邻采样；小屏统一等比 letterbox，避免裁剪与扭曲 |
| 可维护 | 核心游戏逻辑与渲染解耦，逻辑可被单元测试覆盖 |
| 跨端 | 现代桌面与移动浏览器均可游玩（键盘 + 触屏） |

### 非目标（当前阶段）

- 不做后端服务 / 云端账号体系（排行榜先用本地存储）
- 不做多人联机
- 不追求 3D 或高分辨率美术管线

## 2. 技术选型

| 层面 | 选型 | 版本基线 | 选择理由 |
|---|---|---|---|
| 构建工具 | **Vite** | 8.x（8.4.4） | 秒级冷启动、HMR、基于 Rolldown 的生产构建；对 TypeScript 开箱即用，静态产物天然适配 CDN/Pages |
| 开发语言 | **TypeScript** | 6.x（6.0.3） | 严格类型约束游戏状态与实体；编辑器补全与重构安全。注：`typescript-eslint@8` 的 peer 上限为 `<6.1.0`，TS 7 待 ESLint 生态支持后升级（ROADMAP M5 跟踪） |
| 游戏框架 | **Phaser** | 4.x（4.3.0） | 成熟的 2D 游戏框架：场景管理、输入（键鼠/触屏/手柄）、Arcade 物理、音频、纹理图集、补间动画一应俱全；**4.x 自带类型定义**，无需 `@types/phaser`；活跃维护、社区资源丰富 |
| 单元测试 | **Vitest** | 5.x（5.1.2） | 与 Vite 共享配置与转换管线，零额外配置成本；专为 ESM/TS 设计，适合测试与引擎无关的核心逻辑 |
| 代码检查 | **ESLint** | 10.x（10.17.0） | 平坦配置（flat config）+ TypeScript 规则集；在 CI 中强制执行 |
| 运行时 | **Node.js** | ≥ 22.12（LTS） | Vite 8 与 Vitest 5 的共同最低要求；仅用于开发与构建，玩家端零依赖 |
| 包管理 | **npm** | ≥ 10 | 随 Node 附带，零额外安装；如团队偏好 pnpm 亦可，锁定其一即可 |

### 选型权衡

- **Phaser 4 vs 自研 Canvas 引擎**：自研可控性高但需要重复造场景/输入/音频/资源加载之轮；Phaser 让我们把精力放在游戏玩法上。代价是框架体积（Phaser 运行时 ~1MB 级），对街机游戏可接受，后续可按需做代码分割。
- **Vite vs Webpack**：配置量与开发反馈速度优势明显；本项目无复杂自定义构建需求。
- **单体构建 vs 按游戏分包**：M1–M4 采用单包构建简化工程；M5 起已用 Vite 动态 `import()` 按游戏拆分 chunk（`src/games/scenes.ts`，Boot 预加载），首屏只含 Phaser 与大厅壳。
- **许可证**：本仓库代码采用 **GPLv3**（见根目录 `LICENSE`）。引入第三方依赖时需注意 GPL 兼容性（Phaser 为 MIT，Vite/TypeScript 等均为宽松许可，兼容）。

## 3. 架构总览

采用「**核心逻辑与渲染分离**」的分层架构，Phaser 只作为表现层宿主：

```
┌─────────────────────────────────────────────────────────┐
│  表现层（Phaser Scenes）                                  │
│  BootScene → MenuScene → GameScene(×N) → GameOverScene  │
│  负责：渲染、动画、音效播放、把输入事件转为意图             │
├─────────────────────────────────────────────────────────┤
│  游戏核心层（纯 TypeScript，不 import Phaser）             │
│  各小游戏的规则、碰撞判定结果、计分、难度曲线、状态机        │
│  负责：全部可判定对错的逻辑 → 单元测试的主战场              │
├─────────────────────────────────────────────────────────┤
│  平台服务层                                              │
│  ScoreService / SettingsService / I18nService           │
│  负责：localStorage 读写、设置持久化、文案                  │
├─────────────────────────────────────────────────────────┤
│  资源层                                                  │
│  assets/（精灵图、图集、音频、tilemap）→ Vite 资源管线     │
└─────────────────────────────────────────────────────────┘
```

**数据流（单帧）：**

```
浏览器输入事件 → InputService（抽象键鼠/触屏/手柄）
                    ↓ 意图（move/jump/fire/pause）
              当前 GameScene ──调用──▶ 游戏核心逻辑（纯函数/状态机）
                    ↓                        ↓
              渲染与音效（Phaser）      状态变化（score/lives/gameover）
                    ↓                        ↓
                              ScoreService → localStorage（结算时）
```

## 4. 场景（Scene）设计

Phaser 场景是天然的页面/状态机边界，固定四类场景：

| 场景 | 职责 |
|---|---|
| `BootScene` | 加载进度条、公共资源（字体/UI 图集）、读取本地设置 |
| `MenuScene` | 街机大厅：游戏选择列表、排行榜入口、设置入口 |
| `GameScene`（每个小游戏一个子类或独立场景） | 实际游玩；只负责驱动该小游戏的核心逻辑与表现 |
| `GameOverScene` | 结算：得分、是否刷新本地纪录、重开/返回大厅 |

**游戏注册表（`core/registry.ts`）** 是可扩展性的关键：每个小游戏以声明式元数据注册（`id`、标题、缩略图、场景工厂函数），`MenuScene` 遍历注册表生成大厅菜单。**新增小游戏 = 新增一个 `games/<id>/` 目录 + 一行注册**，不修改大厅代码。

## 5. 核心/渲染分离（可测试性设计）

- `src/core/` 内**禁止 import Phaser**（ESLint 边界规则强制）。核心层只接受普通数据（位置、速度、输入快照、delta），输出新状态与「表现事件」（如 `hit`、`scored`、`died`）。
- 表现层订阅这些事件来播放动画/音效。这样：
  - 规则逻辑可用 Vitest 做确定性单元测试（无 WebGL、无 DOM、无帧循环）；
  - 未来若迁移到其他渲染后端，核心层可复用。
- 时间处理：核心逻辑统一接收 `delta`，不依赖 `Date.now()` 或全局帧计时，保证回放与测试可复现。

## 6. 目录结构（目标约定）

```
NeonArcade
/
├── index.html              # Vite 入口页面
├── package.json
├── vite.config.ts
├── tsconfig.json
├── eslint.config.js
├── public/                 # 原样拷贝的静态文件（favicon 等）
├── assets/                 # 美术与音频源资源（不参与打包转换）
│   ├── sprites/            # 精灵图与图集
│   ├── audio/              # ogg + mp3 双格式
│   └── tilemaps/
├── src/
│   ├── main.ts             # DOM 入口；Phaser 按播放/系统路由懒加载
│   ├── config.ts           # Phaser.GameConfig（pixelArt、缩放模式等）
│   ├── core/               # ★ 纯逻辑，不依赖 Phaser，单测主战场
│   │   ├── registry.ts     # 小游戏注册表
│   │   ├── score.ts        # 计分与 Top 10 规则
│   │   ├── settings.ts     # 设置模型与校验
│   │   ├── display.ts      # 基准分辨率与整数缩放数学
│   │   └── games/<id>/     # 各小游戏的核心规则
│   ├── scenes/             # Boot/Menu/GameOver 等通用场景
│   ├── games/              # 组合根（entries.ts 纯目录 + index.ts）与各游戏场景
│   ├── services/           # ScoreService / SettingsService / InputService / 存储与显示适配
│   └── ui/                 # 通用 UI 组件（触屏虚拟按键等）
├── tests/                  # Vitest 用例（镜像 src/core 与 src/services 结构）
└── docs/                   # 本目录
```

## 7. 关键横切关注点

- **像素渲染**：`pixelArt: true`、普通视口整数倍 zoom、禁用平滑；画布 CSS `image-rendering: pixelated`；设计基准分辨率固定（如 320×180），其余空间用黑边/背景填充。小于原生尺寸的小屏使用统一等比 fit + letterbox，避免独立 `max-width/max-height` 造成裁剪或扭曲。
- **输入抽象**：`InputService` 把键盘、触屏虚拟按键、手柄映射为统一动作意图，小游戏只消费意图，不直接监听 `keydown`。
- **存档**：`ScoreService` 以版本化 schema 写入 `localStorage`（含 `version` 字段），读取时做校验与迁移，损坏数据降级为空榜而非崩溃。
- **音频**：设置项（主音量/音效音量/静音）持久化于 `SettingsService`，`BootScene` 统一初始化音频上下文以规避浏览器自动播放策略。
- **i18n**：文案键值化（`zh-CN` 优先，预留 `en`），避免散落硬编码字符串。

## 8. 非功能需求与风险

| 项 | 目标 / 风险 | 应对 |
|---|---|---|
| 性能 | 桌面 60 FPS、中端手机 ≥ 30 FPS | 预算意识：单场景精灵数量、纹理图集合批、避免每帧分配对象；M5 已做首轮无头基准（≈60 FPS），M6 发布前真机复测 |
| 包体 | 首屏 JS ≤ 500KB（gzip 后） | Phaser 占大头；已按游戏动态拆包（M5），实测首屏 428.57 kB gzip |
| 兼容性 | 最近两个版本的 Chrome/Firefox/Safari/Edge | CI 与 Pages 部署前运行 Playwright Chromium 冒烟；WebGL 不可用时给出明确提示 |
| Phaser 升级 | 4.x API 迭代 | 锁定 minor 版本、升级走独立 PR、靠核心层测试兜底 |
| 存档安全 | localStorage 可被清空/篡改 | 只作本地体验数据，不做安全假设；schema 版本化 |

## 9. 扩展指南：如何新增一个小游戏

1. `src/core/games/<id>/` 编写纯逻辑（含单元测试，放入 `tests/`）；
2. `src/games/<id>/` 实现 Phaser 场景（消费 InputService、渲染核心状态、播放表现事件）；
3. 在 `src/games/entries.ts` 的 `GAME_ENTRIES` 添加 `{ id, title, sceneKey }`，并确保 ID/sceneKey 唯一；
4. 在 `src/games/loaderManifest.ts` 添加对应的动态 `import()` scene loader（游戏 chunk 会因此独立输出）；
5. 在 `src/games/meta.ts` 完整填写 DOM metadata：双语 tagline/description、颜色、`icon`、`controls` 与 popularity；
6. 在 `src/games/icons.ts` 添加 8×8 图标，并在 `src/core/i18n.ts` 的 `zh-CN`、`en` 中添加 `game.<id>` 和 `game.<id>.desc`；
7. 将精灵/音频放入 `assets/` 对应子目录，并补充核心、注册校验及浏览器流程测试。

`src/games/catalog.ts` 会在应用启动时校验上述所有 registration surface；`MenuScene`、DOM 游戏卡片和排行榜随后从统一 registry/metadata 读取，不需要逐页手动添加游戏。缺少 loader、元数据、图标、翻译或控制说明会在启动时给出明确错误，而不是制造无法创建的菜单项。

## 10. 许可证

代码以 GNU GPLv3 发布（见根目录 `LICENSE`）。贡献即视为以相同许可授权。
