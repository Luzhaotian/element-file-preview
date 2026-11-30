/** 常见图片扩展名 → MIME（用于从 URL 推断） */
const IMAGE_EXT_TO_MIME = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  avif: "image/avif",
};

const VIDEO_EXT_TO_MIME = {
  mp4: "video/mp4",
  webm: "video/webm",
  ogv: "video/ogg",
  mov: "video/quicktime",
  m4v: "video/x-m4v",
};

const AUDIO_EXT_TO_MIME = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  oga: "audio/ogg",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  flac: "audio/flac",
  opus: "audio/opus",
};

const EXCEL_EXT_TO_MIME = {
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xlsm: "application/vnd.ms-excel.sheet.macroEnabled.12",
  csv: "text/csv",
};

const WORD_EXT_TO_MIME = {
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

/** 常见其他类型映射（如 pdf） */
const KNOWN_OTHER_EXT = {
  pdf: "application/pdf",
};

/** 允许显式传入的“语义类型”别名（不区分大小写） */
const TYPE_ALIASES = {
  image: "image",
  img: "image",
  video: "video",
  audio: "audio",
  pdf: "pdf",
  excel: "excel",
  xls: "excel",
  xlsx: "excel",
  csv: "excel",
  word: "word",
  doc: "word",
  docx: "word",
};

/** 去掉 MIME 参数与空白，统一小写 */
function normalizeTypeString(type) {
  if (type == null) return "";
  const s = String(type).trim().toLowerCase();
  if (!s) return "";
  return s.split(";")[0].trim();
}

/** 从文件名中去掉 query / hash / 目录 */
function basenameOf(name) {
  const raw = String(name).replace(/\\/g, "/");
  const noQuery = raw.split("?")[0].split("#")[0];
  return noQuery.split("/").pop() || "";
}

/**
 * 从文件名（可含路径、query、hash）推断 MIME；无法识别返回 "unknown"
 * @param {string} name
 * @returns {string}
 */
export function inferTypeFromFileName(name) {
  if (name == null || typeof name !== "string") return "unknown";
  const base = basenameOf(name.trim());
  const dot = base.lastIndexOf(".");
  if (dot === -1 || dot === base.length - 1) return "unknown";
  const ext = base.slice(dot + 1).toLowerCase();
  if (!ext) return "unknown";
  if (IMAGE_EXT_TO_MIME[ext]) return IMAGE_EXT_TO_MIME[ext];
  if (VIDEO_EXT_TO_MIME[ext]) return VIDEO_EXT_TO_MIME[ext];
  if (AUDIO_EXT_TO_MIME[ext]) return AUDIO_EXT_TO_MIME[ext];
  if (EXCEL_EXT_TO_MIME[ext]) return EXCEL_EXT_TO_MIME[ext];
  if (WORD_EXT_TO_MIME[ext]) return WORD_EXT_TO_MIME[ext];
  if (KNOWN_OTHER_EXT[ext]) return KNOWN_OTHER_EXT[ext];
  return "unknown";
}

/**
 * 从 URL 推断 MIME 或简短类型；无法识别返回 "unknown"
 * @param {string} url
 * @returns {string}
 */
export function inferTypeFromUrl(url) {
  if (url == null || typeof url !== "string") return "unknown";
  const s = url.trim();
  if (!s) return "unknown";

  const lower = s.toLowerCase();
  if (lower.startsWith("data:")) {
    const semi = lower.indexOf(";");
    const comma = lower.indexOf(",");
    const end = semi !== -1 && (comma === -1 || semi < comma) ? semi : comma;
    const mime = end > 5 ? lower.slice(5, end).trim() : "";
    return mime || "unknown";
  }

  let pathname = "";
  try {
    pathname = new URL(s, "http://localhost/").pathname;
  } catch {
    pathname = s.split("?")[0].split("#")[0];
  }

  const base = pathname.split("/").pop() || "";
  return inferTypeFromFileName(base);
}

/**
 * @param {string} type
 * @returns {'image' | 'video' | 'audio' | 'pdf' | 'excel' | 'word' | null}
 */
export function mediaKindFromType(type) {
  const t = normalizeTypeString(type);
  if (!t || t === "unknown") return null;

  if (t === "image" || t.startsWith("image/")) return "image";
  if (t === "video" || t.startsWith("video/")) return "video";
  if (t === "audio" || t.startsWith("audio/")) return "audio";
  if (
    t === "pdf" ||
    t === "application/pdf" ||
    t === "application/x-pdf" ||
    t === "application/acrobat"
  ) {
    return "pdf";
  }
  if (
    t === "excel" ||
    t === "text/csv" ||
    t === "application/csv" ||
    t === "application/vnd.ms-excel" ||
    t === "application/x-msexcel" ||
    t === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    t === "application/vnd.ms-excel.sheet.macroenabled.12"
  ) {
    return "excel";
  }
  if (
    t === "word" ||
    t === "application/msword" ||
    t === "application/vnd.ms-word" ||
    t ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "word";
  }

  if (Object.prototype.hasOwnProperty.call(IMAGE_EXT_TO_MIME, t))
    return "image";
  if (Object.prototype.hasOwnProperty.call(VIDEO_EXT_TO_MIME, t))
    return "video";
  if (Object.prototype.hasOwnProperty.call(AUDIO_EXT_TO_MIME, t))
    return "audio";
  if (Object.prototype.hasOwnProperty.call(EXCEL_EXT_TO_MIME, t))
    return "excel";
  if (Object.prototype.hasOwnProperty.call(WORD_EXT_TO_MIME, t)) return "word";

  return null;
}

/** 判断一个归一化后的条目能否预览 */
export function isPreviewSupported(item) {
  return !!(item && item.supported && item.mediaKind);
}

/** 传入的 type 是否是语义别名（image/video/…），便于回填具体 MIME */
export function expandTypeAlias(type) {
  const t = normalizeTypeString(type);
  return TYPE_ALIASES[t] || t;
}

/**
 * 将本地 File / Blob 文件转为可交给 FilePreview 的条目（`URL.createObjectURL`，适用于文件流 / 本地上传预览）。
 * 返回项带 `__isObjectUrl: true`，便于在卸载时调用 `revokePreviewObjectUrls` 释放内存。
 * @param {File|Blob|File[]|FileList|Blob[]|Array<{file: File|Blob, url?: string}>} files
 * @param {{ resetOnClose?: boolean }} [options]
 * @returns {Array<{ url: string, type: string, name: string, resetOnClose: boolean, __isObjectUrl: boolean }>}
 */
export function previewItemsFromFiles(files, options = {}) {
  const resetOnClose = options.resetOnClose !== false;
  let list;
  if (files instanceof File || files instanceof Blob) {
    list = [files];
  } else {
    // 兼容 el-upload 的 file.raw 数组、以及 { file, url } 形式的包装
    list = Array.from(files || [])
      .map((f) => (f && f.file instanceof Blob ? f.file : f))
      .filter((f) => f instanceof Blob);
  }
  return list.map((blob) => {
    const name = blob instanceof File ? blob.name : "";
    let type = (blob.type || "").trim();
    if (
      !type ||
      type === "application/octet-stream" ||
      type === "application/x-msdownload"
    ) {
      const fromName = inferTypeFromFileName(name);
      if (fromName !== "unknown") type = fromName;
    }
    if (!type) type = "application/octet-stream";
    const url = URL.createObjectURL(blob);
    return {
      url,
      type,
      name,
      resetOnClose,
      __isObjectUrl: true,
    };
  });
}

/**
 * 释放对象 URL。
 * 默认只释放 `__isObjectUrl === true` 的条目（即 `previewItemsFromFiles` 生成的、由本库持有的 URL），
 * 避免误释放业务侧自行创建并复用的 `blob:` 地址；传 `{ onlyOwned: false }` 可释放所有 `blob:`。
 * @param {Array<{ url?: string, __isObjectUrl?: boolean }|null|undefined>} items
 * @param {{ onlyOwned?: boolean }} [options]
 */
export function revokePreviewObjectUrls(items, options = {}) {
  const onlyOwned = options.onlyOwned !== false;
  if (!Array.isArray(items)) return;
  items.forEach((item) => {
    if (!item || typeof item.url !== "string") return;
    if (!item.url.startsWith("blob:")) return;
    if (onlyOwned && item.__isObjectUrl !== true) return;
    try {
      URL.revokeObjectURL(item.url);
    } catch {
      /* ignore */
    }
  });
}

/**
 * @param {Array<{ url: string, type?: string, name?: string, poster?: string, resetOnClose?: boolean, __isObjectUrl?: boolean }>} items
 * @param {{ warn?: boolean }} [options] `warn` 默认在非生产环境为 true
 * @returns {Array<{
 *   url: string,
 *   name: string,
 *   type: string,
 *   mediaKind: 'image'|'video'|'audio'|'pdf'|'excel'|'word'|null,
 *   poster: string,
 *   resetOnClose: boolean,
 *   supported: boolean,
 *   typeSource: 'explicit' | 'inferred' | 'none',
 *   __isObjectUrl: boolean
 * }>}
 */
export function normalizePreviewItems(items, options = {}) {
  if (!Array.isArray(items)) return [];
  const shouldWarn =
    options.warn !== false && process.env.NODE_ENV !== "production";

  return items.map((raw, index) => {
    const url = raw && typeof raw.url === "string" ? raw.url : "";
    const name =
      raw && raw.name != null && typeof raw.name === "string"
        ? raw.name.trim()
        : "";
    const poster =
      raw && raw.poster != null && typeof raw.poster === "string"
        ? raw.poster
        : "";
    const resetOnClose = !(raw && raw.resetOnClose === false);
    let type = raw && raw.type != null ? String(raw.type).trim() : "";
    let typeSource = "explicit";

    // 只写了语义别名（如 "image"）时，尽量补全为具体 MIME，便于 <source>/下载等场景。
    if (type) {
      const expanded = expandTypeAlias(type);
      if (expanded !== normalizeTypeString(type)) type = expanded;
      else if (KNOWN_OTHER_EXT[type.toLowerCase()]) {
        type = KNOWN_OTHER_EXT[type.toLowerCase()];
      }
    }

    if (!type && name) {
      const inferred = inferTypeFromFileName(name);
      if (inferred !== "unknown") {
        type = inferred;
        typeSource = "inferred";
      }
    }

    if (!type) {
      const inferred = inferTypeFromUrl(url);
      if (inferred !== "unknown") {
        type = inferred;
        typeSource = "inferred";
      } else {
        typeSource = "none";
      }
    }

    const mediaKind = mediaKindFromType(type);
    const supported = mediaKind !== null;

    if (!supported && shouldWarn) {
      const reason = !url
        ? "缺少 url"
        : "类型无法识别或当前不支持预览，请为该条传入明确的 type（如 image/png、video/mp4、audio/mpeg）";
      console.warn(`[FilePreview] ${reason}`, {
        index,
        url,
        type,
        typeSource,
      });
    }

    return {
      url,
      name,
      type,
      mediaKind: supported ? mediaKind : null,
      poster,
      resetOnClose,
      supported,
      typeSource,
      __isObjectUrl: !!(raw && raw.__isObjectUrl === true),
    };
  });
}
