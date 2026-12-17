# Bisect · 部署到 GitHub Pages

[返回 README](../README.md) · [技术设计](TECHNICAL_DESIGN.md) · [测试计划](TEST_PLAN.md)

首版在浏览器内运行渲染、物理、切割和本地多人比赛。GitHub Pages 只需托管静态构建产物。部署成功后，复制分配的免费 HTTPS 地址即可邀请他人试玩，无需购买域名或配置后端。

> **当前版本 0.1.0**　使用 Node.js 22.22.2、pnpm 11.5.3 和 Vite。GitHub 项目站点默认部署到仓库子目录（`/bisect-the-game/`）；0.1.0 已内建子路径资源与 PWA Service Worker 作用域适配。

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

任一步失败就停止发布，避免发布存在回归的产物。打开终端打印的本地地址，按[测试计划](TEST_PLAN.md)运行自动化浏览器测试并完成发布清单核验。

确认预览通过后按 Ctrl+C 停止服务。检查产物中没有密钥、私有测试数据、超大未压缩资源或指向本机的资源地址——前端代码和打包进去的 `VITE_*` 值都可被访问者读取。

```sh
du -sh dist
find dist -type f -size +10M -print
```

第二条命令通常应无输出；若出现超大静态资源，先压缩或拆分模型、纹理与音频，以保证移动端加载速度并满足 GitHub Pages 站点体积要求。

## 2. GitHub Pages 发布（公开仓库）

[GitHub Free 支持公开仓库使用 Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)。按当前远端 `cwang0126/bisect-the-game`，默认发布地址为 `https://cwang0126.github.io/bisect-the-game/`。首次部署成功后以 **Settings → Pages** 显示的网址为准。

### 资源路径与子目录适配

0.1.0 已在 [src/art.ts](../src/art.ts)、[src/main.tsx](../src/main.tsx)、[src/style.css](../src/style.css)、[public/manifest.webmanifest](../public/manifest.webmanifest) 与构建生成的 `sw.js` 中统一通过 `import.meta.env.BASE_URL` 及相对作用域 `./` 加载纹理、海滨背景、图标与离线缓存，直接传入 `--base=/bisect-the-game/` 即可完整运行在 GitHub Pages 子目录下（同时兼容本地开发根路径）。

### 本地模拟项目网址

完成第 1 节的依赖安装和测试后，在仓库根目录执行以下命令。使用独立临时目录，避免混入根路径构建的旧文件。

```sh
out=$(mktemp -d) &&
  pnpm exec vite build --base=/bisect-the-game/ --outDir="$out" &&
  pnpm exec vite preview --base=/bisect-the-game/ --outDir="$out" --port 4173 --strictPort
```

打开 `http://localhost:4173/bisect-the-game/`，完成一次切瓜，再访问 `?logo=origin` 和 `?item=banana&seed=42`。检查网络面板，确认上述图片、WASM 与离线清单均从 `/bisect-the-game/` 下加载且无 404。

### 手动发布工作流

1. 将仓库设为 Public 后，在 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
2. 仓库已提供 [`.github/workflows/pages.yml`](../.github/workflows/pages.yml)，只在手动触发时发布，构建使用所选分支已推送的代码。
3. 在 **Actions → Deploy Bisect → Run workflow** 选择包含该工作流的已验收分支，确认运行。若 `github-pages` 环境配置了分支限制，使用获准发布的分支。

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
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: '22.22.2'
      - run: npm install --global pnpm@11.5.3
      - run: pnpm install --frozen-lockfile
      - run: pnpm run typecheck
      - run: pnpm run test
      - run: pnpm exec vite build --base=/bisect-the-game/ --emptyOutDir
      - uses: actions/upload-pages-artifact@v5
        with:
          path: dist
      - id: deployment
        uses: actions/deploy-pages@v5
```

后续更新重复第 3 步。仓库改名时同步修改本地预览命令和工作流中的 `--base`；若未来绑定自定义域名部署到根路径，将 `--base` 调整为 `/`。详见 [GitHub Pages 自定义工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。

## 3. 公网验收与分享

使用手机关闭 Wi-Fi，通过移动网络打开实际部署地址。首次访问用无痕窗口检查冷启动，再用普通窗口检查存档和更新。按当前版本已实现的功能逐项验证。

- [ ] 首页和刷新均可进入游戏。浏览器网络面板中 WASM、Worker、模型、纹理和音频请求成功，响应内容符合文件类型。
- [ ] 桌面鼠标与手机触控均能操作。完成一次摆放、切割和称重，检查横竖屏切换及首次交互后的音频。
- [ ] 在同一浏览器、同一网址刷新后能恢复进度。PWA 提示缓存完成后，断网重开并试玩，再联网验证新版能在退出对局后生效。
- [ ] 记录提交或版本号、部署网址、设备、浏览器、测试结果和已知限制。

**长期试玩请分享固定生产地址**，例如 `https://cwang0126.github.io/bisect-the-game/`，以 **Settings → Pages** 实际分配为准。不同域名（例如默认 `github.io` 子路径与未来绑定的自定义域名）拥有各自独立的浏览器存档。换域名前请先导出 JSON 存档，再到新域名导入。

## 4. 故障排查与回滚

| 现象 | 优先检查 |
|---|---|
| 本地通过，Actions 构建失败 | 对照工作流日志中的 Node.js、pnpm 版本，检查锁文件、未提交的资源和文件名大小写 |
| 首页 404 或白屏 | 检查 **Settings → Pages** 是否启用 GitHub Actions、`dist/index.html` 是否存在、`--base` 是否与仓库名一致，以及控制台首条错误 |
| WASM 或 Worker 加载失败 | 查看请求地址和响应正文。若返回首页 HTML，检查资源路径及 `--base` 配置。独立 WASM 文件应返回 `application/wasm` |
| 部分设备仍显示旧版 | 对比无痕窗口和普通窗口，检查 Service Worker 更新状态。清除站点数据可能丢失本地存档，先导出备份 |

需要回滚时，在发布分支将代码恢复到上一次通过验收的提交（或从已验证的 tag 切出发布分支），推送后在 **Actions → Deploy Bisect → Run workflow** 重新触发部署。

回滚后重新验证生产网址和已有存档。回滚只切换线上静态资源，无法撤销设备上已完成的存档迁移或立即替换离线缓存；同时请确保主分支上已修复或撤销有问题的变更，避免下次发布再次引入故障。
