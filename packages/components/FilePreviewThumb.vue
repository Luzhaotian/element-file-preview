<template>
  <div
    class="file-preview-thumb"
    role="button"
    tabindex="0"
    :aria-label="ariaLabel"
    @click="onActivate"
    @keydown.enter.prevent="onActivate"
    @keydown.space.prevent="onActivate"
  >
    <img
      v-if="isImage"
      :src="item.url"
      alt=""
      class="file-preview-thumb__img"
    />
    <video-preview-thumb
      v-else-if="isVideo"
      :url="item.url"
      :poster="item.poster"
    />
    <audio-preview-thumb v-else-if="isAudio" />
    <excel-preview-thumb v-else-if="isExcel" />
    <pdf-preview-thumb
      v-else-if="isPdf"
      :url="item.url"
      :cover-src="item.__thumbCoverSrc || ''"
    />
    <word-preview-thumb v-else-if="isWord" />
    <div v-else class="file-preview-thumb__placeholder" aria-hidden="true" />
  </div>
</template>

<script>
import AudioPreviewThumb from "../type-handlers/thumbs/audio-thumb.vue";
import ExcelPreviewThumb from "../type-handlers/thumbs/excel-thumb.vue";
import PdfPreviewThumb from "../type-handlers/thumbs/pdf-thumb.vue";
import VideoPreviewThumb from "../type-handlers/thumbs/video-thumb.vue";
import WordPreviewThumb from "../type-handlers/thumbs/word-thumb.vue";

const MEDIA_KIND_LABEL = {
  image: "图片",
  video: "视频",
  audio: "音频",
  pdf: "PDF",
  excel: "Excel",
  word: "Word",
};

/**
 * 单格缩略：根据 `item.mediaKind` 渲染图片 / 视频 / 音频 / PDF / Excel / Word。
 * @emits activate 点击或键盘确认时抛出，参数为当前 `item`
 */
export default {
  name: "FilePreviewThumb",
  components: {
    VideoPreviewThumb,
    AudioPreviewThumb,
    ExcelPreviewThumb,
    PdfPreviewThumb,
    WordPreviewThumb,
  },
  props: {
    /** 归一化后的项：{ url, mediaKind, poster?, … } */
    item: {
      type: Object,
      required: true,
      validator(value) {
        return (
          value &&
          typeof value.url === "string" &&
          typeof value.mediaKind === "string"
        );
      },
    },
  },
  computed: {
    isImage() {
      return this.item.mediaKind === "image";
    },
    isVideo() {
      return this.item.mediaKind === "video";
    },
    isAudio() {
      return this.item.mediaKind === "audio";
    },
    isExcel() {
      return this.item.mediaKind === "excel";
    },
    isPdf() {
      return this.item.mediaKind === "pdf";
    },
    isWord() {
      return this.item.mediaKind === "word";
    },
    ariaLabel() {
      const kind = MEDIA_KIND_LABEL[this.item.mediaKind] || "文件";
      const name =
        this.item.name || (this.item.__thumbPdfSourceUrl ? "PDF 文档" : "");
      return name ? `预览${kind}：${name}` : `预览${kind}`;
    },
  },
  methods: {
    onActivate() {
      this.$emit("activate", this.item);
    },
  },
};
</script>

<style scoped>
.file-preview-thumb {
  width: 100%;
  height: 100%;
  cursor: pointer;
  outline: none;
}

.file-preview-thumb:focus-visible {
  box-shadow: inset 0 0 0 2px #409eff;
}

.file-preview-thumb__img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.file-preview-thumb__placeholder {
  width: 100%;
  height: 100%;
  background: #ebeef5;
}
</style>
