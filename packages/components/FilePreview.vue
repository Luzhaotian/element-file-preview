<template>
  <div
    class="file-preview-gallery"
    :style="{
      gap: `${gap}px`,
    }"
  >
    <!-- 按 urls 原始顺序渲染：支持预览的条目用缩略格，
         不支持预览的条目用占位格（避免“上传后文件消失”）。
         若提供 `unsupported` 插槽，则在第一个不支持项的位置一次性交给插槽渲染。 -->
    <template v-for="(entry, index) in galleryEntries">
      <!-- 可预览 -->
      <div
        v-if="entry.supported && entry.mediaKind"
        :key="entryKey(entry, index)"
        class="file-preview-tile"
        :style="thumbStyle"
      >
        <file-preview-thumb :item="entry" @activate="onThumbActivate" />
      </div>

      <!-- 不支持预览，且由自定义插槽接管（只在第一处渲染一次） -->
      <slot
        v-else-if="
          showUnsupported &&
          hasUnsupportedSlot &&
          index === firstUnsupportedIndex
        "
        name="unsupported"
        :items="unsupportedEntries"
        :thumb-style="thumbStyle"
        :display-extension="displayExtension"
      />

      <!-- 不支持预览，默认占位格 -->
      <div
        v-else-if="showUnsupported && !hasUnsupportedSlot"
        :key="entryKey(entry, index)"
        class="file-preview-tile file-preview-tile--unsupported"
        :style="thumbStyle"
        :title="unsupportedTitle(entry)"
      >
        <div class="file-preview-unsupported" role="note">
          <span class="file-preview-unsupported__ext">{{
            displayExtension(entry)
          }}</span>
          <span v-if="entry.name" class="file-preview-unsupported__name">{{
            entry.name
          }}</span>
        </div>
      </div>
    </template>

    <media-preview-viewer
      v-if="viewerVisible"
      :items="viewerEntries"
      :initial-index="viewerIndex"
      :z-index="viewerZIndex"
      :mask-closable="maskClosableEffective"
      :infinite="infinite"
      :excel-parser="excelParser"
      :word-parser="wordParser"
      @close="closeViewer"
    />
  </div>
</template>

<script>
import FilePreviewThumb from "./FilePreviewThumb.vue";
import MediaPreviewViewer from "../viewer/MediaPreviewViewer.vue";
import {
  extensionOf,
  normalizePreviewItems,
  revokePreviewObjectUrls,
} from "../utils/resolve-items";
import { renderPdfPagesToImages } from "../utils/pdf-render";
import { debugLog } from "../utils/debug";

/**
 * 文件预览（图片 / 视频 / 音频 / PDF / Excel / Word）。
 *
 * 数据流：urls → normalizePreviewItems() → 缩略图 / 全屏序列。
 * PDF 会先以「整份文件」出现在缩略区，再异步拆成页条目供全屏逐页切换；
 * 缩略图只渲染封面页，避免大文件整本渲染。
 */
export default {
  name: "FilePreview",
  components: {
    FilePreviewThumb,
    MediaPreviewViewer,
  },
  props: {
    /** 每项为 { url, type?, name?, poster?, resetOnClose?, __isObjectUrl? }；blob URL 建议带 name 或 type 以便推断 */
    urls: {
      type: Array,
      required: true,
      validator(value) {
        return (
          Array.isArray(value) &&
          value.every(
            (item) =>
              item &&
              typeof item === "object" &&
              typeof item.url === "string" &&
              (item.poster == null || typeof item.poster === "string") &&
              (item.name == null || typeof item.name === "string") &&
              (item.type == null || typeof item.type === "string") &&
              (item.resetOnClose == null ||
                typeof item.resetOnClose === "boolean") &&
              (item.__isObjectUrl == null ||
                typeof item.__isObjectUrl === "boolean")
          )
        );
      },
    },
    thumbSize: {
      type: Number,
      default: 140,
    },
    gap: {
      type: Number,
      default: 16,
    },
    viewerZIndex: {
      type: Number,
      default: 2000,
    },
    /** 点击遮罩是否关闭全屏 */
    maskClosable: {
      type: Boolean,
      default: true,
    },
    /** PDF 缩略图区是否仅展示第一页封面；false 时展示全部页 */
    pdfThumbCoverOnly: {
      type: Boolean,
      default: true,
    },
    /** 全屏左右切换是否首尾循环 */
    infinite: {
      type: Boolean,
      default: true,
    },
    /** 自定义 Excel 解析器：parser(arrayBuffer) => sheets */
    excelParser: {
      type: Function,
      default: null,
    },
    /** 自定义 Word 解析器：parser(arrayBuffer, type) => html */
    wordParser: {
      type: Function,
      default: null,
    },
    /**
     * 是否展示「可识别但不支持预览」的占位格（如 zip/txt/pptx）。
     * 默认 true，避免用户上传后看不到文件；false 时这些条目完全不渲染。
     */
    showUnsupported: {
      type: Boolean,
      default: true,
    },
  },
  data() {
    return {
      resolvedItems: [],
      pdfPageMap: {},
      viewerVisible: false,
      viewerIndex: 0,
      prevBodyOverflow: "",
      /** 上一轮 urls 中的 blob: 项（勿用 _ 前缀：Vue 2 不会代理到实例上） */
      prevBlobUrlSnapshot: [],
      resolveSeq: 0,
    };
  },
  computed: {
    thumbStyle() {
      const s = `${this.thumbSize}px`;
      return { width: s, height: s };
    },
    /**
     * 缩略区条目：保留 urls 原始顺序。
     * 图片类且「浏览器无法解码」的格式（HEIC/HEIF/TIFF 等）也按不支持处理，
     * 否则会显示破图。
     */
    galleryEntries() {
      return this.resolvedItems.map((item, index) =>
        Object.assign({}, item, { __index: index })
      );
    },
    thumbEntries() {
      return this.galleryEntries.filter(
        (e) => e.supported && e.mediaKind && !this.isUndecodableImage(e)
      );
    },
    unsupportedEntries() {
      return this.galleryEntries.filter(
        (e) => !e.supported || this.isUndecodableImage(e)
      );
    },
    hasUnsupportedSlot() {
      return !!(this.$scopedSlots && this.$scopedSlots.unsupported);
    },
    firstUnsupportedIndex() {
      const hit = this.galleryEntries.findIndex(
        (e) => !e.supported || this.isUndecodableImage(e)
      );
      return hit < 0 ? -1 : hit;
    },
    viewerEntries() {
      const entries = [];
      this.thumbEntries.forEach((item) => {
        if (item.__thumbPdfSourceUrl) {
          const pages = this.pdfPageMap[item.__thumbPdfSourceUrl] || [];
          if (!pages.length) {
            entries.push(item);
            return;
          }
          pages.forEach((page) => entries.push(page));
          return;
        }
        if (item.mediaKind !== "pdf") {
          entries.push(item);
          return;
        }
        const pages = this.pdfPageMap[item.url] || [];
        if (!pages.length) {
          entries.push(item);
          return;
        }
        pages.forEach((page) => entries.push(page));
      });
      return entries;
    },
    maskClosableEffective() {
      const v = this.maskClosable;
      if (v === false || v === 0) return false;
      if (typeof v === "string" && v.toLowerCase() === "false") return false;
      return true;
    },
  },
  watch: {
    urls: {
      deep: true,
      immediate: true,
      handler(val) {
        this.resolveUrls(val);
      },
    },
  },
  beforeDestroy() {
    this.abortPdfRenders();
    revokePreviewObjectUrls(this.urls || []);
    this.prevBlobUrlSnapshot = [];
    if (this.viewerVisible) {
      document.body.style.overflow = this.prevBodyOverflow;
    }
  },
  methods: {
    entryKey(entry, index) {
      const kind = entry.mediaKind || "unsupported";
      return `${entry.url}-${kind}-${index}`;
    },
    /**
     * 浏览器普遍无法直接解码的图片格式（HEIC/HEIF/TIFF 只在 Safari 等少数环境可用），
     * 这类条目渲染 <img> 会得到破图，因此按“不支持预览”处理占位格。
     */
    isUndecodableImage(entry) {
      if (!entry || entry.mediaKind !== "image") return false;
      const t = String(entry.type || "")
        .toLowerCase()
        .split(";")[0]
        .trim();
      return /^image\/(heic|heif|tiff?)$/.test(t);
    },
    /** 占位格上显示的大写扩展名；识别不出时用 "FILE" */
    displayExtension(entry) {
      const ext =
        extensionOf(entry && entry.name) ||
        extensionOf(entry && entry.url) ||
        (entry && entry.type ? String(entry.type).split("/").pop() : "");
      return ext ? String(ext).toUpperCase() : "FILE";
    },
    unsupportedTitle(entry) {
      const name = (entry && entry.name) || "";
      return name ? `${name}（不支持预览）` : "该文件类型不支持预览";
    },
    /**
     * 按 urls 原始顺序生成缩略区条目。
     * - 不支持预览 / 浏览器无法解码的图片：原样保留（渲染占位格）
     * - PDF：展开为该文件的页面条目（封面模式只取第一页）
     * @param {Array} normalized normalizePreviewItems 的完整输出（含不支持项）
     * @param {Object} pageMap PDF 页缓存
     */
    buildThumbItems(normalized, pageMap) {
      const coverOnly = this.pdfThumbCoverOnly;
      const items = [];
      normalized.forEach((item) => {
        // 不支持预览，或图片类但浏览器无法解码（HEIC/HEIF/TIFF）
        if (!item.supported || !item.mediaKind) {
          items.push(item);
          return;
        }
        if (this.isUndecodableImage(item)) {
          items.push({ ...item, supported: false, mediaKind: null });
          return;
        }
        if (item.mediaKind !== "pdf") {
          items.push(item);
          return;
        }
        const pages = pageMap[item.url] || [];
        if (!pages.length) {
          items.push(item);
          return;
        }
        if (!coverOnly) {
          pages.forEach((page) => items.push(page));
          return;
        }
        // 封面模式：缩略格仍是「PDF 那一项」，但复用第一页渲染结果，避免再渲染一次
        items.push({
          ...item,
          __thumbPdfSourceUrl: item.url,
          __thumbCoverSrc: pages[0].src,
        });
      });
      return items;
    },
    abortPdfRenders() {
      this.resolveSeq += 1;
      if (this._pdfControllers) {
        this._pdfControllers.forEach((c) => c.abort());
        this._pdfControllers = [];
      }
    },
    async resolveUrls(val) {
      this.abortPdfRenders();
      // abortPdfRenders 会自增 seq，这里以自增后的值作为本次解析的令牌
      const seq = this.resolveSeq;
      const next = Array.isArray(val) ? val : [];

      // 1) 释放已从 urls 中移除的、由本库创建的 blob URL
      const nextUrlSet = new Set(
        next.map((u) => u && u.url).filter((url) => typeof url === "string")
      );
      (this.prevBlobUrlSnapshot || []).forEach((item) => {
        if (item && item.url && !nextUrlSet.has(item.url)) {
          revokePreviewObjectUrls([item]);
        }
      });
      // 只记录由本库创建（__isObjectUrl === true）的对象 URL，避免误释放业务方自建的 blob:
      this.prevBlobUrlSnapshot = next
        .filter(
          (u) =>
            u &&
            typeof u.url === "string" &&
            u.url.startsWith("blob:") &&
            u.__isObjectUrl === true
        )
        .map((u) => ({ url: u.url, __isObjectUrl: true }));

      // 2) 归一化；不支持的条目也保留，用于渲染占位格
      const normalized = normalizePreviewItems(next);
      const pdfItems = normalized.filter(
        (item) => item.supported && item.mediaKind === "pdf"
      );
      debugLog("resolve", "urls → resolvedItems", {
        urls: next.length,
        supported: normalized.filter((i) => i.supported).length,
        unsupported: normalized.filter((i) => !i.supported).length,
        items: normalized.map((i) => ({
          name: i.name,
          type: i.type,
          kind: i.mediaKind,
          typeSource: i.typeSource,
        })),
      });
      if (seq !== this.resolveSeq) return;

      // 3) 先渲染基础列表，避免上传项被 PDF 拆页阻塞而“不显示”
      this.pdfPageMap = {};
      this.resolvedItems = this.buildThumbItems(normalized, {});

      // 4) 异步补齐 PDF 页（逐条、可中断）
      if (!pdfItems.length) return;
      this._pdfControllers = [];
      for (const item of pdfItems) {
        const controller =
          typeof AbortController !== "undefined" ? new AbortController() : null;
        if (controller) this._pdfControllers.push(controller);
        try {
          // eslint-disable-next-line no-await-in-loop
          const pages = await renderPdfPagesToImages(item.url, {
            // 封面模式下缩略图只需要第一页；全屏再按需整本渲染
            maxPages: this.pdfThumbCoverOnly ? 1 : Infinity,
            signal: controller ? controller.signal : null,
          });
          if (seq !== this.resolveSeq) return;
          this.pdfPageMap = {
            ...this.pdfPageMap,
            [item.url]: pages.map((page) => ({
              ...item,
              __fromPdf: true,
              __pdfSourceUrl: item.url,
              __pdfPageNumber: page.pageNumber,
              url: page.src,
              name: page.src,
              type: "image/png",
              mediaKind: "image",
              poster: "",
              __isObjectUrl: false,
            })),
          };
          this.resolvedItems = this.buildThumbItems(
            normalized,
            this.pdfPageMap
          );
        } catch (err) {
          // 拆页失败则保持 pdf 项可预览（按原始类型）
          debugLog("pdf", "拆页失败", {
            name: item.name,
            url: item.url,
            error: err && err.message ? err.message : String(err),
          });
          if (seq !== this.resolveSeq) return;
          this.pdfPageMap = { ...this.pdfPageMap, [item.url]: [] };
        }
      }
    },
    onThumbActivate(entry) {
      let i = -1;
      if (entry.__thumbPdfSourceUrl) {
        const sourceUrl = entry.__thumbPdfSourceUrl;
        i = this.viewerEntries.findIndex(
          (e) =>
            e.__pdfSourceUrl === sourceUrl &&
            e.__pdfPageNumber === 1 &&
            e.__fromPdf
        );
        if (i < 0) {
          i = this.viewerEntries.findIndex(
            (e) => e.mediaKind === "pdf" && e.url === sourceUrl
          );
        }
      } else {
        i = this.viewerEntries.findIndex(
          (e) => e.url === entry.url && e.mediaKind === entry.mediaKind
        );
      }
      if (i < 0) return;
      this.openViewer(i);
    },
    openViewer(index) {
      if (index < 0 || index >= this.viewerEntries.length) return;
      this.viewerIndex = index;
      if (!this.viewerVisible) {
        // body 滚动锁定由 MediaPreviewViewer 统一处理
        this.viewerVisible = true;
      }
    },
    closeViewer() {
      this.viewerVisible = false;
    },
  },
};
</script>

<style scoped>
.file-preview-gallery {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
}

.file-preview-tile {
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
  background: #fff;
  flex-shrink: 0;
}

/* 不支持预览的占位格 */
.file-preview-tile--unsupported {
  background: #f5f7fa;
  box-shadow: inset 0 0 0 1px #ebeef5;
  cursor: not-allowed;
}

.file-preview-unsupported {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  height: 100%;
  padding: 8px;
  box-sizing: border-box;
  text-align: center;
}

.file-preview-unsupported__ext {
  font-size: 18px;
  font-weight: 600;
  letter-spacing: 1px;
  color: #909399;
}

.file-preview-unsupported__name {
  max-width: 100%;
  font-size: 12px;
  line-height: 1.4;
  color: #b1b3b8;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  word-break: break-all;
}
</style>
