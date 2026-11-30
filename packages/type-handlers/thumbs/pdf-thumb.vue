<template>
  <div class="pdf-thumb">
    <img
      v-if="displaySrc"
      class="pdf-thumb__img"
      :src="displaySrc"
      alt="PDF"
      @error="onImgError"
    />
    <div v-else class="pdf-thumb__placeholder">PDF</div>
  </div>
</template>

<script>
import { renderPdfPagesToImages } from "../../utils/pdf-render";

export default {
  name: "PdfPreviewThumb",
  props: {
    url: {
      type: String,
      required: true,
    },
    /**
     * 外部（FilePreview）已渲染好的封面图。有值时直接使用，
     * 避免同一份 PDF 在缩略区被重复渲染。
     */
    coverSrc: {
      type: String,
      default: "",
    },
  },
  data() {
    return {
      renderedCover: "",
      loadingId: 0,
    };
  },
  computed: {
    displaySrc() {
      return this.coverSrc || this.renderedCover;
    },
  },
  watch: {
    url: {
      immediate: true,
      handler() {
        this.loadCover();
      },
    },
    coverSrc() {
      // 父组件补上了封面后，取消本地兜底渲染
      if (this.coverSrc) this.cancel();
    },
  },
  beforeDestroy() {
    this.cancel();
  },
  methods: {
    cancel() {
      this.loadingId += 1;
      if (this._controller) {
        this._controller.abort();
        this._controller = null;
      }
    },
    onImgError() {
      this.renderedCover = "";
    },
    async loadCover() {
      this.cancel();
      if (this.coverSrc) return;
      const id = this.loadingId;
      this.renderedCover = "";
      if (!this.url) return;
      const controller =
        typeof AbortController !== "undefined" ? new AbortController() : null;
      this._controller = controller;
      try {
        // 只渲染封面页：避免大 PDF 每格缩略都整本渲染
        const pages = await renderPdfPagesToImages(this.url, {
          maxPages: 1,
          signal: controller ? controller.signal : null,
        });
        if (id !== this.loadingId) return;
        this.renderedCover = pages[0] ? pages[0].src : "";
      } catch (err) {
        if (id !== this.loadingId) return;
        this.renderedCover = "";
        if (process.env.NODE_ENV !== "production") {
          console.error("[FilePreview][PDF] thumb render failed", err);
        }
      } finally {
        if (this._controller === controller) this._controller = null;
      }
    },
  },
};
</script>

<style scoped>
.pdf-thumb {
  width: 100%;
  height: 100%;
  background: #f5f7fa;
}

.pdf-thumb__img {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
}

.pdf-thumb__placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #909399;
  font-weight: 600;
  letter-spacing: 1px;
}
</style>
