# 期末周 · 逆向分析报告

> 生成时间：2026-12-14
> 分析对象：`G:\期末周\`（Electron 电脑版 + Android APK + PWA 构建产物）
> 结论先说：**原始 TS 源码无法还原**，但**行为规格可以 100% 还原**，足以重写一份等价工程。

---

## 1. 手上有什么（客观条件）

| 产物 | 内容 | 对逆向的价值 |
|---|---|---|
| `期末周-电脑版\resources\app.asar` | `dist\`（构建后的网页）+ `electron\`（主进程 cjs）+ `package.json` | 只有构建产物 |
| `期末周-手机版\期末周-PWA\期末周-PWA\` | Vite 构建的 PWA，单 chunk `index-BZ_Mm99P.js`（720 KB 压缩后） | 同上 |
| `期末周-Android.apk` | Capacitor 壳 + 同一份 dist | 同上 |

**关键否定证据：**

- 全量搜索 `*.map`：**0 个**；`sourceMappingURL` 在 asar 与 PWA 中均**不存在**。
- `app.asar` 内只有 `dist` / `electron` / `package.json` 三个根节点，无 `src\`、无 `tsconfig`、无 `vite.config`。
- 单 chunk、变量名已压成 `i/n/r/u/h/d/p/S/he/Fe` 等，组件名与类型信息在构建时丢弃。
- 全盘（C 用户目录 / D / E / F / G，深度 3）搜索 `finalweek|期末` 目录：只有构建产物与站点副本，**没有源码工程**。

→ 结论：没有任何"解包即得源码"的路径。React 源码经 esbuild/rollup 压缩后是不可逆的（不是混淆，是信息丢失）。

---

## 2. 已经逆向出来的东西（可直接用于重写）

### 2.1 数据模型（Dexie / IndexedDB）—— 精确

```
DB: FinalWeek
version(1).stores({
  subjects : "id, order, createdAt",
  questions: "id, subjectId, createdAt, updatedAt",
  sessions : "id, subjectId, createdAt",
  settings : "key",
})
```

字段（从导入校验逻辑反推，含默认值）：

```
Subject  { id, name, color, order, createdAt }
Question { id, subjectId, stem, options[], answer(int, >=0), explanation?, image?(dataURL), createdAt, updatedAt }
Session  { id, subjectId, createdAt, total, correct, durationSec, answers[] }
settings { key, value }   // 例：音效开关
```

导入校验规则（bundle 内原逻辑）：
- 学科：必须有 id 和 name；缺则报 `第 N 个学科缺少 id 或名称`
- 题目：必须有 subjectId / stem；选项 ≥ 2；answer 必须是 `0 ≤ answer < options.length` 的整数；否则逐条报错并整体中止
- 导入是**合并**：同 id 覆盖、新 id 追加（文案：`已导入 N 个学科、M 道题目`）

### 2.2 路由

只有两条：`#/quiz`（答题）与 `#/admin`（题库管理）；首页为无 hash 状态。

### 2.3 图片处理

```js
async function compress(file, maxEdge = 1500, quality = 0.84)
```
- 最长边压到 **1500px**，JPEG 质量 **0.84**
- 失败文案：`图片加载失败` / `请选择图片文件`
- 压缩后以 dataURL 存进 IndexedDB 的 `question.image`

### 2.4 备份文件命名

```
期末周题库-YYYYMMDD-HHmm.json
```

### 2.5 界面文案（全量）

369 条中文字符串已导出到 `docs/finalweek-strings.txt`，可直接用于重写时对齐措辞。
从中可以还原出四个页面与全部状态：

- **练习首页**：学科选择 / 题量（5·10·20·30·全部）/ 开始答题 / 最近练习 / 统计卡
- **答题页**：`第 N 题 / 共 M 题`、答题卡、计时、`交卷并批阅`、未答确认（`还有 N 题未作答`）
- **结果页**：正确率、用时、逐题对照、筛选（全部 / 错题 / 未答）、`本题未作答，按答错计入成绩。`
- **题库管理**：`LIBRARY · 题库后台`，三个 tab（题目 / 学科 / 数据）；题目增删改、选项 2–8 个、`点击左侧字母设为正确答案`、学科增删改色、数据导出/导入/清空
- **统计**：`近 30 次平均正确率`、四档掌握度（`50% 以下 重点复习` / `50–69% 待巩固` / `70–84% 良好` / `85% 以上 稳定`）

### 2.6 内置示例数据

示例题库（3 学科 14 题）在 bundle 里也有一份，与 `G:\期末周\示例题库.json` 同构，可直接由 json 重建。

---

## 3. 如果要把源码"拿回来"，三条路

| 方案 | 可行性 | 成本 | 说明 |
|---|---|---|---|
| A. 找原始工程 | 高（如果还存在） | 几分钟 | 用户大概率是在某个 AI 会话 / 另一台设备里生成的；问一句"源码在哪个会话/网盘"最快。也可搜 OneDrive / 微信文件 / 其他硬盘 |
| B. 按本报告重写 | 高 | 中（我 1–2 小时） | 数据结构、文案、交互都已知，重写一份 React+TS+Vite+Dexie 工程，行为对齐；比逆向更干净 |
| C. 反编译 bundle 到可读源码 | **无** | — | 无 sourcemap，压缩后不可逆；只能得到"能跑但不可维护"的等价物，不如 B |

**建议**：先问 A；找不到就 B。B 的产物可以直接替换 `web\projects\finalweek\app\`，并且以后能改。

---

## 4. 与站点部署的关系（R2）

用户计划用 Cloudflare R2 放安装包，因此 `web\` 可以只放静态站，下载走 R2 公网域名：

```
https://<r2-public-domain>/finalweek/FinalWeek-Windows-1.0.0.zip   (163 MB)
https://<r2-public-domain>/finalweek/FinalWeek-Android.apk          (6.4 MB)
https://<r2-public-domain>/finalweek/ark-market-v1.0.zip            (69 KB)
```

改造点（很小）：
- `web\projects\ark\index.html` 的下载按钮 → R2 URL
- `web\projects\finalweek\index.html` 的 APK / 未来 Windows 包 → R2 URL
- 其余页面不动；R2 需开 CORS 或直接 `<a download>` 直链（直链即可，不需要 CORS）

---

## 5. 后期需求：文档（docx）转题库 —— 不需要源码的做法

期末周自带「导入题库 JSON」入口，格式已由 `示例题库.json` 反推确认：

```json
{
  "app": "finalweek",
  "version": 1,
  "exportedAt": 1796618119002,
  "subjects": [
    { "id": "subj-math", "name": "高等数学", "color": "amber", "order": 0, "createdAt": 1796618119002 }
  ],
  "questions": [
    { "id": "q-cs-1", "subjectId": "subj-cs",
      "stem": "在计算机中，$1\\,\\text{KB}$ 等于（ ）",
      "options": ["1000 B", "1024 B", "1024 bit", "8 B"],
      "answer": 1,
      "explanation": "…",
      "createdAt": 1796618182004, "updatedAt": 1796618182004 }
  ],
  "sessions": []
}
```

约束（均从 bundle 校验逻辑还原）：

- `subjects`：`id`、`name` 必填；`color` 只能取 `amber` / `rose` / `sky` / `mint` / `violet` / `ink`；`order` 为序号
- `questions`：`subjectId` 必须指向已存在的学科；`stem` 非空；`options` 至少 2 个（最多 8）；`answer` 是 `0 ≤ answer < options.length` 的整数
- 导入是**合并**：同 id 覆盖，新 id 追加
- 公式用 LaTeX，`$…$` 包裹（KaTeX 渲染）

### 做法：独立「文档转题库」页面（推荐）

`web/tools/docx2json/` 一个静态页，流程：

1. 拖入 `.docx`（docx = zip + xml；浏览器用 `DecompressionStream('deflate-raw')` 解压，`DOMParser` 读 `word/document.xml`，零依赖、零后端）
2. 按规则切题（题号 / 题干 / A–D 选项 / "答案：B" / "解析："）
3. 页面内预览成表格，可改答案、合并解析，标红识别失败的条目
4. 导出与上面完全同构的 JSON
5. 期末周 → 题库管理 → 数据 → 导入

优点：不改期末周、跨平台、以后每学期都能用；输出格式由上面这份契约保证。

### 其他两条路

- **手工**：把 docx 发给我，直接产出 JSON（一次性、量小可行）
- **魔改 asar**：技术上能改 `dist` 里的资源甚至预置数据，但那是构建产物，期末周一升级就全丢，不能作为长期方案

### 对 docx 的排版要求

机器要能读，至少满足其中一种：

- 题干与选项分段落：`1. 题干…` / `A. …` `B. …`
- 或题干后空行、选项同行用 `A.` `B.` 标记
- 答案行：`答案：B` 或 `Answer: B`
- 解析行（可选）：`解析：…`

排版不规整也能救：转换页会把"识别不了的块"原样列出来，人工在页面上补。
