/**
 * 最小 DOM / 事件工具。
 *
 * 不再从 `element-ui/src/utils/*` 深层导入（Element 内部路径不保证稳定），
 * 行为与 Element UI 的 `on` / `off` / `rafThrottle` 保持一致。
 */

export function on(element, event, handler) {
  if (document.addEventListener) {
    if (element && event && handler) {
      element.addEventListener(event, handler, false);
    }
  } else if (element && event && handler) {
    element.attachEvent(`on${event}`, handler);
  }
}

export function off(element, event, handler) {
  if (document.removeEventListener) {
    if (element && event) {
      element.removeEventListener(event, handler, false);
    }
  } else if (element && event) {
    element.detachEvent(`on${event}`, handler);
  }
}

let uid = 0;

/**
 * 按帧节流的函数包装（与 Element UI 的 rafThrottle 行为一致）。
 * @param {Function} fn
 * @returns {Function}
 */
function rafThrottle(fn) {
  let locked = false;
  return function throttled(...args) {
    if (locked) return;
    locked = true;
    const next = () => {
      fn.apply(this, args);
      locked = false;
    };
    if (typeof window !== "undefined" && window.requestAnimationFrame) {
      window.requestAnimationFrame(next);
    } else {
      setTimeout(next, 16);
    }
  };
}

export { rafThrottle };

export function isFirefox() {
  if (typeof navigator === "undefined") return false;
  return /firefox/i.test(navigator.userAgent || "");
}

/** 生成唯一 id（用于 aria / 表单关联等场景） */
export function nextUid(prefix = "file-preview") {
  uid += 1;
  return `${prefix}-${uid}`;
}
