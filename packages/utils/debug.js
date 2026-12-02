/**
 * 调试日志开关。
 *
 * 默认静默，避免污染业务控制台。排查上传 / 解析问题时开启：
 *   - URL 加 `?debug=1`，或
 *   - 控制台执行 `localStorage.setItem("file-preview-debug", "1")` 后刷新
 *
 * 关闭：URL 加 `?debug=0` 或 `localStorage.removeItem("file-preview-debug")`。
 */

let cachedFlag = null;

function readFlag() {
  if (cachedFlag !== null) return cachedFlag;
  if (typeof window === "undefined") return false;
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get("debug");
    if (fromQuery === "1") {
      cachedFlag = true;
      return true;
    }
    if (fromQuery === "0") {
      cachedFlag = false;
      return false;
    }
    cachedFlag = localStorage.getItem("file-preview-debug") === "1";
  } catch {
    cachedFlag = false;
  }
  return cachedFlag;
}

/** 是否开启调试日志 */
export function isPreviewDebugEnabled() {
  return readFlag();
}

/**
 * 有条件输出 debug 日志；`scope` 用于区分模块，便于在控制台过滤。
 * @param {string} scope
 * @param  {...any} args
 */
export function debugLog(scope, ...args) {
  if (!readFlag()) return;
  // eslint-disable-next-line no-console
  console.debug(`[FilePreview][${scope}]`, ...args);
}
