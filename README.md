# 乌合集

一个练习用作品集站点。纯静态，没有构建步骤，没有后端。

- **方舟市场** —— 末世柜台经营游戏（Windows 单机，HTML + Canvas）
- **期末周** —— 本地优先的选择题练习工具（React + PWA + Electron + Android）
- **文档转题库** —— 把 Word 里的选择题转成期末周能导入的 JSON（纯前端）

## 结构

```
index.html                    乌合集首页（作品 + 工具 + 联系）
404.html                      找不到页面时的兜底页
favicon.ico / icon-*.png      站点图标（"乌"字标）
site.webmanifest              图标与站点信息
robots.txt / .nojekyll        静态托管的小配置
assets/covers/                作品封面
projects/ark/                 方舟市场官网（含视差开场、截图、下载）
projects/finalweek/           期末周介绍页
projects/finalweek/app/       期末周 PWA 本体（可直接在线使用）
tools/docx2json/              文档转题库（上传 .docx，导出 JSON）
download/                     安装包与示例数据（大文件后续走 R2）
docs/                         设计稿、截图、逆向报告
```

> `.nojekyll` 是为了 GitHub Pages：不加的话，Jekyll 会跳过下划线开头的文件。

## 部署

静态托管，根目录就是本站根目录。

- **线上地址**：<https://wuheji.pages.dev>
- Cloudflare Pages：构建命令留空，输出目录填 `/`
- GitHub Pages：直接指向仓库根即可

页面之间的链接全部是**相对路径**，所以放在域名根或子目录都能跑。

`index.html`、`projects/ark/`、`projects/finalweek/` 里的 `og:url` / `og:image` 和 `sitemap.xml` 写死了 `wuheji.pages.dev`，**换域名要一起改**。

## 以后怎么更新

### A. 连了 GitHub（推荐，一次推送就上线）

1. 改 `F:\WuHeji` 里的文件
2. 自检：双击 `docs\本地预览.bat` 看效果，双击 `docs\检查链接.cmd` 查链接
3. 推上去，三种方式任选：
   - **GitHub Desktop**：写一句 Summary → Commit to main → Push
   - **命令行**：`git add -A && git commit -m "改了啥" && git push`
   - **网页**：仓库页 → Add file → Upload files → 拖文件 → Commit（一次最多 100 个文件）
4. Cloudflare → Workers & Pages → 选项目 → **Deployments**，等最新一条变成 `Success`
5. 浏览器 **Ctrl+F5** 强刷

### B. 没连 GitHub（直接上传）

Cloudflare → 项目 → Create deployment → 把 `F:\WuHeji` 整个文件夹拖进去 → Deploy。

### 缓存

同名文件更新后，浏览器可能还拿着旧的：`Ctrl+F5` 就够了。改动大就把文件名带上版本（`ark-cover.jpg` → `ark-cover-2.jpg`），或者在 Cloudflare 的 Caching → Purge Everything 清一次。

### 回滚

Deployments 里对任意一次旧部署点 **Rollback**，十几秒回到那一版。

### 大文件

单文件上限 25 MB。期末周的 Windows 包约 163 MB，走 Cloudflare R2（建好桶后把公开域名给我，我来改链接）；`download/` 里的 APK（6.4 MB）和示例题库放本站没问题。

## 加一个新作品

1. 在 `projects/<名字>/` 放它的介绍页（可复制 `projects/finalweek/` 改）
2. 封面丢进 `assets/covers/`，建议 1400px 宽
3. 在 `index.html` 里复制一张 `<a class="card">`，改封面、标题、描述、标签、链接
4. 如果它有大文件，放 R2，页面里写链接

## 本地预览

页面里用了 `fetch` 和相对子资源，直接双击打开会有跨域问题，必须起一个本地服务：

**最省事**：双击 `docs\本地预览.bat`（起服务 + 自动开浏览器，关掉窗口即停）。

**手动**：

```bash
cd /d F:\WuHeji
python -m http.server 8130
# 然后打开 http://127.0.0.1:8130
```

改完东西想自检链接有没有写错，双击 `docs\检查链接.cmd`。

> 本地用 `http.server` 时访问不存在的地址，看到的是 Python 自带的 404，不是站点的 `404.html`——那是托管平台的兜底行为，本地要看直接开 `/404.html`。

## 一点说明

代码、美术、文案均为自制练习，非商业用途。站内的机构、人物、事件都是虚构的。
