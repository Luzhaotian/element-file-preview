/**
 * Excel 解析（独立模块，按需动态加载）。
 *
 * 默认使用 SheetJS 官方 CDN 上的 0.20.x（npm 上的 `xlsx@0.18.5` 存在已知的
 * 原型污染 / ReDoS 漏洞且已不再更新）。业务侧如不希望走 CDN，可显式传入解析器：
 *
 *   import { configureExcel } from "element-file-preview";
 *   configureExcel({ parser: (data) => ExcelJS... }); // 或自定义 XLSX 实例
 *
 * 或在 `FilePreview` 上使用 `:excel-parser="parser"`。
 */

const SHEETJS_CDN_URL = "https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs";

let sheetjsPromise = null;

function readExcelConfig() {
  if (typeof window === "undefined") return {};
  return window.__FILE_PREVIEW_EXCEL_CONFIG__ || {};
}

/**
 * 配置 Excel 解析器。
 * @param {{ parser?: Function|null, cdnUrl?: string|null }} [options]
 *   - `parser(data: ArrayBuffer) => Promise<Array<{name, rows}>> | Array<{name, rows}>`
 *   - `cdnUrl`：覆盖默认 SheetJS CDN 地址
 */
export function configureExcel(options = {}) {
  if (typeof window === "undefined") return;
  const cfg = { ...(window.__FILE_PREVIEW_EXCEL_CONFIG__ || {}) };
  if (Object.prototype.hasOwnProperty.call(options, "parser")) {
    if (options.parser) cfg.parser = options.parser;
    else delete cfg.parser;
  }
  if (Object.prototype.hasOwnProperty.call(options, "cdnUrl")) {
    if (options.cdnUrl) cfg.cdnUrl = String(options.cdnUrl);
    else delete cfg.cdnUrl;
  }
  window.__FILE_PREVIEW_EXCEL_CONFIG__ = cfg;
}

/**
 * 生成默认解析器（懒加载 SheetJS）。仅在未配置自定义 parser 时调用。
 * 注意：Webpack 无法静态打包这个可选依赖，这里用「隐藏依赖」的写法，
 * 保证未安装 xlsx 时 rollup/webpack 不会报错；运行时按需从 CDN 拉取。
 */
async function loadDefaultParser() {
  if (sheetjsPromise) return sheetjsPromise;
  const cdnUrl = readExcelConfig().cdnUrl || SHEETJS_CDN_URL;
  sheetjsPromise = (async () => {
    let XLSX;
    try {
      // eslint-disable-next-line no-new-func
      const dynamicImport = new Function("u", "return import(u)");
      const mod = await dynamicImport(cdnUrl);
      XLSX = mod && mod.default ? mod.default : mod;
    } catch (err) {
      const error = new Error(
        "Excel 解析组件加载失败，请检查网络或通过 configureExcel({ parser }) 传入解析器"
      );
      error.cause = err;
      throw error;
    }
    if (!XLSX || typeof XLSX.read !== "function") {
      throw new Error("Excel 解析组件不可用（SheetJS 加载失败）");
    }
    return (data) => {
      const workbook = XLSX.read(data, { type: "array" });
      return workbook.SheetNames.map((name) => {
        const sheet = workbook.Sheets[name];
        const rows = XLSX.utils.sheet_to_json(sheet, {
          header: 1,
          blankrows: false,
          raw: false,
          defval: "",
        });
        return { name, rows };
      });
    };
  })();
  sheetjsPromise.catch(() => {
    sheetjsPromise = null;
  });
  return sheetjsPromise;
}

async function readExcelInput(input) {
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
      throw new Error(`Excel 下载失败: ${res.status}`);
    }
    return res.arrayBuffer();
  }
  throw new Error("不支持的 Excel 输入类型");
}

/**
 * 解析 Excel 为 sheets 数据。
 * @param {string|Blob|ArrayBuffer} input
 * @param {{ parser?: Function, signal?: AbortSignal }} [options]
 * @returns {Promise<Array<{ name: string, rows: Array<Array<any>> }>>}
 */
export async function parseExcelSheets(input, options = {}) {
  const { signal = null } = options;
  if (signal && signal.aborted) return [];
  const parser =
    (typeof options.parser === "function" && options.parser) ||
    readExcelConfig().parser ||
    (await loadDefaultParser());
  const data = await readExcelInput(input);
  if (signal && signal.aborted) return [];
  const sheets = await parser(data);
  if (!Array.isArray(sheets)) return [];
  return sheets.map((sheet) => ({
    name: sheet && sheet.name != null ? String(sheet.name) : "",
    rows: sheet && Array.isArray(sheet.rows) ? sheet.rows : [],
  }));
}
