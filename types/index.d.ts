// element-file-preview 类型声明（Vue 2 + Element UI）

import Vue from "vue";

export type MediaKind = "image" | "video" | "audio" | "pdf" | "excel" | "word";

export type TypeSource = "explicit" | "inferred" | "none";

/** 传给 `urls` 的原始条目 */
export interface FilePreviewItem {
  url: string;
  /** MIME 或语义类型（image/png、video/mp4、audio/mpeg、pdf、excel、word…） */
  type?: string;
  /** 文件名，blob: 地址可用它推断类型 */
  name?: string;
  /** 视频封面 / 预览图 */
  poster?: string;
  /** 仅视频 / 音频；默认 true，关闭预览时暂停并回到开头 */
  resetOnClose?: boolean;
  /** 由 `previewItemsFromFiles` 生成时为 true，组件会负责释放对象 URL */
  __isObjectUrl?: boolean;
}

/** 归一化后的条目 */
export interface NormalizedPreviewItem extends FilePreviewItem {
  type: string;
  name: string;
  poster: string;
  resetOnClose: boolean;
  mediaKind: MediaKind | null;
  supported: boolean;
  typeSource: TypeSource;
  __isObjectUrl: boolean;
}

export interface ConfigurePdfOptions {
  workerSrc?: string | null;
  cMapUrl?: string | null;
  standardFontDataUrl?: string | null;
  wasmUrl?: string | null;
  isEvalSupported?: boolean;
}

export interface ConfigureExcelOptions {
  parser?:
    | ((
        data: ArrayBuffer
      ) => Promise<Array<{ name: string; rows: unknown[][] }>>)
    | null;
  cdnUrl?: string | null;
}

export interface ConfigureWordOptions {
  parser?: ((data: ArrayBuffer, type: string) => Promise<string>) | null;
}

export function configurePdf(options?: ConfigurePdfOptions): void;
export function configureExcel(options?: ConfigureExcelOptions): void;
export function configureWord(options?: ConfigureWordOptions): void;
/** 调试日志是否开启（URL ?debug=1 或 localStorage 设置） */
export function isPreviewDebugEnabled(): boolean;

export function inferTypeFromFileName(name: string): string;
export function inferTypeFromUrl(url: string): string;
/** 从文件名取扩展名（小写、不含点）；取不到返回 "" */
export function extensionOf(name: string): string;
export function mediaKindFromType(type: string): MediaKind | null;
export function normalizePreviewItems(
  items: FilePreviewItem[],
  options?: { warn?: boolean }
): NormalizedPreviewItem[];
export function isPreviewSupported(item: NormalizedPreviewItem): boolean;
export function previewItemsFromFiles(
  files:
    | File
    | Blob
    | File[]
    | FileList
    | Blob[]
    | Array<{ file: File | Blob }>,
  options?: { resetOnClose?: boolean }
): Array<
  Required<Pick<FilePreviewItem, "url" | "type" | "name">> & {
    resetOnClose: boolean;
    __isObjectUrl: true;
  }
>;
export function revokePreviewObjectUrls(
  items: Array<{ url?: string; __isObjectUrl?: boolean } | null | undefined>,
  options?: { onlyOwned?: boolean }
): void;

/** `FilePreview` 组件实例 */
export class FilePreview extends Vue {
  urls: FilePreviewItem[];
  thumbSize?: number;
  gap?: number;
  viewerZIndex?: number;
  maskClosable?: boolean;
  pdfThumbCoverOnly?: boolean;
  infinite?: boolean;
  excelParser?: ConfigureExcelOptions["parser"];
  wordParser?: ConfigureWordOptions["parser"];
}

/** `FilePreviewThumb` 组件实例 */
export class FilePreviewThumb extends Vue {
  item: NormalizedPreviewItem;
}

export const FileMediaPreview: typeof FilePreview;
export const FileImagePreview: typeof FilePreview;

declare const plugin: {
  install(vue: typeof Vue): void;
};
export default plugin;
