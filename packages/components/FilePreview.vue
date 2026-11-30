<template>
  <div
    class="file-preview-gallery"
    :style="{
      gap: `${gap}px`,
    }"
  >
    <div
      v-for="(entry, index) in thumbEntries"
      :key="entry.url + '-' + entry.mediaKind + '-' + index"
      class="file-preview-tile"
      :style="thumbStyle"
    >
      <file-preview-thumb :item="entry" @activate="onThumbActivate" />
    </div>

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
  normalizePreviewItems,
  revokePreviewObjectUrls,
} from "../utils/resolve-items";
import { renderPdfPagesToImages } from "../utils/pdf-render";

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
    thumbEntries() {
      return this.resolvedItems.filter((e) => e.supported && e.mediaKind);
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
    buildThumbItems(supported, pageMap) {
      const coverOnly = this.pdfThumbCoverOnly;
      const items = [];
      supported.forEach((item) => {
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

      // 2) 归一化
      const normalized = normalizePreviewItems(next);
      const supported = [];
      const pdfItems = [];
      normalized.forEach((item) => {
        if (!item.supported || !item.mediaKind) return;
        supported.push(item);
        if (item.mediaKind === "pdf") pdfItems.push(item);
      });
      if (seq !== this.resolveSeq) return;

      // 3) 先渲染基础列表，避免上传项被 PDF 拆页阻塞而“不显示”
      this.pdfPageMap = {};
      this.resolvedItems = this.buildThumbItems(supported, {});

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
          this.resolvedItems = this.buildThumbItems(supported, this.pdfPageMap);
        } catch {
          // 拆页失败则保持 pdf 项可预览（按原始类型）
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
</style>
