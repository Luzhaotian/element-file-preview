import Vue from "vue";
import ElementUI from "element-ui";
import "element-ui/lib/theme-chalk/index.css";
import App from "./App.vue";
import { configurePdf } from "../packages/utils/pdf-render";

// 本地演示：pdf.js 的 worker 直接从 node_modules 拷到 public/pdfjs/ 下，
// 避免依赖 unpkg CDN（离线环境也能跑）。
configurePdf({ workerSrc: "/pdfjs/pdf.worker.min.mjs" });

Vue.use(ElementUI);
Vue.config.productionTip = false;

new Vue({
  render: (h) => h(App),
}).$mount("#app");
