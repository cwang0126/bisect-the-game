# Bisect

[![Deploy Bisect](https://github.com/cwang0126/bisect-the-game/actions/workflows/pages.yml/badge.svg?branch=master)](https://github.com/cwang0126/bisect-the-game/actions/workflows/pages.yml)

<img src="assets/images/Bisect_logo_citrus_arc_512.png" width="180" alt="Bisect">

把食材放稳在菜板上，观察它如何倾倒，找好角度，挥出一刀。两块放上精度为 0.01 g 的秤，你能切到一样重吗？

**v0.1.0** · 面向电脑、手机和平板的三维物理切分网页游戏（Three.js + Rapier 3D WASM + Web Workers）。内置 20 种可切分物品（5 种经典蔬果 + 15 种日常与创意物品），支持 **25 个单人关卡（五章 75 星梯度解锁、工具限次与终章限时大师挑战）**、分类自由练习、观察工具（平衡支点 / 倾斜菜板）、三层交互复盘、本地同屏多人赛（2–8 队、保密交接、积分赛 / PK 赛 / 加赛）、JSON 存档导入导出与 PWA 离线游玩。

## 本地运行

验证环境：Node.js 22.22.2、pnpm 11.5.3、支持 WebGL 2 的 Chrome。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

打开终端打印的地址（默认 `http://127.0.0.1:5173/`）进入主菜单，可选择「开始闯关」「关卡选择」「本地多人」或「自由练习」，也可通过参数直达，如 `?level=1-1`、`?view=match`、`?view=practice`、`?item=soccer-ball`、`?item=banana&seed=30346`、`?logo=origin`。

## 操作与机制

| 操作 | 电脑 | 触屏 |
|---|---|---|
| 看角度 | 拖动空白处环绕，滚轮缩放，R 复位，T 俯视 | 双指拖动或捏合，右侧按钮切换视角 |
| 摆放 | 选择「移动 / 旋转」后拖动，或直接右键拖动旋转 | 选择「移动 / 旋转」后单指拖动，抓起后第二指旋转 |
| 一刀切 | 等食材放稳，按住空格中速划过食材后松开 | 选择「切割」，单指连续划过 |

- **观察工具**：在「观察」中启用「平衡支点」或「倾斜菜板」判断重心分布；撤回工具并等食材放稳后再下刀。食材滚落会回到上一次放稳的位置。
- **称重与评分**：最重两块上 0.01 g 双盘秤，所有切块读数之和严格守恒于整件重量；多于两块时多余碎块按重量占比扣分。恰好两块且读数相同达成 `PERFECT`。
- **三层复盘**：结算后可自由旋转查看内部结构、密度热力图与切割分析（重心、实际刀面与等重参考面）。
- **语言与存档**：自动跟随浏览器语言，支持中英文切换、音画设置、JSON 存档导出/校验导入及离线缓存。

## 测试与构建

- `pnpm typecheck`：TypeScript 类型检查
- `pnpm test`：Vitest 单元测试（质量、得分、轨迹、画质、PWA 与存档）
- `pnpm test:browser`：运行 11 组 Chrome 端到端回归（需先启动 `pnpm dev`）
- `pnpm build && pnpm preview`：构建生产包（含版本化 `offline-manifest.json` 与 `sw.js`）并预览，随后可运行 `pnpm test:pwa` 与 `pnpm test:endurance`

> 开发模式（`pnpm dev`）下切完重试后按 **L** 可按相同局部切面重放称重（不更新最佳分）。

## 文档

| 内容 | 文档 |
|---|---|
| 玩法、操作、关卡和比赛流程 | [游戏设计](docs/GAME_DESIGN.md) |
| 章节门槛与二十种物品特性 | [关卡与物品](docs/LEVELS_AND_ITEMS.md) |
| v0.1.0 非水果物品与脑暴清单 | [物品扩展计划](docs/ITEM_EXPANSION_PLAN.md) |
| 100 分制、评级、星级与胜负 | [计分规则](docs/SCORING.md) |
| 切割、质量分布与透视复盘 | [物理与切割](docs/PHYSICS_AND_SLICING.md) |
| 模块、数据、存档与性能 | [技术设计](docs/TECHNICAL_DESIGN.md) |
| 海滨场景、卡通食材、斩击与声音 | [美术方向](docs/ART_DIRECTION.md) |
| 接入新物品和资源包 | [模组设计](docs/MODDING.md) |
| 自动化、真机与发布检查 | [测试计划](docs/TEST_PLAN.md) |
| 部署、分享与回滚 | [GitHub Pages 部署指南](docs/DEPLOY.md) |

## 路线图（Roadmap）

| 阶段 | 方向 | 计划内容 | 状态 |
|---|---|---|---|
| v0.1.0 | 首个可玩版本 | 五种蔬果食材、15 个单人关卡、观察工具、三层交互复盘、本地同屏多人赛、JSON 存档与 PWA 离线游玩 | ✅ |
| v0.1.x | 物品与玩法扩展 | 引入非水果日常物品（中空、液面、环状把手等新物理结构，见[物品扩展计划](docs/ITEM_EXPANSION_PLAN.md)）、扩展单人章节与每日/无尽挑战，完善真机与跨浏览器适配 | TBD |
| v0.2.0 | 更多主题与个性化 | 支持多主题场景与电子秤风格切换（不影响物理与计分规则）、刀具与刀光外观定制、多材质音效扩展 | TBD |
| v0.3.0 | 多人联机对战 | 支持创建/加入房间（房间码与邀请链接）、赛制配置、防剧透同步揭晓、观战与断线重连，以及异步挑战链接分享 | TBD |
| v0.4+ | 社区与规则变体 | 支持本地自定义物品包导入校验、比例切分/多刀等衍生玩法，以及战绩复盘分享 | TBD |

## 许可与署名

代码采用 [MIT License](LICENSE)。界面图标见 [icons.tsx](src/icons.tsx)，`public/logo.png`、`public/favicon.png`、`public/icons/*.png`、海滨背景、木纹与瓜皮纹理为本项目素材；[西瓜](src/items/watermelon/CREDITS.md)、[苹果](src/items/apple/CREDITS.md)、[胡萝卜](src/items/carrot/CREDITS.md)、[牛油果](src/items/avocado/CREDITS.md)、[香蕉](src/items/banana/CREDITS.md) 的几何、切面、菜板、斩击特效与音效均由程序实时生成。
