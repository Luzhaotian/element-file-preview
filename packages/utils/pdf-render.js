/**
 * PDF 渲染（pdfjs-dist 按需动态加载）。
 *
 * 为兼容旧浏览器优先使用 `pdfjs-dist/legacy` 构建，不可用时回退到 standard 构建。
 * 这两个构建都走 `import()`，Webpack / Vue CLI 会把它们拆成独立 chunk，不进入主包。
 *
 * worker 解析顺序：
 *   1. 业务配置的 `workerSrc`（推荐：从 pdfjs-dist 拷到自己的静态目录）
 *   2. 同源静态资源约定：`<baseURL>/pdfjs/pdf.worker.min.mjs`
 *   3. unpkg CDN 兜底
 * 若 worker 完全不可用，会自动退回主线程（fake worker），只是大文件会卡 UI。
 */

import { debugLog } from "./debug";

let pdfjsLibPromise = null;
let workerUrlPromise = null;
let mainThreadWorkerPromise = null;
let pdfAssetsPromise = null;
/** 探测结果缓存；`null` 表示尚未探测 */
let pdfAssets = null;

function ensurePromiseWithResolvers() {
  if (typeof Promise.withResolvers === "function") return;
  Promise.withResolvers = function withResolvers() {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}

function readPdfConfig() {
  if (typeof window === "undefined") return {};
  return window.__FILE_PREVIEW_PDF_CONFIG__ || {};
}

/**
 * 配置 PDF.js 的 worker 与静态资源地址。
 *
 * 推荐做法（离线 / 内网 / 严格 CSP）：
 *   1. 把 `node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs` 拷到静态目录
 *   2. 调用 `configurePdf({ workerSrc: "/static/pdfjs/pdf.worker.min.mjs" })`
 *
 * 不配置时按「同源约定路径 → unpkg → jsdelivr → 主线程」逐级降级。
 *
 * 传入 `null` 清除某一项配置。
 * @param {{
 *   workerSrc?: string|null,
 *   cMapUrl?: string|null,
 *   standardFontDataUrl?: string|null,
 *   wasmUrl?: string|null,
 *   isEvalSupported?: boolean,
 * }} [options]
 */
export function configurePdf(options = {}) {
  if (typeof window === "undefined") return;
  const cfg = { ...(window.__FILE_PREVIEW_PDF_CONFIG__ || {}) };
  ["workerSrc", "cMapUrl", "standardFontDataUrl", "wasmUrl"].forEach((key) => {
    if (!Object.prototype.hasOwnProperty.call(options, key)) return;
    const v = options[key];
    if (v == null || v === "") delete cfg[key];
    else cfg[key] = String(v);
  });
  if (Object.prototype.hasOwnProperty.call(options, "isEvalSupported")) {
    if (typeof options.isEvalSupported === "boolean") {
      cfg.isEvalSupported = options.isEvalSupported;
    } else {
      delete cfg.isEvalSupported;
    }
  }
  window.__FILE_PREVIEW_PDF_CONFIG__ = cfg;
  // 配置变化后需要重新解析 worker / 静态资源
  workerUrlPromise = null;
  pdfAssetsPromise = null;
}

function applyWorkerSrc(lib, workerSrc) {
  if (!lib || !lib.GlobalWorkerOptions) return;
  // 相对路径交给 pdf.js 自己按 location 解析
  lib.GlobalWorkerOptions.workerSrc = workerSrc || "";
}

function absoluteUrl(url) {
  try {
    return new URL(url, document.baseURI).href;
  } catch {
    return url;
  }
}

/**
 * 站点根目录（`/` 的绝对地址）。
 *
 * worker / cMap 这类静态资源通常部署在站点根下，而不是 webpack 产出的 `js/` chunk 目录。
 * `document.currentScript` 在异步 chunk（动态 import）里为 null，用它推导 baseURL 会得到
 * 错误目录（如 `/js/pdfjs/...`），因此同源探测统一以站点根为基准。
 */
function siteRootUrl() {
  if (typeof location === "undefined") return "/";
  return `${location.origin}/`;
}

/** worker 与静态资源共用的「同源约定目录」 */
function sameOriginAssetUrl(file) {
  return absoluteUrl(`${siteRootUrl()}pdfjs/${file}`);
}

function canFetch(url) {
  if (typeof fetch !== "function") return Promise.resolve(false);
  return fetch(url, { method: "GET", headers: { Range: "bytes=0-0" } })
    .then((res) => res.ok)
    .catch(() => false);
}

/** 业务未配置 workerSrc 时，按「同源约定 → CDN」顺序探测可用地址。 */
async function resolveWorkerUrl(lib) {
  const cfg = readPdfConfig();
  if (cfg.workerSrc) return absoluteUrl(cfg.workerSrc);

  const version = (lib && lib.version) || "6.5.438";
  const candidates = [
    // 同源约定：站点根目录下的 pdfjs/（与 copy-pdf-worker.js 的产物路径一致）
    sameOriginAssetUrl("pdf.worker.min.mjs"),
    `https://unpkg.com/pdfjs-dist@${version}/legacy/build/pdf.worker.min.mjs`,
    `https://cdn.jsdelivr.net/npm/pdfjs-dist@${version}/legacy/build/pdf.worker.min.mjs`,
  ];
  for (const url of candidates) {
    // eslint-disable-next-line no-await-in-loop
    if (await canFetch(url)) return url;
  }
  return "";
}

/**
 * 业务未配置 cMap / 标准字体时，按「同源约定 → CDN」探测资源目录。
 *
 * 缺少 cMapUrl 时，未内嵌字体的中文 / 日文 / 韩文 PDF 会渲染成
 * 「只剩线条和表格、文字全部消失」（控制台报 `Ensure that the 'cMapUrl' API parameter is provided`），
 * 因此这里与 worker 一样做自动探测，业务侧零配置也能正常显示 CJK。
 *
 * @returns {Promise<{ cMapUrl: string, standardFontDataUrl: string }>}
 */
async function resolvePdfAssets(lib) {
  const cfg = readPdfConfig();
  const version = (lib && lib.version) || "6.5.438";
  const candidates = [
    // 同源约定：与 worker 同级的 cmaps/ 与 standard_fonts/
    {
      cMapUrl: sameOriginAssetUrl("cmaps/"),
      standardFontDataUrl: sameOriginAssetUrl("standard_fonts/"),
    },
    {
      cMapUrl: `https://unpkg.com/pdfjs-dist@${version}/cmaps/`,
      standardFontDataUrl: `https://unpkg.com/pdfjs-dist@${version}/standard_fonts/`,
    },
    {
      cMapUrl: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${version}/cmaps/`,
      standardFontDataUrl: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${version}/standard_fonts/`,
    },
  ];
  let picked = null;
  for (const candidate of candidates) {
    const probe = `${candidate.cMapUrl}UniGB-UCS2-H.bcmap`;
    // eslint-disable-next-line no-await-in-loop
    const ok = await canFetch(probe);
    debugLog("pdf", "探测 cMap", { probe, ok });
    if (ok) {
      picked = candidate;
      break;
    }
  }
  const assets = {
    cMapUrl: cfg.cMapUrl || (picked ? picked.cMapUrl : ""),
    standardFontDataUrl:
      cfg.standardFontDataUrl || (picked ? picked.standardFontDataUrl : ""),
  };
  pdfAssets = assets;
  return assets;
}

/** worker 不可用时，主线程加载 WorkerMessageHandler（pdf.js 的 fake worker 机制）。 */
function loadMainThreadWorker() {
  if (mainThreadWorkerPromise) return mainThreadWorkerPromise;
  mainThreadWorkerPromise = import(
    /* webpackChunkName: "file-preview-pdf-worker" */ "pdfjs-dist/legacy/build/pdf.worker.mjs"
  )
    .then((mod) => {
      const handler =
        (mod && mod.WorkerMessageHandler) ||
        (mod && mod.default && mod.default.WorkerMessageHandler);
      if (!handler) throw new Error("PDF worker 不可用");
      // pdf.js 通过 globalThis.pdfjsWorker 探测主线程 worker
      globalThis.pdfjsWorker = { WorkerMessageHandler: handler };
      return handler;
    })
    .catch((err) => {
      mainThreadWorkerPromise = null;
      throw err;
    });
  return mainThreadWorkerPromise;
}

async function importPdfLib() {
  const loaders = [
    // 动态 import 使用变量会被 Webpack 拆成异步 chunk，注释需写在 import 参数内部
    () =>
      import(
        /* webpackChunkName: "file-preview-pdfjs-legacy" */ "pdfjs-dist/legacy/build/pdf.mjs"
      ),
    () =>
      import(
        /* webpackChunkName: "file-preview-pdfjs" */ "pdfjs-dist/build/pdf.mjs"
      ),
  ];
  let lastError = null;
  for (const load of loaders) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const mod = await load();
      const lib = mod && mod.default ? mod.default : mod;
      if (lib && typeof lib.getDocument === "function") return lib;
      lastError = new Error("PDF.js 加载失败");
    } catch (err) {
      lastError = err;
      if (process.env.NODE_ENV !== "production") {
        console.warn("[FilePreview][PDF] 构建加载失败，尝试下一个", err);
      }
    }
  }
  throw lastError || new Error("PDF.js 加载失败");
}

async function loadPdfJsLib() {
  if (typeof window === "undefined") {
    throw new Error("PDF 预览仅支持浏览器环境");
  }
  if (window.__FILE_PREVIEW_PDFJS__) return window.__FILE_PREVIEW_PDFJS__;
  if (pdfjsLibPromise) return pdfjsLibPromise;

  ensurePromiseWithResolvers();
  pdfjsLibPromise = importPdfLib()
    .then(async (lib) => {
      if (lib.GlobalWorkerOptions) {
        if (!workerUrlPromise) workerUrlPromise = resolveWorkerUrl(lib);
        if (!pdfAssetsPromise) pdfAssetsPromise = resolvePdfAssets(lib);
        const [workerSrc] = await Promise.all([
          workerUrlPromise,
          pdfAssetsPromise,
        ]);
        applyWorkerSrc(lib, workerSrc);
        if (!workerSrc) {
          await loadMainThreadWorker().catch(() => {});
        }
      }
      window.__FILE_PREVIEW_PDFJS__ = lib;
      return lib;
    })
    .catch((err) => {
      pdfjsLibPromise = null;
      throw err;
    });
  return pdfjsLibPromise;
}

/** 当前生效的 worker 地址（可用于排查部署问题） */
export async function getPdfWorkerUrl() {
  if (typeof window === "undefined") return "";
  const lib = window.__FILE_PREVIEW_PDFJS__;
  if (lib && lib.GlobalWorkerOptions && lib.GlobalWorkerOptions.workerSrc) {
    return lib.GlobalWorkerOptions.workerSrc;
  }
  if (!pdfjsLibPromise) return readPdfConfig().workerSrc || "";
  try {
    const resolvedLib = await loadPdfJsLib();
    return resolvedLib.GlobalWorkerOptions.workerSrc || "";
  } catch {
    return "";
  }
}

function resolveCanvasScale(page) {
  const viewport = page.getViewport({ scale: 1 });
  if (!viewport.width || !viewport.height) return 1;
  const maxSide = 1500;
  const longSide = Math.max(viewport.width, viewport.height);
  return Math.max(1, Math.min(maxSide / longSide, 2));
}

/** 已解析的 cMap / 标准字体地址（可能为空串，表示未探测到） */
function readPdfAssets() {
  if (pdfAssets) return pdfAssets;
  const cfg = readPdfConfig();
  return {
    cMapUrl: cfg.cMapUrl || "",
    standardFontDataUrl: cfg.standardFontDataUrl || "",
  };
}

async function readPdfInput(input) {
  if (input instanceof ArrayBuffer) return input;
  if (ArrayBuffer.isView(input)) {
    return input.buffer.slice(
      input.byteOffset,
      input.byteOffset + input.byteLength
    );
  }
  if (input instanceof Blob) {
    return input.arrayBuffer();
  }
  if (typeof input === "string") {
    return input;
  }
  throw new Error("不支持的 PDF 输入类型");
}

function buildDocumentParams(source) {
  const cfg = readPdfConfig();
  const assets = readPdfAssets();
  const params = {
    ...(source instanceof ArrayBuffer ? { data: source } : { url: source }),
  };
  // 未显式配置时使用自动探测到的同源 / CDN 地址，保证 CJK 文字正常渲染
  const cMapUrl = cfg.cMapUrl || assets.cMapUrl;
  const standardFontDataUrl =
    cfg.standardFontDataUrl || assets.standardFontDataUrl;
  if (cMapUrl) params.cMapUrl = cMapUrl;
  if (standardFontDataUrl) params.standardFontDataUrl = standardFontDataUrl;
  if (cfg.wasmUrl) params.wasmUrl = cfg.wasmUrl;
  // pdfjs-dist 6+ 已移除 eval 渲染路径；仅在显式配置时透传（兼容旧运行时）
  if (typeof cfg.isEvalSupported === "boolean") {
    params.isEvalSupported = cfg.isEvalSupported;
  }
  return params;
}

function toDataUrl(canvas) {
  try {
    return canvas.toDataURL("image/png");
  } catch {
    // 理论上同源 canvas 不会被污染；返回空串由上层降级
    return "";
  }
}

/**
 * 将 PDF 渲染为页图。
 * @param {string|Blob|ArrayBuffer} input PDF 地址 / 文件 / 二进制
 * @param {{ maxPages?: number, pageNumbers?: number[], signal?: AbortSignal, maxSide?: number }} [options]
 *   - `maxPages`：最多渲染多少页（封面缩略图只传 1 即可，避免整本渲染）
 *   - `pageNumbers`：只渲染指定页（1 起）
 *   - `signal`：中断信号；条目被移除或组件销毁时终止渲染
 *   - `maxSide`：单页长边像素上限（默认 1500）
 * @returns {Promise<Array<{ pageNumber: number, src: string, width: number, height: number }>>}
 */
export async function renderPdfPagesToImages(input, options = {}) {
  const { maxPages = Infinity, pageNumbers = null, signal = null } = options;
  if (signal && signal.aborted) return [];
  const pdfjsLib = await loadPdfJsLib();
  // 支持在 pdf.js 已加载后再次 configurePdf({ workerSrc })
  const cfgWorkerSrc = readPdfConfig().workerSrc;
  if (cfgWorkerSrc && pdfjsLib.GlobalWorkerOptions) {
    applyWorkerSrc(pdfjsLib, cfgWorkerSrc);
  }
  if (signal && signal.aborted) return [];
  const source = await readPdfInput(input);
  if (signal && signal.aborted) return [];

  const params = buildDocumentParams(source);
  debugLog("pdf", "getDocument", {
    input: typeof input === "string" ? input : "[binary]",
    workerSrc: pdfjsLib.GlobalWorkerOptions
      ? pdfjsLib.GlobalWorkerOptions.workerSrc
      : "",
    cMapUrl: params.cMapUrl || "",
    standardFontDataUrl: params.standardFontDataUrl || "",
    maxPages,
    pageNumbers,
  });
  const loadingTask = pdfjsLib.getDocument(params);
  const abort = () => {
    try {
      if (typeof loadingTask.destroy === "function") loadingTask.destroy();
    } catch {
      /* ignore */
    }
  };
  if (signal) signal.addEventListener("abort", abort, { once: true });

  let pdfDoc = null;
  const images = [];
  try {
    pdfDoc = await loadingTask.promise;
    if (signal && signal.aborted) return [];
    const total = pdfDoc.numPages;
    let targets;
    if (Array.isArray(pageNumbers) && pageNumbers.length) {
      targets = pageNumbers.filter((n) => n >= 1 && n <= total);
    } else {
      targets = [];
      for (let i = 1; i <= total && targets.length < maxPages; i += 1) {
        targets.push(i);
      }
    }
    for (const pageNumber of targets) {
      if (signal && signal.aborted) break;
      // eslint-disable-next-line no-await-in-loop
      const page = await pdfDoc.getPage(pageNumber);
      if (signal && signal.aborted) break;
      const viewport = page.getViewport({ scale: resolveCanvasScale(page) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext("2d");
      // eslint-disable-next-line no-await-in-loop
      await page.render({ canvasContext: ctx, viewport }).promise;
      images.push({
        pageNumber,
        src: toDataUrl(canvas),
        width: canvas.width,
        height: canvas.height,
      });
      // 释放 canvas 像素缓存，避免多页时内存峰值过高
      canvas.width = 0;
      canvas.height = 0;
    }
    return images;
  } finally {
    if (signal) signal.removeEventListener("abort", abort);
    const closable = pdfDoc || loadingTask;
    if (closable && typeof closable.destroy === "function") {
      try {
        await closable.destroy();
      } catch {
        /* ignore */
      }
    }
  }
}
