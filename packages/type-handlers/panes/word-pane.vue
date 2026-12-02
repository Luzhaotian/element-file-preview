<template>
  <div class="word-pane" @click.stop>
    <div v-if="loading" class="word-pane__status">Word 加载中...</div>
    <div v-else-if="error" class="word-pane__status word-pane__status--error">
      Word 加载失败：{{ errorMessage || "未知错误" }}
    </div>
    <div v-else class="word-pane__content" v-html="html"></div>
  </div>
</template>

<script>
import { renderWordToHtml } from "../../utils/word-render";
import { debugLog } from "../../utils/debug";

export default {
  name: "ViewerWordPane",
  props: {
    url: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      default: "",
    },
    /** 自定义解析器（覆盖全局 configureWord 配置） */
    parser: {
      type: Function,
      default: null,
    },
  },
  data() {
    return {
      loading: false,
      error: false,
      errorMessage: "",
      html: "",
      loadingId: 0,
    };
  },
  watch: {
    url: {
      immediate: true,
      handler() {
        this.loadWord();
      },
    },
    type() {
      this.loadWord();
    },
  },
  beforeDestroy() {
    this.abortLoading();
  },
  methods: {
    pause() {},
    resetPlayback() {},
    abortLoading() {
      this.loadingId += 1;
      if (this._controller) {
        this._controller.abort();
        this._controller = null;
      }
    },
    async loadWord() {
      this.abortLoading();
      const id = this.loadingId;
      const controller =
        typeof AbortController !== "undefined" ? new AbortController() : null;
      this._controller = controller;
      this.loading = true;
      this.error = false;
      this.errorMessage = "";
      this.html = "";
      try {
        const html = await renderWordToHtml(this.url, this.type, {
          parser: this.parser,
          signal: controller ? controller.signal : null,
        });
        if (id !== this.loadingId) return;
        this.html = html;
      } catch (err) {
        if (id !== this.loadingId) return;
        this.error = true;
        this.errorMessage =
          err && err.message ? err.message : String(err || "");
        debugLog("word", "解析失败", {
          url: this.url,
          type: this.type,
          error: this.errorMessage,
        });
      } finally {
        if (id === this.loadingId) this.loading = false;
        if (this._controller === controller) this._controller = null;
      }
    },
  },
};
</script>

<style scoped>
.word-pane {
  width: min(1000px, 100%);
  max-height: 100%;
  overflow: auto;
  /* 内容驱动高度：短文档不会撑满整个全屏层 */
  margin: auto;
  box-sizing: border-box;
  padding: 20px 0;
}

.word-pane__content {
  background: #fff;
  color: #303133;
  border-radius: 6px;
  padding: 22px 24px;
  line-height: 1.8;
  overflow-wrap: break-word;
}

/* 约束 mammoth 生成的富文本，避免超宽元素撑破预览层 */
.word-pane__content ::v-deep img {
  max-width: 100%;
  height: auto;
}

.word-pane__content ::v-deep table {
  border-collapse: collapse;
  max-width: 100%;
}

.word-pane__content ::v-deep td,
.word-pane__content ::v-deep th {
  border: 1px solid #ebeef5;
  padding: 6px 8px;
}

.word-pane__status {
  color: #dcdfe6;
  text-align: center;
  margin-top: 40px;
}

.word-pane__status--error {
  color: #f56c6c;
}
</style>
