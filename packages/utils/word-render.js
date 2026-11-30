/**
 * Word(.docx) → HTML（mammoth 按需动态加载）。
 *
 * 为了让 lib 构建产物不把 mammoth（及其 XML 解析依赖）打进主包、也便于业务侧
 * 自行提供解析器，这里优先使用业务配置的 parser，其次尝试从包内动态加载。
 */

let mammothPromise = null;

function readWordConfig() {
  if (typeof window === "undefined") return {};
  return window.__FILE_PREVIEW_WORD_CONFIG__ || {};
}

/**
 * 配置 Word 解析器。
 * @param {{ parser?: Function|null }} [options]
 *   - `parser(data: ArrayBuffer, type: string) => Promise<string>`，返回 HTML
 */
export function configureWord(options = {}) {
  if (typeof window === "undefined") return;
  const cfg = { ...(window.__FILE_PREVIEW_WORD_CONFIG__ || {}) };
  if (Object.prototype.hasOwnProperty.call(options, "parser")) {
    if (options.parser) cfg.parser = options.parser;
    else delete cfg.parser;
  }
  window.__FILE_PREVIEW_WORD_CONFIG__ = cfg;
}

async function loadDefaultConverter() {
  if (mammothPromise) return mammothPromise;
  mammothPromise = import(
    /* webpackChunkName: "file-preview-mammoth" */ "mammoth/mammoth.browser"
  )
    .then((mod) => {
      const lib = mod && mod.default ? mod.default : mod;
      if (!lib || typeof lib.convertToHtml !== "function") {
        throw new Error("Word 解析组件不可用（mammoth 加载失败）");
      }
      return (arrayBuffer) =>
        lib.convertToHtml({ arrayBuffer }).then((result) => result.value || "");
    })
    .catch((err) => {
      mammothPromise = null;
      throw err;
    });
  return mammothPromise;
}

async function readWordInput(input) {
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
    const res = await fetch(input);
    if (!res.ok) {
      throw new Error(`Word 下载失败: ${res.status}`);
    }
    return res.arrayBuffer();
  }
  throw new Error("不支持的 Word 输入类型");
}

/**
 * @param {string|Blob|ArrayBuffer} input
 * @param {string} [type] MIME；`application/msword`（.doc）会直接给出提示
 * @param {{ parser?: Function, signal?: AbortSignal }} [options]
 * @returns {Promise<string>} HTML
 */
export async function renderWordToHtml(input, type = "", options = {}) {
  const mime = String(type || "")
    .toLowerCase()
    .split(";")[0]
    .trim();
  if (mime === "application/msword") {
    throw new Error("暂不支持 .doc，请使用 .docx");
  }
  const { signal = null } = options;
  if (signal && signal.aborted) return "";
  const convert =
    (typeof options.parser === "function" && options.parser) ||
    readWordConfig().parser ||
    (await loadDefaultConverter());
  const data = await readWordInput(input);
  if (signal && signal.aborted) return "";
  const html = await convert(data, mime);
  return typeof html === "string" ? html : "";
}
