# Bisect · 部署到 GitHub Pages 或 Cloudflare Pages

[返回 README](../README.md) · [技术设计](TECHNICAL_DESIGN.md) · [测试计划](TEST_PLAN.md)

首版在浏览器内运行渲染、物理、切割和本地多人比赛。Pages 只需托管静态构建产物。部署成功后，复制控制台给出的免费 HTTPS 地址即可邀请他人试玩，无需购买域名或配置后端。

> **当前版本 0.1.0**　使用 Node.js 22.22.2、pnpm 11.5.3 和 Vite。Cloudflare 默认部署到域名根目录，GitHub 项目站点部署到仓库子目录。两者需要分别构建；0.1.0 已内建子路径资源与 PWA Service Worker 作用域适配。

## 选择发布方式

| 目的 | 使用方式 | 更新时如何操作 |
|---|---|---|
| 公开仓库，直接在 GitHub 手动发布 | GitHub Pages（第 2C 节） | 在 Actions 选择已验收的分支运行发布流程 |
| 持续迭代，每个分支需要预览链接 | Cloudflare Git 集成 | 推送开发分支做预览，合入生产分支更新主站 |
| 临时分享本机刚测试过的构建产物 | Direct Upload | 每次手动上传验收过的 `dist/` |

以下两种 Cloudflare 方式任选其一。Git 集成会在云端重新构建提交。Direct Upload 项目以后若要使用内置 Git 自动部署，需要另建项目。已有 Git 集成项目不能通过控制台拖拽上传。详见 [Cloudflare 上传方式说明](https://developers.cloudflare.com/pages/get-started/direct-upload/)。

## 1. 本地构建与验收

在仓库根目录使用项目指定版本的 Node.js 和 pnpm。先运行 `pnpm run` 查看脚本。以下示例假设已生成并提交 `pnpm-lock.yaml`，且测试以单次运行模式执行。

```sh
pnpm install --frozen-lockfile &&
  pnpm run typecheck &&
  pnpm run test &&
  pnpm run build &&
  test -f dist/index.html &&
  pnpm exec vite preview
```

任一步失败就停止发布，避免上传上一次留下的产物。打开终端打印的本地地址，按[测试计划](TEST_PLAN.md)运行自动化浏览器测试并完成发布清单核验。

确认预览通过后按 Ctrl+C 停止服务。用以下命令检查文件数量和超限资源。

```sh
find dist -type f | wc -l
find dist -type f -size +26214400c -print
```

第二条命令应无输出。Cloudflare Pages 单文件上限为 25 MiB，控制台拖拽最多 1,000 个文件。超限时先压缩或拆分模型、纹理和音频，文件数量超过拖拽限制时可用 Git 集成或 Wrangler。参见 [Pages 限制](https://developers.cloudflare.com/pages/platform/limits/)。

检查产物中没有密钥、私有测试数据或指向本机的资源地址。前端代码和打包进去的 `VITE_*` 值都可被访问者读取。

## 2A. Cloudflare Git 集成部署

1. 将通过验收的代码、资源和锁文件提交到 GitHub 或 GitLab，推送到远端。确认准备发布的分支已有提交。
2. 打开 [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages)，选择 **Create application**，进入 **Pages**，选择 **Import an existing Git repository**。授权并选择 Bisect 仓库。
3. 按下表设置构建参数，然后选择 **Save and Deploy**。首次部署会直接发布所选生产分支的内容。

| 设置 | 建议值 |
|---|---|
| Project name | `bisect-the-game`，以实际可用名称为准 |
| Production branch | 选择实际发布分支，例如 `master` |
| Framework preset | 选择 React (Vite)，也可手动填写下面两项 |
| Build command | `pnpm run build` |
| Build output directory | `dist` |
| Root directory | 工程位于仓库根目录时留空 |
| 构建环境 | 生产和预览环境的 `NODE_VERSION`、`PNPM_VERSION` 与本地验收版本保持一致 |

在 **Deployments** 查看构建日志，核对分支、提交和最终网址。后续默认推送开发分支会生成预览链接。先验证预览，再合入生产分支。若只想在验收后更新主站，日常开发请使用独立分支。预览链接默认也可公开访问。

参考 [Git 集成](https://developers.cloudflare.com/pages/get-started/git-integration/) · [构建环境](https://developers.cloudflare.com/pages/configuration/build-image/) · [预览部署](https://developers.cloudflare.com/pages/configuration/preview-deployments/)

## 2B. Cloudflare 手动上传本地构建

1. 打开 [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages)，选择 **Create application**，进入 **Pages**，选择拖拽上传文件的选项。
2. 填写项目名，将整个 `dist/` 文件夹拖入上传区。确认站点根目录直接包含 `index.html`。只上传构建产物，仓库根目录和 `node_modules/` 留在本地。
3. 选择 **Save and Deploy**，等待部署成功。后续更新进入同一项目，选择 **Create deployment**，选择预览或生产环境，上传新一轮验收通过的产物。

## 2C. GitHub Pages（公开仓库）

[GitHub Free 支持公开仓库使用 Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)。按当前远端 `cwang0126/bisect-the-game`，默认发布地址为 `https://cwang0126.github.io/bisect-the-game/`。首次部署成功后以 **Settings → Pages** 显示的网址为准。

### 首次发布前适配资源路径

0.1.0 已在 [src/art.ts](../src/art.ts)、[src/main.tsx](../src/main.tsx)、[src/style.css](../src/style.css)、[public/manifest.webmanifest](../public/manifest.webmanifest) 与构建生成的 `sw.js` 中统一通过 `import.meta.env.BASE_URL` 及相对作用域 `./` 加载纹理、海滨背景、图标与离线缓存，直接传入 `--base=/bisect-the-game/` 即可同时兼容根路径（Cloudflare）与子目录（GitHub Pages）。

### 本地模拟项目网址

完成第 1 节的依赖安装和测试后，在仓库根目录执行以下命令。使用独立临时目录，避免混入根路径构建的旧文件。

```sh
out=$(mktemp -d) &&
  pnpm exec vite build --base=/bisect-the-game/ --outDir="$out" &&
  pnpm exec vite preview --base=/bisect-the-game/ --outDir="$out" --port 4173 --strictPort
```

打开 `http://localhost:4173/bisect-the-game/`，完成一次切瓜，再访问 `?logo=origin` 和 `?item=banana&seed=42`。检查网络面板，确认上述图片从 `/bisect-the-game/` 下加载且无 404。

### 创建手动发布工作流

1. 将仓库设为 Public 后，在 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
2. 仓库已提供 [`.github/workflows/pages.yml`](../.github/workflows/pages.yml)，只在手动触发时发布，构建使用所选分支已推送的代码：
3. 在 **Actions → Deploy Bisect → Run workflow** 选择包含该工作流的已验收分支，确认运行。若环境有分支限制，使用获准发布的分支。

```yaml
name: Deploy Bisect

on:
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22.22.2'
      - run: npm install --global pnpm@11.5.3
      - run: pnpm install --frozen-lockfile
      - run: pnpm run typecheck
      - run: pnpm run test
      - run: pnpm exec vite build --base=/bisect-the-game/ --emptyOutDir
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
      - id: deployment
        uses: actions/deploy-pages@v4
```

后续更新重复第 3 步。需要回滚时，在发布分支恢复已验证的代码，提交并重新发布。仓库改名时同步修改本地和工作流中的 `--base`。详见 [GitHub Pages 自定义工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。

## 3. 公网验收与分享

使用手机关闭 Wi-Fi，通过移动网络打开实际部署地址。首次访问用无痕窗口检查冷启动，再用普通窗口检查存档和更新。按当前版本已实现的功能逐项验证。

- [ ] 首页和刷新均可进入游戏。浏览器网络面板中 WASM、Worker、模型、纹理和音频请求成功，响应内容符合文件类型。
- [ ] 桌面鼠标与手机触控均能操作。完成一次摆放、切割和称重，检查横竖屏切换及首次交互后的音频。
- [ ] 在同一浏览器、同一网址刷新后能恢复进度。PWA 提示缓存完成后，断网重开并试玩，再联网验证新版能在退出对局后生效。
- [ ] 记录提交或版本号、部署网址、设备、浏览器、测试结果和已知限制。

**长期试玩请分享生产地址**，例如 `https://cwang0126.github.io/bisect-the-game/` 或 `https://bisect-the-game.pages.dev`，以控制台实际分配为准。预览域名、生产域名和未来的自定义域名各有独立的浏览器存档。换域名前先导出存档，再到新域名导入。

## 4. 故障排查与回滚

| 现象 | 优先检查 |
|---|---|
| 本地通过，云端构建失败 | 对照日志中的 Node.js、pnpm 版本，检查锁文件、未提交的资源和文件名大小写 |
| 首页 404 或白屏 | 检查输出根目录的 `index.html`、Vite 的 `base` 和控制台首条错误。部署在域名根路径时通常用默认的 `/` |
| WASM 或 Worker 加载失败 | 查看请求地址和响应正文。若返回首页 HTML，检查资源路径及打包结果。独立 WASM 文件应返回 `application/wasm` |
| 部分设备仍显示旧版 | 对比无痕窗口和普通窗口，检查 Service Worker 更新状态。清除站点数据可能丢失本地存档，先导出备份 |

GitHub Pages 按第 2C 节重新发布已验证版本。Cloudflare Pages 如需回滚，进入项目的 **Deployments → All deployments**，找到上一次验证通过的生产部署，打开 **… → Rollback to this deployment**。只有仍保留的成功生产部署可作为[回滚目标](https://developers.cloudflare.com/pages/configuration/rollbacks/)。

回滚后重新验证生产网址和已有存档。回滚只切换线上资源，无法撤销设备上的存档迁移或立即替换离线缓存。使用 Git 集成时，还要在生产分支修复或撤销有问题的变更，避免下次构建再次发布故障版本。
