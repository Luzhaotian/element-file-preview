const path = require("path");
const vue = require("@vitejs/plugin-vue2");
const { defineConfig } = require("vitest/config");

module.exports = defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      // 组件用到的 `el-` 图标来自 Element UI 主题，单测里不必真正加载
      "element-ui": path.resolve(__dirname, "tests/stubs/element-ui.js"),
    },
  },
  test: {
    include: ["tests/**/*.test.js"],
    environment: "jsdom",
    restoreMocks: true,
  },
});
