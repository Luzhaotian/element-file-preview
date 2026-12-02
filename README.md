# element-file-preview

基于 **Vue 2** 与 **Element UI** 的文件预览小库：缩略图网格 + 全屏层，样式与 `el-image-viewer` 的遮罩与按钮一致。图片、视频、音频、PDF、Excel、Word 排在同一列表中时，**左右切换会按顺序经过全部条目**。

## 特性

- **缩略图**：`FilePreview` 内置 `FilePreviewThumb`，按类型展示图 / 视频 / 音频 / PDF / Excel / Word 格；PDF 缩略格只渲染**封面页**。
- **全屏**：单一 `MediaPreviewViewer` 壳层；图片带与 Element 相近的缩放、旋转、适应/原始尺寸、拖拽与滚轮；视频 / 音频为内嵌控件；PDF 渲染为页面图片列表；Excel 以表格形式预览并支持 Sheet 切换；Word（`.docx`）渲染为 HTML 文档预览。
- **按需加载**：`pdfjs-dist` / `mammoth` / SheetJS 都通过 `import()` 异步加载，主包约 88 KiB（gzip 25 KiB）。
- **可控**：PDF / Excel / Word 的解析器与 worker 地址均可通过 `configurePdf` / `configureExcel` / `configureWord` 覆盖。
- **数据**：传入 `urls` 后由 `normalizePreviewItems` 推断 `type` 与 `mediaKind`；不支持的项在开发环境 `console.warn` 并跳过。
- **类型声明**：内置 `types/index.d.ts`。

## 环境要求

| 依赖       | 版本    |
| ---------- | ------- |
| Vue        | `^2.6`  |
| Element UI | `^2.15` |

内置预览依赖（已在包内声明，按需异步加载）：

- `pdfjs-dist`：PDF 拆页渲染与 worker
- `mammoth`：Word（`.docx`）转 HTML
- Excel 默认使用 SheetJS 官方 CDN 上的 `0.20.x`（npm 上 `xlsx@0.18.x` 存在已知漏洞且不再更新），也可通过 `configureExcel({ parser })` 换成自建解析器

业务项目需引入 **`element-ui/lib/theme-chalk/index.css`**（含 `image` / `image-viewer` 相关样式），否则全屏层按钮与工具条可能无样式。

## 安装

```bash
npm install element-file-preview
```

`element-ui` 与 `vue` 为 **peerDependencies**，请自行安装。

## 快速使用

### 全局注册

```javascript
import Vue from "vue";
import ElementUI from "element-ui";
import "element-ui/lib/theme-chalk/index.css";
import ElementFilePreview from "element-file-preview";

Vue.use(ElementUI);
Vue.use(ElementFilePreview);
```

会注册 **`FilePreview`**、**`FilePreviewThumb`**。为兼容旧代码，同时注册别名 **`FileMediaPreview`**、**`FileImagePreview`**（均指向 `FilePreview`，后续主版本可能移除）。

### 按需引入

```javascript
import { FilePreview, FilePreviewThumb } from "element-file-preview";

export default {
  components: { FilePreview, FilePreviewThumb },
};
```

### 最小示例

```vue
<template>
  <file-preview
    :urls="fileItems"
    :thumb-size="140"
    :gap="16"
    :viewer-z-index="2000"
    :mask-closable="true"
  />
</template>

<script>
import { FilePreview } from "element-file-preview";

export default {
  components: { FilePreview },
  data() {
    return {
      fileItems: [
        { url: "https://example.com/a.png", type: "image/png" },
        { url: "https://example.com/b.jpg" },
        {
          url: "https://example.com/c.mp4",
          type: "video/mp4",
          poster: "https://example.com/c-poster.jpg",
        },
        {
          url: "https://example.com/d.mp3",
          type: "audio/mpeg",
          resetOnClose: false,
        },
        { url: "https://example.com/e.pdf", type: "application/pdf" },
        { url: "https://example.com/f.xlsx" },
        { url: "https://example.com/g.docx" },
      ],
    };
  },
};
</script>
```

## `FilePreview` 属性

| 属性                | 类型       | 默认值   | 说明                                                                                  |
| ------------------- | ---------- | -------- | ------------------------------------------------------------------------------------- |
| `urls`              | `Array`    | （必填） | 见下文「每一项形状」                                                                  |
| `thumbSize`         | `Number`   | `140`    | 缩略格边长（px）                                                                      |
| `gap`               | `Number`   | `16`     | 缩略格间距（px）                                                                      |
| `viewerZIndex`      | `Number`   | `2000`   | 全屏层 z-index                                                                        |
| `maskClosable`      | `Boolean`  | `true`   | 点击遮罩是否关闭全屏（建议写 `:mask-closable="false"`，勿写无绑定的字符串 `"false"`） |
| `pdfThumbCoverOnly` | `Boolean`  | `true`   | PDF 在缩略图区是否仅显示封面页；`false` 时按页显示全部缩略图                          |
| `infinite`          | `Boolean`  | `true`   | 全屏左右切换是否首尾循环                                                              |
| `excelParser`       | `Function` | `null`   | 自定义 Excel 解析器：`parser(arrayBuffer) => sheets`                                  |
| `wordParser`        | `Function` | `null`   | 自定义 Word 解析器：`parser(arrayBuffer, type) => html`                               |
| `showUnsupported`   | `Boolean`  | `true`   | 是否展示「可识别但不支持预览」文件的占位格（zip/txt/pptx 等）                          |

## `urls` 每一项

对象字段：

| 字段            | 必填 | 说明                                                                                                          |
| --------------- | ---- | ------------------------------------------------------------------------------------------------------------- |
| `url`           | 是   | 资源地址                                                                                                      |
| `type`          | 否   | MIME 或扩展语义（如 `image/png`、`video/mp4`）；缺省时从 `name` / URL 推断                                    |
| `poster`        | 否   | 视频封面 / 预览图 URL                                                                                         |
| `resetOnClose`  | 否   | 仅 **视频 / 音频**；默认 `true`：关闭全屏时暂停并 `currentTime = 0`；`false` 时保留进度                       |
| `name`          | 否   | 文件名；`blob:` 等无扩展路径的 URL 可凭此推断类型                                                             |
| `__isObjectUrl` | 否   | 为 `true` 时，`FilePreview` 销毁 / 该项从 `urls` 移除时会 `URL.revokeObjectURL`（见 `previewItemsFromFiles`） |

解析后条目含 `mediaKind`（`image` | `video` | `audio` | `pdf` | `excel` | `word`）等，供内部与 `FilePreviewThumb` 使用。

类型说明：

- **PDF**：支持 URL / Blob，渲染为页图预览。
- **Excel**：支持 `xls/xlsx/xlsm/csv`，全屏渲染为表格并支持 Sheet 切换。
- **Word**：推荐 `docx`；`doc` 受格式限制，当前不直接渲染。

### 本地文件 / Blob（文件流预览）

使用 **`previewItemsFromFiles(files)`**（`files` 为 `File` / `Blob`、`File[]`、`FileList`、`Blob[]` 或 `[{ file }]`，后者可接 `el-upload` 的 `file` 对象）生成可合并进 `urls` 的条目：`url` 为 `URL.createObjectURL` 结果，并设置 **`type`**（优先 `file.type`，否则按扩展名推断）、**`name`**、**`__isObjectUrl: true`**。

本库只释放**自己创建的**对象 URL（`__isObjectUrl === true`）：`FilePreview` 会在 `urls` 中去掉某条时自动 revoke，并在组件销毁时 revoke 仍留在列表中的此类项。业务方自建的 `blob:` 地址不会被误释放；需要手动释放时调用 **`revokePreviewObjectUrls(items)`**（传 `{ onlyOwned: false }` 可释放所有 `blob:`）。

### 不支持预览的文件

上传 ZIP、TXT、PPTX 等无法预览的类型时，条目**不会被丢弃**，而是渲染为显示扩展名与文件名的**占位格**，并保持 `urls` 原始顺序：

- `showUnsupported="false"`：完全不渲染这些条目
- `unsupported` 作用域插槽：完全接管展示逻辑

```vue
<file-preview :urls="items">
  <template #unsupported="{ items, thumbStyle }">
    <a
      v-for="item in items"
      :key="item.url"
      class="my-file"
      :style="thumbStyle"
      :href="item.url"
      :download="item.name"
    >
      {{ item.name }}
    </a>
  </template>
</file-preview>
```

HEIC / HEIF / TIFF 等浏览器无法解码的图片同样会显示为占位格（避免破图），需要预览时可先转码为 JPEG/WebP。

```javascript
import {
  FilePreview,
  previewItemsFromFiles,
  revokePreviewObjectUrls,
} from "element-file-preview";

// 例如 el-upload 的 on-change：file.raw 为 File
const items = previewItemsFromFiles([file.raw]);
this.urls = this.urls.concat(items);
```

### 工具函数（具名导出）

除组件外，入口还导出与类型 / 条目相关的工具（定义见 `packages/utils/resolve-items.js`）：

- **`previewItemsFromFiles`**、**`revokePreviewObjectUrls`**：本地 `File` / `Blob` 与对象 URL 生命周期。
- **`normalizePreviewItems`**、**`inferTypeFromUrl`**、**`inferTypeFromFileName`**、**`mediaKindFromType`**、**`isPreviewSupported`**：可在写入 `urls` 前自行归一化或推断类型。

## 部署 PDF / Excel / Word 资源

### PDF.js worker（重要）

PDF.js 需要单独的 worker 文件。发布包里已附带 **`dist/pdfjs/pdf.worker.min.mjs`**：

```bash
# 把 pdfjs 运行时资源放到业务站点的静态目录（worker + cmaps + standard_fonts + wasm）
cp -r node_modules/element-file-preview/dist/pdfjs public/pdfjs
```

```javascript
import { configurePdf } from "element-file-preview";

configurePdf({
  workerSrc: "/pdfjs/pdf.worker.min.mjs", // 推荐：同源、离线可用
  // cMapUrl: "/pdfjs/cmaps/",              // 含 CJK 等 CID 字体时（不配置会自动探测）
  // standardFontDataUrl: "/pdfjs/standard_fonts/",
  // wasmUrl: "/pdfjs/wasm/",               // 图片解码加速（可选）
});
```

**中文 PDF 文字不显示**：若控制台出现 `Ensure that the 'cMapUrl' API parameter is provided`，说明缺少 cMap，PDF 会渲染成「只剩线条和表格」。本库会按 **站点根 `/pdfjs/cmaps/` → unpkg → jsdelivr** 自动探测，因此只要把 `dist/pdfjs` 部署到站点根即可；放在其他路径时显式配置 `cMapUrl`。

未配置 worker 时的降级顺序：**站点根 `/pdfjs/pdf.worker.min.mjs` → unpkg → jsdelivr → 主线程（fake worker）**。严格 CSP / 内网环境请务必显式配置 `workerSrc`。

### Excel

默认从 `https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs` 异步加载。离线部署可：

```javascript
import * as XLSX from "/path/to/xlsx.mjs";
import { configureExcel } from "element-file-preview";

configureExcel({
  parser: (data) => {
    const workbook = XLSX.read(data, { type: "array" });
    return workbook.SheetNames.map((name) => ({
      name,
      rows: XLSX.utils.sheet_to_json(workbook.Sheets[name], {
        header: 1,
        blankrows: false,
        raw: false,
        defval: "",
      }),
    }));
  },
});
```

也可以通过组件属性 `:excel-parser="parser"` 只对某个实例生效。

### Word

`mammoth` 随包安装，无需额外部署；如需替换解析器：

```javascript
import { configureWord } from "element-file-preview";
configureWord({ parser: (arrayBuffer) => myConverter(arrayBuffer) });
```

## 调试日志

默认静默。排查「上传后文件没出现 / 类型识别不对 / PDF 或表格解析异常」时，给页面 URL 加 `?debug=1`（或在控制台执行 `localStorage.setItem("file-preview-debug", "1")` 后刷新）：

```text
[FilePreview][upload] onNativeFileChange { count, names }
[FilePreview][file]   previewItemsFromFiles { name, size, browserType, resolvedType }
[FilePreview][resolve] urls → resolvedItems { urls, supported, unsupported, items }
[FilePreview][pdf]    探测 cMap { probe, ok } / getDocument { workerSrc, cMapUrl, … }
[FilePreview][excel]  解析失败 { url, error }
[FilePreview][word]   解析失败 { url, type, error }
```

## 全屏预览行为

- 使用 **`MediaPreviewViewer`**（本包内部组件，默认不从 `index` 导出）。
- **顺序**：与 `viewerEntries` 顺序一致；`infinite` 为 `true`（默认）时首尾循环。
- **图片**：底部工具条与快捷键行为对齐 Element `image-viewer` 习惯（含空格切换显示模式、方向键缩放等）。
- **键盘**：`Esc` 关闭；`←` `→` 切换条目；`Tab` 可聚焦关闭 / 上一张 / 下一张按钮。
- **无障碍**：缩略格与全屏控件均有 `role` / `aria-label`，全屏层为 `role="dialog" aria-modal="true"`。

## `FilePreviewThumb`

单格缩略，适合自建列表时复用。

| 属性   | 类型     | 说明                                                                           |
| ------ | -------- | ------------------------------------------------------------------------------ |
| `item` | `Object` | 需含 `url`、`mediaKind`；可选 `poster` 等，与 `normalizePreviewItems` 输出一致 |

事件：**`activate`**，载荷为当前 `item`（点击或 Enter / Space）。

## 源码目录 `packages/`

```
packages/
├── index.js                         # install、具名导出
├── components/
│   ├── FilePreview.vue
│   └── FilePreviewThumb.vue
├── viewer/
│   └── MediaPreviewViewer.vue       # 全屏壳 + 图片工具条 + 多类型 pane
├── type-handlers/
│   ├── thumbs/                      # 视频 / 音频 / PDF / Excel / Word 缩略
│   └── panes/                       # 全屏内图 / 视频 / 音频 / PDF / Excel / Word
└── utils/
    ├── resolve-items.js             # 类型推断与归一化
    ├── pdf-render.js                # PDF 渲染（可配置 worker）
    ├── excel-render.js              # Excel 解析（可配置 parser）
    ├── word-render.js               # Word 渲染（可配置 parser）
    └── dom.js                       # 事件 / rafThrottle 等 DOM 工具
```

## 构建与本地演示

Node 版本以 **`.nvmrc`** 为准（当前 `24.18.0`），`package.json` 的 `engines` 为 `^22.22.2 || >=24.15.0`（受 jsdom / vitest 限制）：

```bash
nvm use          # 切换 .nvmrc 指定的 Node 版本
npm install
npm test         # vitest：归一化、PDF 渲染调度、组件交互
npm run lib      # 输出 dist/（含 dist/pdfjs/worker）
npm run serve    # 演示应用（localhost:5174，会自动拷贝 worker 到 public/pdfjs）
```

开发端口固定为 **5174**（`vue.config.js` 的 `devServer.port`）。webpack-dev-server 4 没有 `strictPort`，端口被占用时会静默顺延；`serve` 前置了 `scripts/check-port.js` 预检，被占用时直接报错并提示占用进程：

```bash
PORT=5175 npm run serve   # 临时换端口
npm run serve:force       # 跳过预检（沿用 vue-cli 自动顺延行为）
```

演示页（`src/App.vue`）在固定网络示例之外，通过 **原生 `<input type="file" multiple>`**（由 `el-button` 触发 `click()`）选择本地文件，使用 **`previewItemsFromFiles`** 生成对象 URL 并拼入 `urls`，用于验证 Blob / 文件流预览与生命周期清理。

## 开发规范

提交时会自动校验（husky 9）：

| 钩子         | 动作                                                                        |
| ------------ | --------------------------------------------------------------------------- |
| `pre-commit` | `lint-staged`：对暂存文件跑 `eslint --fix`，再用 Prettier 格式化            |
| `commit-msg` | `commitlint`：校验提交信息符合 Conventional Commits                          |

提交信息格式 `<type>(<scope>): <subject>`，`type` 限 `feat / fix / docs / style / refactor / perf / test / build / ci / chore / revert`：

```bash
git commit -m "feat(pdf): 缩略图只渲染封面页"
git commit -m "fix(viewer): 图片拖拽偏移被 margin 覆盖"
```

常用命令：

```bash
npm run lint          # ESLint 并自动修复
npm run format        # Prettier 格式化全仓（忽略 .prettierignore）
npm run format:check  # 仅检查格式
git commit --no-verify   # 紧急情况跳过钩子（不建议）
```

编辑器侧：`.vscode/settings.json` 已开启保存时格式化 + ESLint 修复，`.editorconfig` 统一 LF / 2 空格 / 末尾换行（README、CHANGELOG 为手工排版，已加入 `.prettierignore`）。

AI 助手约定见 **`.cursorrules`**：包含项目结构、代码风格、**提交信息规范（描述优先中文）**、常用命令与修改约定。使用 Cursor / Claude Code 等工具时会自动读取。

## 安全说明

- PDF 渲染不启用内嵌脚本执行（pdf.js v6 已移除 eval 路径）。
- Excel 默认解析器指向 SheetJS 官方 CDN 的 `0.20.x`（npm 上的 `xlsx@0.18.5` 存在原型污染 / ReDoS 漏洞且无修复版本）。
- `mammoth` 的 XML 解析依赖通过 `overrides` 固定到已修复版本 `@xmldom/xmldom@^0.9`。

## 链接

- 仓库：<https://github.com/Luzhaotian/element-file-preview>
- 更新日志：[CHANGELOG.md](./CHANGELOG.md)

## 许可证

MIT
