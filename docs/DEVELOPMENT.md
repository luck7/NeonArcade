# NeonArcade
 开发指南

> 版本：v1.0（首个正式版） · 更新日期：2026-12-18
> 配套文档：[DESIGN.md](./DESIGN.md)（整体设计与架构） · [ROADMAP.md](./ROADMAP.md)（计划与进度）
>
> **当前状态**：M1–M5 已落地（脚手架、框架核心、三款游戏、大厅/排行榜/设置与 i18n、M5 触控走查/性能基准/游戏分包，2026-12-18），本文即现行开发工作流；里程碑进度见 [ROADMAP.md](./ROADMAP.md)。

## 1. 环境要求

| 工具 | 版本要求 | 说明 |
|---|---|---|
| Node.js | **≥ 22.12（建议 22 LTS）** | Vite 8（`^20.19 || ≥22.12`）与 Vitest 5（`^22.12`）的共同下限 |
| npm | ≥ 10 | 随 Node 附带；本项目以 npm 为准（如改用 pnpm 请提交 `pnpm-lock.yaml` 并同步文档） |
| Git | 任意近期版本 | 分支工作流见 §7 |
| 编辑器 | VS Code（推荐） | 打开仓库根目录即自动加载 TS 配置与 ESLint |

检查环境：

```bash
node -v   # 应 ≥ v22.12
npm -v    # 应 ≥ 10
git -v
```

## 2. 快速开始

```bash
# 1. 获取代码
git clone https://github.com/luck7/NeonArcade
cd NeonArcade

# 2. 安装依赖
npm install

# 3. 启动开发服务器（Vite，热更新）
npm run dev
# → 浏览器打开终端提示的本地地址（默认 http://localhost:5173）

# 4. 生产构建 + 本地预览构建产物
npm run build
npm run preview
```

## 3. 常用命令

| 命令 | 作用 |
|---|---|
| `npm run dev` | 启动 Vite 开发服务器，支持 HMR（改代码即时生效） |
| `npm run build` | 类型检查 + 生产构建，产物输出到 `dist/` |
| `npm run preview` | 本地预览 `dist/`（验证生产构建，非开发服务器） |
| `npm test` | 运行 Vitest 单元测试（监听模式用 `npm run test:watch`） |
| `npm run test:coverage` | 运行单元/DOM 测试并执行 80% 覆盖率门禁 |
| `npm run test:e2e` | 运行 Playwright 浏览器冒烟测试（先执行 `npx playwright install chromium`） |
| `npm run lint` | ESLint 检查源码 |
| `npm run typecheck` | `tsc --noEmit` 纯类型检查（不产出文件） |

> 提交前最低门槛：`npm run typecheck && npm run lint && npm run test:coverage && npm run test:e2e && npm run build` 全绿（浏览器测试需先安装 Chromium）。CI 与 Pages 部署会执行完整门禁。

## 4. 测试策略

### 什么必须测

- **`src/core/`（纯游戏逻辑）——单元测试的主战场**：计分规则、碰撞判定结果、难度曲线、状态机迁移、存档 schema 迁移、i18n 键集与占位符一致性。
- **`src/services/`**：localStorage 读写（用 mock `Storage`）、损坏数据降级逻辑、语言切换包装器。
- **`src/web/virtualControls.ts`**：jsdom 指针 ID、多指释放、blur 和清理回归测试。
- **真实浏览器集成层**：Playwright 覆盖 hash 路由、语言同步、开始/暂停/重开/Game Over、DOM 触控、storage 失效和小屏 letterboxing。Phaser 场景与 `src/web/app.ts` 由这些浏览器测试共同覆盖，不依赖仅 mocks 的场景测试代替真实运行。

### 目录与写法约定

- Vitest 文件放 `tests/`，镜像 `src/` 的结构，命名 `*.test.ts`；真实浏览器测试放 `tests/e2e/`，命名 `*.spec.ts`。
- 核心逻辑**禁止 import Phaser**（ESLint 边界规则强制），因此测试无需任何浏览器环境即可运行。

```ts
// tests/core/games/snake/collision.test.ts（示例）
import { describe, it, expect } from "vitest";
import { step } from "../../../src/core/games/snake";

describe("snake collision", () => {
  it("撞墙则游戏结束", () => {
    const state = step(initialState, { type: "move", dir: "up" });
    expect(state.status).toBe("gameover");
  });
});
```

### 覆盖率

- **CI 门禁**：`src/core/`、`src/services/` 与纯 DOM controls 模块的语句/行/函数/分支覆盖均 ≥ 80%（配置于 `vite.config.ts`，未达标则 `npm run test:coverage` 失败）。CI 直接执行该命令，不再只运行不带门禁的 `npm test`。
- **浏览器集成门禁**：`npm run test:e2e` 单独覆盖 `src/web/app.ts` 与 Phaser 场景的真实路由/生命周期，因此不把无法在 Node 中可靠执行的渲染适配器强行纳入 V8 统计。
- 例外：`src/services/` 下的平台与资源适配器（`input.ts`、`display.ts`、`audio.ts`、`sounds.ts`）依赖 Phaser/DOM/资源 URL，在 node 环境不可测，已从覆盖率统计排除；其纯数学/状态逻辑及 Playwright Smoke 覆盖对应行为。
- 生成报告：`npm run test:coverage`（产物在 `coverage/`，已列入 `.gitignore`）。Pages workflow 在上传 artifact 前执行 lint、typecheck、coverage、Playwright 和 build，任一失败都阻止部署。

## 5. 代码规范

- **TypeScript**：`strict` 全开；禁止 `any`（必要时 `unknown` + 收窄）；公共函数写明返回类型。
- **ESLint**：平坦配置（`eslint.config.js`）；核心层与渲染层的 import 边界由规则强制。
- **提交信息**：遵循 [Conventional Commits](https://www.conventionalcommits.org/)：`feat:` / `fix:` / `docs:` / `test:` / `chore:`，例：`feat: 注册贪吃蛇小游戏`。
- **命名**：文件与类 PascalCase（`BootScene.ts`），函数与变量 camelCase，常量 UPPER_SNAKE_CASE，小游戏目录用小写短横线（`games/snake/`）。

## 6. 资源（Assets）工作流

- 源资源统一放根目录 `assets/`（`sprites/`、`audio/`、`tilemaps/`），构建时经 Vite 管线处理；`public/` 只放 favicon 等原样拷贝文件。
- **像素美术**：设计基准分辨率固定（如 320×180），普通视口**只做整数倍缩放**；小于原生尺寸时采用统一等比 fit + letterbox；导出 PNG，不带半透明锯齿杂边。
- **音频**：短音效当前使用程序生成的 WAV（`assets/audio/`，8-bit 街机风格，单个 ≤ 22KB）；引入正式音乐/长音效时改用 `.ogg` + `.mp3` 双格式。提交前用工具压缩。
- 二进制资源会增大仓库体积：单文件 > 5MB 时优先考虑压缩或 Git LFS（在 ROADMAP 中跟踪）。

## 7. Git 分支与 PR 流程

1. 从 `main` 拉分支：`git checkout -b feat/<简短描述>`（或 `fix/`、`docs/`）。
2. 小步提交，遵循 Conventional Commits。
3. 推送并开启 Pull Request；**PR 必须通过 CI（lint + typecheck + coverage + Playwright + build）** 才可合并。
4. 至少一次 review 通过后合并（单人开发时可自查清单代替）。
5. 保持 `main` 始终可构建、可运行。

## 8. 故障排除

| 现象 | 处理 |
|---|---|
| `npm install` 报 engine 版本不符 | 确认 `node -v ≥ 22.12`；用 nvm/fnm 切换 LTS |
| 画面模糊、像素发虚 | 检查 `createGameConfig()` 是否 `pixelArt: true`、普通视口缩放是否为整数倍、CSS 是否 `image-rendering: pixelated` |
| HMR 后画面状态错乱 | Phaser 场景不完全支持热替换：刷新页面（`location.reload()`）即可；复杂状态问题优先重启 dev server |
| 构建产物体积暴涨 | 检查是否误把大资源打进 JS；对照 DESIGN.md §8 包体预算 |
| 测试报 WebGL/DOM 不存在 | 说明被测代码 import 了 Phaser——违反分层，把逻辑下沉到 `src/core/` |
| 依赖装完缺类型 | Phaser 4 自带 `phaser.d.ts`，**不要**安装 `@types/phaser` |

## 9. 相关文档

- 架构与技术选型：[DESIGN.md](./DESIGN.md)
- 里程碑与当前进度：[ROADMAP.md](./ROADMAP.md)
- 项目主页：[../README.md](../README.md)
