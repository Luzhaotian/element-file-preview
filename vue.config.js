const { defineConfig } = require("@vue/cli-service");
const path = require("path");

// PDF.js 的构建产物包含 `import.meta` 等语法，不能让 Babel 二次转译。
const PDFJS_DIR = path.resolve(__dirname, "node_modules/pdfjs-dist");

module.exports = defineConfig({
  transpileDependencies: true,
  lintOnSave: false,
  css: {
    // 库产物内联样式，宿主只需引入 Element UI 主题
    extract: false,
  },
  // lib 构建产物不需要 sourcemap（否则 dist 体积会翻好几倍）
  productionSourceMap: false,
  devServer: {
    // 固定开发端口（webpack-dev-server 4 无 strictPort 选项；
    // 若 5174 已被占用，vue-cli 会自动顺延到下一个空闲端口）
    port: 5174,
  },
  pages: {
    index: {
      entry: "src/main.js",
      template: "public/index.html",
      filename: "index.html",
    },
  },
  chainWebpack: (config) => {
    config.module
      .rule("js")
      .include.add(path.resolve(__dirname, "packages"))
      .end()
      // 不让 babel-loader 处理 pdfjs-dist
      .exclude.add(PDFJS_DIR)
      .end()
      .use("babel")
      .loader("babel-loader")
      .tap((options) => options);
  },
  configureWebpack: (config) => {
    if (process.env.VUE_CLI_BUILD_TARGET === "lib") {
      // 库构建：element-ui 由宿主提供（vue 由 vue-cli lib 构建自动 external 化）
      config.externals = [
        ...(Array.isArray(config.externals) ? config.externals : []),
        { "element-ui": "element-ui" },
      ];
    }
    return {};
  },
});
