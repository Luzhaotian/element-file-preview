import { debugLog } from "./debug";

/** 常见图片扩展名 → MIME（用于从 URL 推断） */
const IMAGE_EXT_TO_MIME = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  jfif: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  avif: "image/avif",
  heic: "image/heic",
  heif: "image/heif",
  tif: "image/tiff",
  tiff: "image/tiff",
};

const VIDEO_EXT_TO_MIME = {
  mp4: "video/mp4",
  webm: "video/webm",
  ogv: "video/ogg",
  mov: "video/quicktime",
  m4v: "video/x-m4v",
  mkv: "video/x-matroska",
  avi: "video/x-msvideo",
  flv: "video/x-flv",
  "3gp": "video/3gpp",
  ts: "video/mp2t",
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
  wma: "audio/x-ms-wma",
  amr: "audio/amr",
  aiff: "audio/aiff",
  ape: "audio/x-ape",
};

const EXCEL_EXT_TO_MIME = {
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xlsm: "application/vnd.ms-excel.sheet.macroEnabled.12",
  xlsb: "application/vnd.ms-excel.sheet.binary.macroEnabled.12",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  csv: "text/csv",
  tsv: "text/tab-separated-values",
};

const WORD_EXT_TO_MIME = {
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  odt: "application/vnd.oasis.opendocument.text",
  rtf: "application/rtf",
};

/** 其他常见文档类型（PDF 之外，渲染路径由上层决定） */
const KNOWN_OTHER_EXT = {
  pdf: "application/pdf",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  md: "text/markdown",
  json: "application/json",
  js: "text/javascript",
  html: "text/html",
  xml: "application/xml",
  // 压缩包 / 归档：不支持预览，但文件名与类型可正常推断，便于上层自行处理
  zip: "application/zip",
  rar: "application/vnd.rar",
  "7z": "application/x-7z-compressed",
  gz: "application/gzip",
  tar: "application/x-tar",
  bz2: "application/x-bzip2",
  xz: "application/x-xz",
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
 * 从文件名取扩展名（小写、不含点）；取不到返回 ""。
 * 供业务侧自行识别“不支持预览但需要展示”的文件时使用。
 * @param {string} name
 * @returns {string}
 */
export function extensionOf(name) {
  if (name == null || typeof name !== "string") return "";
  const raw = name.trim();
  // blob:/data: 这类 URL 没有可用的路径扩展名，直接跳过
  if (/^(blob|data):/i.test(raw)) return "";
  const base = basenameOf(raw);
  const dot = base.lastIndexOf(".");
  if (dot === -1 || dot === base.length - 1) return "";
  return base.slice(dot + 1).toLowerCase();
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
    const browserType = (blob.type || "").trim();
    let type = browserType;
    // 浏览器常把 zip/heic 等报成 octet-stream（或空字符串），此时扩展名推断更可信
    if (!type || /^(application|binary)\/octet-stream$/i.test(type)) {
      const fromName = inferTypeFromFileName(name);
      if (fromName !== "unknown") type = fromName;
    }
    if (!type) type = "application/octet-stream";
    debugLog("file", "previewItemsFromFiles", {
      name,
      size: blob.size,
      browserType,
      resolvedType: type,
    });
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
      // 能推断出具体 MIME 的是「可识别但不支持预览」（如 zip/txt/pptx），
      // 完全推断不出的才是类型未知，提示文案区分开。
      const recognized = !!(type && type !== "unknown");
      const reason = !url
        ? "缺少 url"
        : recognized
          ? "该文件可识别，但当前不支持预览（将显示占位格，可用 unsupported 插槽自定义）"
          : "类型无法识别，请为该条传入明确的 type（如 image/png、video/mp4、audio/mpeg）";
      console.warn(`[FilePreview] ${reason}`, {
        index,
        url,
        name,
        type,
        typeSource,
        reason: recognized ? "unsupported-type" : "unknown-type",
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
