# 更新日志

本文件记录每次发布时的变更。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [未发布]

### 修复

- **中文 / 日文 / 韩文 PDF 只显示表格和线条、文字全部消失**：pdf.js 缺少 `cMapUrl` 时无法绘制未内嵌字体的 CID 字体（控制台报 `Ensure that the 'cMapUrl' API parameter is provided`）。现在 `renderPdfPagesToImages` 会自动探测 cMap 与标准字体（站点根 `/pdfjs/cmaps/` → unpkg → jsdelivr），业务侧零配置即可正确渲染 CJK。
- **同源 PDF 资源探测路径错误**：动态 `import()` 的异步 chunk 中 `document.currentScript` 为 `null`，原逻辑会拼出 `/js/pdfjs/...` 导致同源探测永远失败、回落到 CDN。现统一以站点根为基准，离线 / 内网环境也能命中同源资源。
- `scripts/copy-pdf-worker.js` 同步拷贝 `cmaps/`、`standard_fonts/`、`wasm/`（此前只拷 worker），`dist/pdfjs/` 为完整可部署目录。

### 新增

- **调试日志开关**：URL 加 `?debug=1` 或 `localStorage.setItem("file-preview-debug", "1")` 后输出上传、类型解析、PDF 资源探测与 Excel / Word 解析失败的详细日志（默认静默）。
- 演示页把「示例资源」与「本地上传」拆成两个独立区块，各自带数量徽标；本地区为空时显示引导提示，避免把「追加到示例列表末尾」误看成「只上传了一个」。

## [1.1.0] - 2026-11-30

### 新增

- **`configurePdf` / `configureExcel` / `configureWord`** 具名导出：可覆盖 PDF worker 与字体 / cMap 资源地址、替换 Excel / Word 解析器，便于内网、离线与严格 CSP 部署。
- **`FilePreview` 新增属性**：`infinite`（首尾循环开关，默认 `true`）、`excelParser`、`wordParser`。
- **`isPreviewSupported`** 工具函数。
- 发布包内附带 **`dist/pdfjs/pdf.worker.min.mjs`**，并提供 `npm run copy:pdf-worker`；库构建会自动拷贝到 `dist/pdfjs/`。
- **`types/index.d.ts`** 类型声明。
- **单元测试（vitest）**：类型推断 / 归一化、PDF 渲染调度（分页、中断、销毁）、组件交互（开关预览、循环切换、对象 URL 生命周期）。
- **`FilePreview` 新增属性 `showUnsupported`**（默认 `true`）与 **`unsupported` 作用域插槽**：控制不支持预览的文件如何展示。
- **提交校验**：`commit-msg` 钩子接入 commitlint（Conventional Commits），`pre-commit` 钩子改为 `eslint --fix` + Prettier 双保险。
- **格式化统一**：新增 `.editorconfig`、`.prettierignore` 细化忽略项；`format` / `format:check` 覆盖全仓，编辑器保存即格式化。
- **AI 协作约定**：新增 `.cursorrules`，沉淀项目结构、代码风格、提交信息规范（中文优先）、常用命令与修改约定。
- **Node 版本锁定**：新增 `.nvmrc`（`24.18.0`），`engines` 收紧为 `^22.22.2 || >=24.15.0`；新增 `npm run setup`（`npm ci` + 拷贝 PDF worker）。
- **开发端口固定**：`devServer.port` 设为 **5174**；新增 `scripts/check-port.js` 启动前预检（端口占用直接失败并提示占用进程），支持 `PORT` 覆盖与 `npm run serve:force` 跳过。

### 变更

- PDF 渲染、Word 渲染、Excel 解析全部改为**动态 `import()`**，主包从数百 KiB 降到约 88 KiB（gzip 25 KiB）。
- `pdfjs-dist` 升级到 **v6**（修复「打开恶意 PDF 可执行任意代码」高危漏洞）。
- Excel 默认解析器改为 **SheetJS 官方 CDN 的 0.20.x**（npm 的 `xlsx@0.18.5` 存在原型污染 / ReDoS 漏洞且无修复版本），并移除 `xlsx` 运行时依赖。
- 通过 `overrides` 将 `mammoth` 的 `@xmldom/xmldom` 固定到已修复的 `^0.9`。
- PDF worker 解析顺序改为 **配置值 → 同源约定路径 → unpkg → jsdelivr → 主线程**，任一 CDN 可用即可，完全离线时自动退回主线程。
- `mediaKindFromType` / `inferTypeFromUrl` 更宽容：忽略 MIME 参数（`;charset=…`）、兼容相对 URL 与 `data:` 无分号形式；`normalizePreviewItems` 输出补充 `name` 与 `__isObjectUrl`，并在 `typeSource` 无法推断时标为 `none`。
- 全屏层统一负责 `body` 滚动锁定（原由 `FilePreview` 负责），多实例下不再互相覆盖。
- 不再从 `element-ui/src/utils/*` 深层导入（改为包内 `utils/dom.js`），避免绑定 Element 内部路径。
- `package.json` 补充 `exports` / `sideEffects` / `engines` / `types`，`files` 增加 `types`。

### 修复

- **PDF 缩略图整本渲染**：`pdfThumbCoverOnly` 为 `true` 时只渲染封面页（原实现会渲染全部页再取第一页）；`FilePreview` 渲染的封面直接传给 `PdfPreviewThumb`，消除重复渲染。
- **PDF 并发渲染竞态**：`urls` 变化 / 组件销毁时通过 `AbortController` 中止进行中的渲染，并及时销毁 `PDFDocumentProxy`。
- **对象 URL 误释放**：`FilePreview` 与 `revokePreviewObjectUrls` 只释放 `__isObjectUrl === true` 的条目，业务方自建 `blob:` 地址不再被误 revoke。
- **全屏内容布局**：短文档（Word / Excel）不再撑满整屏；图片不再被顶到画布顶部（原 `margin: auto` 覆盖了拖拽用的内联 `marginTop`）。
- **`MediaPreviewViewer` 键盘事件**：仅在焦点位于预览层内时响应，避免常驻监听吞掉页面其他输入框的按键。
- **`index` 入口导出** 的类型与运行时保持一致（`normalizePreviewItems` 等此前缺失于 README 与类型声明）。
- 演示页样例资源改为稳定来源（原 `fuss10.elemecdn.com`、`raw.githubusercontent.com` 的 Word 样例多数环境不可达）。
- **上传后文件“消失”**：`FilePreview` 此前会静默丢弃不支持预览的条目（zip/txt/pptx 等），用户上传后看不到文件。现在这些条目会渲染为**占位格**（显示扩展名 + 文件名），并保持 `urls` 原始顺序；可用 `showUnsupported` 关闭，或用 `unsupported` 插槽完全自定义。
- **HEIC/HEIF/TIFF 破图**：浏览器无法解码这些图片时会显示破图，现按“不支持预览”转为占位格。
- 扩展名识别补全：`heic/heif/tif/tiff/jfif`、`mkv/avi/flv/3gp/ts`、`wma/amr/aiff/ape`、`xlsb/ods/tsv`、`odt/rtf`，以及 `zip/rar/7z/txt/md/pptx` 等（可识别但不支持预览）。
- 演示页上传后若含不支持的类型，会用 `$message` 提示数量与文件名；修复同一文件重复选择不触发 `change` 的问题。

### 移除

- 运行时依赖 `xlsx`（改为按需从 CDN 加载或自定义 parser）。

## [1.0.0] - 2026-04-24

### 新增

- 支持 **PDF 预览**：接入 `pdfjs-dist`，可将 PDF 渲染为页图；支持在缩略图区展示封面或全部页（`pdfThumbCoverOnly`）。
- 支持 **Excel 预览**：接入 `xlsx`，支持 `xls/xlsx/xlsm/csv`，全屏以表格渲染并支持多 Sheet 切换。
- 支持 **Word 预览**：接入 `mammoth`，支持 `docx` 转 HTML 预览；`doc` 文件给出兼容提示。
- `FilePreview` 新增属性 **`pdfThumbCoverOnly`**（默认 `true`），可由业务侧控制 PDF 缩略图模式（封面 / 全页）。

### 修复

- 修复“上传文件后列表偶发不显示”问题：`resolveUrls` 改为两阶段更新（先渲染基础列表，再异步补齐 PDF 拆页），避免被慢速 PDF 解析阻塞。
- 修复 PDF worker 初始化报错：为 `pdfjs-dist@5` 显式设置 `GlobalWorkerOptions.workerSrc`。
- 修复 PDF 预览回归：在“缩略图仅封面”模式下，点击封面仍可进入整份 PDF 的全页序列预览。

### 文档

- README 新增 PDF / Excel / Word 能力说明、`pdfThumbCoverOnly` 参数说明与演示更新。

## [0.2.0] - 2026-04-19

### 变更（破坏性）

- 主组件更名为 **`FilePreview`**（文件预览）；仍可通过 **`FileMediaPreview`**、**`FileImagePreview`** 别名引入或全局注册。
- `urls` 为 **`{ url, type?, poster?, name?, resetOnClose?, __isObjectUrl? }` 对象数组**；`type` 可选，缺省时从 URL / `name` 推断，无法识别或不支持预览时在开发环境 `console.warn`，且该条不展示。

### 新增

- 支持 **视频、音频** 预览：全屏层沿用 `el-image-viewer` 遮罩与按钮样式；视频缩略可选 **`poster`**。
- 源码目录整理为 **`packages/components`**、**`packages/viewer`**、**`packages/type-handlers`**、**`packages/utils`**，入口 **`packages/index.js`**。
- **`FilePreview`**：**`maskClosable`**（默认 `true`）；视频 / 音频 **`resetOnClose`**（默认 `true`）。
- **本地 Blob / 文件流**：**`previewItemsFromFiles`**、**`revokePreviewObjectUrls`**；`FilePreview` 在 **`urls` 移除 blob 项或组件销毁时** 对仍占用的 `blob:` 地址调用 `URL.revokeObjectURL`（与 `__isObjectUrl` / `blob:` 检测配合）。
- **`index.js` 具名导出**：`inferTypeFromFileName`、`normalizePreviewItems`、`inferTypeFromUrl`、`mediaKindFromType`（便于业务侧预处理条目）。
- 修复自定义预览层遮罩盖住内容：预览根类名 **`file-preview-viewer`**，并调整遮罩 / 画布 / 控件的 **z-index**。

### 修复

- **`FilePreview`**：`urls` 监听器中用于对比释放对象 URL 的快照**不得**使用 Vue 2 `data()` 的 **`_` 前缀**（此类键不会代理到 `this`），已改为 **`prevBlobUrlSnapshot`**，避免 `forEach` 读到 `undefined`、列表不更新或控制台报错。
- **演示应用**（`src/App.vue`）：本地上传改为 **原生 `input[type=file]`** 由按钮触发，避免 `el-upload` + `action="#"` 在部分环境下点击或选文件无响应。

## [0.1.0] - 2026-04-18

### 新增

- 初始版本：`FileImagePreview` 组件，基于 Element UI `el-image` 展示多图缩略图与点击预览。
- Vue 2 插件入口：`install` 全局注册组件；支持 `export { FileImagePreview }` 按需引入。
