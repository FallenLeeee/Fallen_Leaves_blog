# FallenLeaves 的博客

类终端风格的个人博客：夜间终端会话 × 流萤微光。纯静态站点，零构建，直接托管在 GitHub Pages。

## 设计

- **终端会话**：顶部伪 tmux 状态栏（当前节高亮）、`❯ whoami` / `cat about.md` / `ls ~/stack` / `gh --stats` / `ls ~/projects` 命令行分节。除 Hero（`whoami`）外，About / Tech Stack / GitHub / Projects 每个小节都是一扇终端窗口：红黄绿三点标题栏 + `fallenleaves@blog: ~/about.md` 路径 + 深色窗体与描边。
- **背景（沿用线上版本）**：桌面端 Three.js WebGL 全屏点阵网格 + 萤火粒子 + 顶部/角落暗角叠层；移动端与触屏回到 `legacyBg.js` 的 2D 点阵 canvas；右下角保留原始 `firefly.svg` 线稿（桌面 220px、手机 120px，带浮动动画与桌面端鼠标视差）。
- **交互**：Hero 字符依次点亮 + 光标；顶栏 `menu` 菜单（仅桌面端，`回到顶部 / GitHub 主页 / 博客源码`，支持方向键与 Esc）；项目卡恢复“点卡片任意位置预览 README”（链接与 README 正文内不触发收起），也可用 `README` 按钮 / 键盘操作；README 展开/收起带 **0.34s 高度过渡 + 内层淡入上移**（首次展开会等内容就绪再起动画，`prefers-reduced-motion` 下关闭）；`#project-N` 可直接深链到某个项目并自动展开；无加载屏，内容即到即显；无 JS 时所有文案与项目卡片仍完整可读。
- **桌面端隐藏彩蛋**：没有任何界面提示。双击右下角流萤可切换四个终端窗口的拖动（按住窗口标题栏移动，松手保留位置）；再双击锁定。手机端不加载这套逻辑。

## 目录

```text
index.html                 入口；项目卡片为静态 HTML（SEO / 无 JS 兜底）
css/main.css               设计令牌 + 终端组件 + 线上版本背景样式
js/main.js                 交互层 + 背景引导（桌面 Three.js / 移动端 2D）
js/three/                  线上版本的场景模块：core / gridField / fireflies / scrollDirector 等
js/legacyBg.js             移动端 2D 点阵背景
js/ui.js                   旧交互模块（仅复用角落线稿的鼠标视差）
vendor/three/              线上版本的 three.js 与后处理 addons（本地 vendor，不走 CDN）
vendor/marked.min.js       Markdown 解析器（按需加载）
firefly.svg                右下角流萤线稿（页面实际加载）
fonts/                     自托管 JetBrains Mono 可变字体（仅 latin 子集 39 KB，OFL，见 LICENSE.txt）
img/                       站点图标、OG 图
projects-data.js           项目 README 数据（由 sync_portfolio.py 生成；展开时才下载）
md/                        README 源文件
scripts/sync_portfolio.py  从 GitHub 同步 README → md/ + projects-data.js
scripts/sync_stats.py      用 gh api 重烘焙 GitHub 统计并写入 index.html 的 stats 标记之间
manifest.webmanifest       PWA 清单（可添加到主屏幕）
.nojekyll                  关闭 GitHub Pages 的 Jekyll 处理
```

## 本地预览

需要静态服务器（ES Module 不能 `file://` 直接打开）：

```powershell
python -m http.server 5173
# http://127.0.0.1:5173/
```

## 更新内容

```powershell
python scripts/sync_portfolio.py   # 拉取各仓库 README，更新 md/ 与 projects-data.js
python scripts/sync_stats.py       # 重新烘焙 repos / stars / followers / 语言占比（需要 gh 已登录）
```

- 项目卡片上的标题、简介、链接直接写在 `index.html` 的 `.cards` 里；增删项目时改这里，并同步 `scripts/sync_portfolio.py` 的 `PROJECTS`。
- GitHub 统计是**静态快照**（不请求第三方图片、不调 API），想刷新就跑 `sync_stats.py` 再提交；页面上的 `快照 YYYY-MM-DD` 会一起更新。

## 性能（本地无头 Chrome 实测，2026-12-31）

| | 线上旧版 | 当前 |
|---|---|---|
| 桌面首屏传输 | 1410.6 KB / 27 请求 | **1374.8 KB / 19 请求** |
| 移动首屏传输（390@3x） | 679.4 KB / 11 请求 | **664.6 KB / 7 请求** |
| 加载屏阻塞 | 等第三方统计图，实测隐藏于 5.9 s | **无加载屏，FCP 桌面约 0.65 s / 移动约 0.10 s** |
| 第三方请求 | Google Fonts、Vercel 统计图（超时 20 s） | **0** |
| CLS | 0.0024 | **0** |

- 背景已按要求换回线上版本，因此桌面首屏体积回到约 1.37 MB（three.js 676 KB + 原始 firefly.svg 576 KB）；移动端走轻量 2D 点阵约 662 KB。移动端 LCP 约 0.10 s，桌面 FCP 约 0.65 s；无头软件渲染下桌面 three 初始化会有一次约 0.37 s 的长任务。
- 保留的性能收益：去掉 Google Fonts 第三方请求并自托管字体；去掉会阻塞 20 秒的 Vercel 统计图（改为静态烘焙 + `sync_stats.py` 更新）；`marked` 与 README 数据首次展开时才加载；无加载屏。
- README 展开/收起为 `grid-template-rows: 0fr → 1fr` 的 CSS 过渡（实测展开 1→1060→1762→1937→1978→1986px，收起 1986→744→175→37→4→1px），无 JS 逐帧计算。
- 静止与滚动帧间隔约 6 ms（每档 80–100 帧采样）；四档视口展开 README 后仍无横向溢出，所有可点击目标 ≥ 44×44。
- 320 / 390 / 820 / 1440 均已截图回归；`prefers-reduced-motion` 下角落线稿动画关闭、2D 点阵只画静态帧。

## 部署到 GitHub Pages

仓库 **Settings → Pages → Build and deployment → Source 选 “Deploy from a branch” → Branch 选 `main` / `(root)` → Save**。等一两分钟即可通过 `https://<用户名>.github.io/<仓库名>/` 访问。所有资源均为相对路径，子路径部署可用，不需要 Actions 或任何构建步骤。

## 许可

MIT。字体 JetBrains Mono 为 SIL OFL 1.1（`fonts/LICENSE.txt`）；three.js 与 marked 均为 MIT。
