<template>
  <transition name="viewer-fade">
    <div
      ref="wrapper"
      tabindex="-1"
      class="el-image-viewer__wrapper file-preview-viewer"
      role="dialog"
      aria-modal="true"
      :aria-label="currentItem ? currentItemLabel : '文件预览'"
      :style="{ 'z-index': viewerZIndex }"
    >
      <div class="el-image-viewer__mask" @click.self="handleMaskClick"></div>
      <span
        class="el-image-viewer__btn el-image-viewer__close"
        tabindex="0"
        role="button"
        aria-label="关闭"
        @click="hide"
        @keydown.enter.prevent="hide"
        @keydown.space.prevent="hide"
      >
        <i class="el-icon-close"></i>
      </span>
      <template v-if="items.length > 1">
        <span
          class="el-image-viewer__btn el-image-viewer__prev"
          :class="{ 'is-disabled': !infinite && isFirst }"
          tabindex="0"
          role="button"
          aria-label="上一个"
          @click="prev"
          @keydown.enter.prevent="prev"
          @keydown.space.prevent="prev"
        >
          <i class="el-icon-arrow-left"></i>
        </span>
        <span
          class="el-image-viewer__btn el-image-viewer__next"
          :class="{ 'is-disabled': !infinite && isLast }"
          tabindex="0"
          role="button"
          aria-label="下一个"
          @click="next"
          @keydown.enter.prevent="next"
          @keydown.space.prevent="next"
        >
          <i class="el-icon-arrow-right"></i>
        </span>
      </template>
      <div
        v-if="isImageActive"
        class="el-image-viewer__btn el-image-viewer__actions"
        role="toolbar"
        aria-label="图片操作"
      >
        <div class="el-image-viewer__actions__inner">
          <i
            class="el-icon-zoom-out"
            role="button"
            tabindex="0"
            aria-label="缩小"
            @click="handleImageActions('zoomOut')"
            @keydown.enter.prevent="handleImageActions('zoomOut')"
          ></i>
          <i
            class="el-icon-zoom-in"
            role="button"
            tabindex="0"
            aria-label="放大"
            @click="handleImageActions('zoomIn')"
            @keydown.enter.prevent="handleImageActions('zoomIn')"
          ></i>
          <i class="el-image-viewer__actions__divider"></i>
          <i
            :class="imageMode.icon"
            role="button"
            tabindex="0"
            :aria-label="imageModeAriaLabel"
            @click="toggleImageMode"
            @keydown.enter.prevent="toggleImageMode"
          ></i>
          <i class="el-image-viewer__actions__divider"></i>
          <i
            class="el-icon-refresh-left"
            role="button"
            tabindex="0"
            aria-label="逆时针旋转"
            @click="handleImageActions('anticlocelise')"
            @keydown.enter.prevent="handleImageActions('anticlocelise')"
          ></i>
          <i
            class="el-icon-refresh-right"
            role="button"
            tabindex="0"
            aria-label="顺时针旋转"
            @click="handleImageActions('clocelise')"
            @keydown.enter.prevent="handleImageActions('clocelise')"
          ></i>
        </div>
      </div>
      <div
        class="el-image-viewer__canvas media-preview-viewer__canvas"
        @click.self="handleMaskClick"
      >
        <template v-if="currentItem">
          <viewer-image-pane
            v-if="currentItem.mediaKind === 'image'"
            :key="'img-' + currentItem.url"
            ref="activePane"
            :url="currentItem.url"
            :img-style="imageImgStyle"
            @image-load="imageLoading = false"
            @image-error="imageLoading = false"
            @image-mousedown="onImageMouseDown"
          />
          <viewer-video-pane
            v-else-if="currentItem.mediaKind === 'video'"
            :key="'v-' + currentItem.url"
            ref="activePane"
            :url="currentItem.url"
            :poster="currentItem.poster"
          />
          <viewer-audio-pane
            v-else-if="currentItem.mediaKind === 'audio'"
            :key="'a-' + currentItem.url"
            ref="activePane"
            :url="currentItem.url"
          />
          <viewer-excel-pane
            v-else-if="currentItem.mediaKind === 'excel'"
            :key="'e-' + currentItem.url"
            ref="activePane"
            :url="currentItem.url"
            :parser="excelParser"
          />
          <viewer-pdf-pane
            v-else-if="currentItem.mediaKind === 'pdf'"
            :key="'p-' + currentItem.url"
            ref="activePane"
            :url="currentItem.url"
            :page-numbers="
              currentItem.__pdfPageNumber ? [currentItem.__pdfPageNumber] : null
            "
          />
          <viewer-word-pane
            v-else-if="currentItem.mediaKind === 'word'"
            :key="'w-' + currentItem.url"
            ref="activePane"
            :url="currentItem.url"
            :type="currentItem.type"
            :parser="wordParser"
          />
        </template>
      </div>
    </div>
  </transition>
</template>

<script>
import { on, off, rafThrottle, isFirefox } from "../utils/dom";
import ViewerAudioPane from "../type-handlers/panes/audio-pane.vue";
import ViewerExcelPane from "../type-handlers/panes/excel-pane.vue";
import ViewerImagePane from "../type-handlers/panes/image-pane.vue";
import ViewerPdfPane from "../type-handlers/panes/pdf-pane.vue";
import ViewerVideoPane from "../type-handlers/panes/video-pane.vue";
import ViewerWordPane from "../type-handlers/panes/word-pane.vue";

const mousewheelEventName = isFirefox() ? "DOMMouseScroll" : "mousewheel";

const ImageViewMode = {
  CONTAIN: {
    name: "contain",
    icon: "el-icon-full-screen",
  },
  ORIGINAL: {
    name: "original",
    icon: "el-icon-c-scale-to-original",
  },
};

const MEDIA_KIND_LABEL = {
  image: "图片",
  video: "视频",
  audio: "音频",
  pdf: "PDF",
  excel: "Excel",
  word: "Word",
};

let viewerSeed = 0;

export default {
  name: "MediaPreviewViewer",
  components: {
    ViewerImagePane,
    ViewerVideoPane,
    ViewerAudioPane,
    ViewerExcelPane,
    ViewerPdfPane,
    ViewerWordPane,
  },
  props: {
    /** @type {{ url: string, mediaKind: string, poster?: string, resetOnClose?: boolean }[]} */
    items: {
      type: Array,
      default: () => [],
    },
    initialIndex: {
      type: Number,
      default: 0,
    },
    zIndex: {
      type: Number,
      default: 2000,
    },
    maskClosable: {
      type: Boolean,
      default: true,
    },
    appendToBody: {
      type: Boolean,
      default: true,
    },
    /** 是否首尾循环切换 */
    infinite: {
      type: Boolean,
      default: true,
    },
    /** 自定义 Excel 解析器 */
    excelParser: {
      type: Function,
      default: null,
    },
    /** 自定义 Word 解析器 */
    wordParser: {
      type: Function,
      default: null,
    },
  },
  data() {
    return {
      index: this.initialIndex,
      imageMode: ImageViewMode.CONTAIN,
      imageTransform: {
        scale: 1,
        deg: 0,
        offsetX: 0,
        offsetY: 0,
        enableTransition: false,
      },
      imageLoading: false,
      viewerId: `file-preview-viewer-${++viewerSeed}`,
    };
  },
  computed: {
    currentItem() {
      if (!this.items.length) return null;
      const i = Math.min(Math.max(this.index, 0), this.items.length - 1);
      return this.items[i];
    },
    currentItemLabel() {
      if (!this.currentItem) return "文件预览";
      const kind = MEDIA_KIND_LABEL[this.currentItem.mediaKind] || "文件";
      const suffix =
        this.items.length > 1
          ? `（${this.index + 1} / ${this.items.length}）`
          : "";
      return `${kind}预览${suffix}`;
    },
    isImageActive() {
      return !!(this.currentItem && this.currentItem.mediaKind === "image");
    },
    /** 真正参与左右切换的条目（PDF 的单页条目不再单独出现在序列里时仍会走这里） */
    navigableItems() {
      return this.items;
    },
    imageModeAriaLabel() {
      return this.imageMode === ImageViewMode.CONTAIN
        ? "切换为原始尺寸"
        : "切换为适应窗口";
    },
    imageImgStyle() {
      if (!this.isImageActive) return {};
      const { scale, deg, offsetX, offsetY, enableTransition } =
        this.imageTransform;
      const style = {
        transform: `scale(${scale}) rotate(${deg}deg)`,
        transition: enableTransition ? "transform .3s" : "",
        marginLeft: `${offsetX}px`,
        marginTop: `${offsetY}px`,
      };
      if (this.imageMode === ImageViewMode.CONTAIN) {
        style.maxWidth = "100%";
        style.maxHeight = "100%";
      }
      return style;
    },
    isFirst() {
      return this.index === 0;
    },
    isLast() {
      return this.index === this.navigableItems.length - 1;
    },
    viewerZIndex() {
      return this.zIndex;
    },
    maskClosableEffective() {
      const v = this.maskClosable;
      if (v === false || v === 0) return false;
      if (typeof v === "string" && v.toLowerCase() === "false") return false;
      return true;
    },
  },
  watch: {
    initialIndex: {
      immediate: true,
      handler(val) {
        if (typeof val === "number" && val >= 0) {
          this.index = val;
        }
      },
    },
    index() {
      this.pauseMedia();
      this.resetImageTransform();
      if (this.isImageActive) {
        this.imageLoading = true;
      } else {
        this.imageLoading = false;
      }
    },
  },
  created() {
    // 打开预览时需要恢复页面滚动；用实例字段记录而非直接改 body，便于多实例安全退出
    this._prevBodyOverflow = null;
  },
  mounted() {
    this._keyDownHandler = (e) => {
      if (!this.isInsideViewer(e.target) && e.target !== document.body) return;
      this.handleKey(e);
    };
    this._mouseWheelHandler = rafThrottle((e) => {
      if (!this.isImageActive || this.imageLoading) return;
      const delta = e.wheelDelta ? e.wheelDelta : -e.detail;
      if (delta > 0) {
        this.handleImageActions("zoomIn", {
          zoomRate: 0.015,
          enableTransition: false,
        });
      } else {
        this.handleImageActions("zoomOut", {
          zoomRate: 0.015,
          enableTransition: false,
        });
      }
    });
    on(document, "keydown", this._keyDownHandler);
    on(document, mousewheelEventName, this._mouseWheelHandler);
    if (
      this.appendToBody &&
      this.$el &&
      this.$el.parentNode !== document.body
    ) {
      document.body.appendChild(this.$el);
    }
    this._prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    this.$nextTick(() => {
      const w = this.$refs.wrapper;
      if (w) w.focus();
      if (this.isImageActive) this.imageLoading = true;
    });
  },
  destroyed() {
    off(document, "keydown", this._keyDownHandler);
    this._keyDownHandler = null;
    off(document, mousewheelEventName, this._mouseWheelHandler);
    this._mouseWheelHandler = null;
    this.teardownImageDrag();
    if (this._prevBodyOverflow !== null) {
      document.body.style.overflow = this._prevBodyOverflow;
      this._prevBodyOverflow = null;
    }
    if (
      this.appendToBody &&
      this.$el &&
      this.$el.parentNode &&
      this.$el.parentNode === document.body
    ) {
      this.$el.parentNode.removeChild(this.$el);
    }
  },
  methods: {
    isInsideViewer(target) {
      const root = this.$el;
      if (!root || !target) return false;
      return target === root || root.contains(target);
    },
    /** 兼容单测 / 外部调用 */
    onViewerKeydown(e) {
      this.handleKey(e);
    },
    handleKey(e) {
      const keyCode = e.keyCode;
      if (keyCode === 27) {
        e.stopPropagation();
        this.hide();
        return;
      }
      if (keyCode === 37) {
        e.stopPropagation();
        this.prev();
        return;
      }
      if (keyCode === 39) {
        e.stopPropagation();
        this.next();
        return;
      }
      if (this.isImageActive) {
        if (keyCode === 32) {
          e.preventDefault();
          this.toggleImageMode();
        } else if (keyCode === 38) {
          e.preventDefault();
          this.handleImageActions("zoomIn");
        } else if (keyCode === 40) {
          e.preventDefault();
          this.handleImageActions("zoomOut");
        }
      }
    },
    teardownImageDrag() {
      if (this._dragHandler) {
        off(document, "mousemove", this._dragHandler);
        this._dragHandler = null;
      }
      if (this._mouseupHandler) {
        off(document, "mouseup", this._mouseupHandler);
        this._mouseupHandler = null;
      }
      if (this._touchMoveHandler) {
        off(document, "touchmove", this._touchMoveHandler);
        this._touchMoveHandler = null;
      }
      if (this._touchendHandler) {
        off(document, "touchend", this._touchendHandler);
        this._touchendHandler = null;
      }
    },
    hide() {
      this.applyResetBeforeClose();
      this.pauseMedia();
      this.$emit("close");
    },
    applyResetBeforeClose() {
      const item = this.currentItem;
      const pane = this.$refs.activePane;
      if (!item || !pane || item.resetOnClose === false) return;
      if (item.mediaKind !== "video" && item.mediaKind !== "audio") return;
      if (typeof pane.resetPlayback === "function") {
        pane.resetPlayback();
      }
    },
    handleMaskClick() {
      if (this.maskClosableEffective) this.hide();
    },
    prev() {
      const len = this.navigableItems.length;
      if (len <= 1) return;
      if (this.isFirst && !this.infinite) return;
      this.index = (this.index - 1 + len) % len;
    },
    next() {
      const len = this.navigableItems.length;
      if (len <= 1) return;
      if (this.isLast && !this.infinite) return;
      this.index = (this.index + 1) % len;
    },
    pauseMedia() {
      this.$nextTick(() => {
        const pane = this.$refs.activePane;
        if (pane && typeof pane.pause === "function") {
          pane.pause();
        }
      });
    },
    resetImageTransform() {
      this.imageTransform = {
        scale: 1,
        deg: 0,
        offsetX: 0,
        offsetY: 0,
        enableTransition: false,
      };
    },
    toggleImageMode() {
      if (!this.isImageActive || this.imageLoading) return;
      const keys = Object.keys(ImageViewMode);
      const vals = Object.values(ImageViewMode);
      const idx = vals.indexOf(this.imageMode);
      const nextIdx = (idx + 1) % keys.length;
      this.imageMode = ImageViewMode[keys[nextIdx]];
      this.resetImageTransform();
    },
    handleImageActions(action, options = {}) {
      if (!this.isImageActive || this.imageLoading) return;
      const { zoomRate, rotateDeg, enableTransition } = {
        zoomRate: 0.2,
        rotateDeg: 90,
        enableTransition: true,
        ...options,
      };
      const t = this.imageTransform;
      switch (action) {
        case "zoomOut":
          if (t.scale > 0.2) {
            t.scale = parseFloat((t.scale - zoomRate).toFixed(3));
          }
          break;
        case "zoomIn":
          t.scale = parseFloat((t.scale + zoomRate).toFixed(3));
          break;
        case "clocelise":
          t.deg += rotateDeg;
          break;
        case "anticlocelise":
          t.deg -= rotateDeg;
          break;
        default:
          break;
      }
      t.enableTransition = enableTransition;
    },
    onImageMouseDown(e) {
      if (this.imageLoading || e.button !== 0) return;
      this.teardownImageDrag();
      const { offsetX, offsetY } = this.imageTransform;
      const startX = e.pageX;
      const startY = e.pageY;
      this._dragHandler = rafThrottle((ev) => {
        this.imageTransform.offsetX = offsetX + ev.pageX - startX;
        this.imageTransform.offsetY = offsetY + ev.pageY - startY;
      });
      this._mouseupHandler = () => {
        this.teardownImageDrag();
      };
      on(document, "mousemove", this._dragHandler);
      on(document, "mouseup", this._mouseupHandler);
      e.preventDefault();
    },
  },
};
</script>

<style scoped>
.media-preview-viewer__canvas {
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>

<style>
.file-preview-viewer .el-image-viewer__mask {
  z-index: 0;
}

.file-preview-viewer .el-image-viewer__canvas {
  position: relative;
  z-index: 1;
  pointer-events: auto;
}

.file-preview-viewer .el-image-viewer__btn {
  z-index: 2;
}

/* 各类型 pane 限制在画布内，块级内容自行滚动 */
.file-preview-viewer .media-preview-viewer__canvas > * {
  max-width: 100%;
  max-height: 100%;
  min-width: 0;
  box-sizing: border-box;
}

.file-preview-viewer .media-preview-viewer__canvas {
  padding: 0 48px;
  box-sizing: border-box;
  /* 内容居中显示，避免短文档贴在顶部、长文档撑满。
     注意：不要给子元素加 `margin: auto`——图片的 imgStyle 会内联
     marginTop/marginLeft 实现拖拽偏移，会覆盖 auto 导致图片顶到上方。 */
  align-items: center;
  justify-content: center;
}
</style>
