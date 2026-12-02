<template>
  <div id="app" class="page">
    <header class="header">
      <h1 class="title">文件预览</h1>
      <p class="subtitle">
        图片 / 视频 / 音频 / PDF / Excel / Word 统一预览；全屏层与
        <code>el-image-viewer</code>
        样式一致。下方可上传本地文件，使用对象 URL 模拟文件流预览。
      </p>
    </header>

    <section class="toolbar" aria-label="本地上传测试">
      <!-- 原生 file input：避免 el-upload + action="#" 在部分环境下点击/选文件无响应 -->
      <span class="upload-inline">
        <el-button
          size="small"
          type="primary"
          native-type="button"
          @click="openLocalPicker"
        >
          选择本地文件（流 / Blob 预览）
        </el-button>
        <input
          ref="localFileInput"
          class="local-file-input"
          type="file"
          multiple
          accept=".png,.jpg,.jpeg,.gif,.webp,.bmp,.svg,.avif,.heic,.heif,.tif,.tiff,.mp4,.webm,.ogg,.ogv,.mov,.m4v,.mkv,.avi,.mp3,.wav,.m4a,.aac,.flac,.opus,.pdf,.xls,.xlsx,.xlsm,.csv,.tsv,.doc,.docx,.zip,.rar,.7z,.txt,.md"
          @change="onNativeFileChange"
        />
      </span>
      <el-button v-if="localItems.length" size="small" @click="clearLocalBlobs">
        清空本地上传
      </el-button>
    </section>

    <!-- 示例资源与本地文件分区展示：本地选了几个一眼可见 -->
    <section class="block" aria-label="示例媒体">
      <h2 class="block__title">
        示例资源
        <span class="block__badge">{{ sampleFiles.length }}</span>
      </h2>
      <file-preview :urls="sampleFiles" />
    </section>

    <section class="block" aria-label="本地上传">
      <h2 class="block__title">
        本地上传
        <span class="block__badge">{{ localItems.length }}</span>
      </h2>
      <file-preview v-if="localItems.length" :urls="localItems" />
      <p v-else class="block__empty">
        还没有本地文件，点击上方「选择本地文件」即可添加（支持多选 / 多次追加）
      </p>
    </section>

    <p class="hint">
      点击缩略图打开预览；左右键可在当前区块内切换。「本地上传」中的对象 URL
      会在清空或离开页面时自动释放。
    </p>
  </div>
</template>

<script>
import FilePreview from "../packages/components/FilePreview.vue";
import {
  previewItemsFromFiles,
  revokePreviewObjectUrls,
  normalizePreviewItems,
  isPreviewSupported,
} from "../packages/utils/resolve-items";
import { debugLog } from "../packages/utils/debug";

const SAMPLE_FILES = [
  {
    url: "https://picsum.photos/id/1015/1200/800",
    type: "image/jpeg",
    name: "photo-1.jpg",
  },
  {
    url: "https://picsum.photos/id/1025/1200/800",
    name: "photo-2.jpg",
  },
  {
    url: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.webm",
    type: "video/webm",
    name: "flower.webm",
  },
  {
    url: "https://interactive-examples.mdn.mozilla.net/media/cc0-audio/t-rex-roar.mp3",
    type: "audio/mpeg",
    name: "t-rex-roar.mp3",
  },
  {
    url: "https://mozilla.github.io/pdf.js/web/compressed.tracemonkey-pldi-09.pdf",
    type: "application/pdf",
    name: "compressed.tracemonkey-pldi-09.pdf",
  },
  {
    url: "data:text/csv;charset=utf-8,Name,Score%0AAlice,92%0ABob,85%0ACharlie,97",
    type: "text/csv",
    name: "scores.csv",
  },
  {
    url: "https://unpkg.com/mammoth@1.12.0/test/test-data/simple-list.docx",
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    name: "simple-list.docx",
  },
];

export default {
  name: "App",
  components: {
    FilePreview,
  },
  data() {
    return {
      blobItems: [],
    };
  },
  computed: {
    /** 示例区条目（静态，不含本地文件） */
    sampleFiles() {
      return SAMPLE_FILES;
    },
    /** 本地区条目：对象 URL 由本组件持有，清空或销毁时释放 */
    localItems() {
      return this.blobItems;
    },
  },
  beforeDestroy() {
    revokePreviewObjectUrls(this.blobItems);
  },
  methods: {
    openLocalPicker() {
      const input = this.$refs.localFileInput;
      if (input) input.click();
    },
    onNativeFileChange(ev) {
      const input = ev.target;
      if (!input || !input.files || !input.files.length) return;
      const files = Array.from(input.files);
      debugLog("upload", "onNativeFileChange", {
        count: files.length,
        names: files.map((f) => f.name),
      });
      // 先清空 input，避免同一文件重复选择时不触发 change
      input.value = "";
      const items = previewItemsFromFiles(files);
      this.blobItems = this.blobItems.concat(items);
      debugLog("upload", "blobItems updated", {
        added: items.length,
        total: this.blobItems.length,
      });
      // 只为提示文案做一次静默归一化（warn: false，避免与组件内的告警重复）
      const skipped = items.filter(
        (item) =>
          !isPreviewSupported(normalizePreviewItems([item], { warn: false })[0])
      );
      if (skipped.length) {
        this.$message.info(
          `${skipped.length} 个文件暂不支持预览，已显示为占位格：${skipped
            .map((i) => i.name || i.type)
            .join("、")}`
        );
      }
    },
    clearLocalBlobs() {
      revokePreviewObjectUrls(this.blobItems);
      this.blobItems = [];
    },
  },
};
</script>

<style>
html,
body,
#app {
  margin: 0;
  min-height: 100%;
}

.page {
  box-sizing: border-box;
  min-height: 100vh;
  padding: 40px 24px 48px;
  font-family:
    "Helvetica Neue", Helvetica, "PingFang SC", "Hiragino Sans GB",
    "Microsoft YaHei", Arial, sans-serif;
  color: #303133;
  background: #f5f7fa;
}

.header {
  max-width: 720px;
  margin: 0 auto 28px;
  text-align: center;
}

.title {
  margin: 0 0 8px;
  font-size: 22px;
  font-weight: 600;
}

.subtitle {
  margin: 0;
  font-size: 14px;
  line-height: 1.6;
  color: #606266;
}

.subtitle code {
  padding: 1px 6px;
  font-size: 13px;
  background: #ecf5ff;
  color: #409eff;
  border-radius: 4px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 12px;
  max-width: 900px;
  margin: 0 auto 20px;
}

.upload-inline {
  position: relative;
  display: inline-block;
}

.local-file-input {
  position: absolute;
  width: 0;
  height: 0;
  opacity: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
  padding: 0;
  margin: 0;
}

/* 示例 / 本地上传 分区 */
.block {
  max-width: 900px;
  margin: 0 auto 28px;
}

.block__title {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin: 0 0 14px;
  font-size: 15px;
  font-weight: 600;
  color: #303133;
}

.block__badge {
  min-width: 22px;
  padding: 0 7px;
  font-size: 12px;
  font-weight: 500;
  line-height: 20px;
  color: #409eff;
  background: #ecf5ff;
  border-radius: 10px;
}

.block__empty {
  margin: 0;
  padding: 32px 16px;
  font-size: 13px;
  color: #909399;
  text-align: center;
  background: #fff;
  border: 1px dashed #dcdfe6;
  border-radius: 8px;
}

.hint {
  margin: 0;
  text-align: center;
  font-size: 13px;
  color: #909399;
}
</style>
