#!/usr/bin/env node
/**
 * 把 pdfjs-dist 的 worker 拷到目标目录。
 *
 *   node scripts/copy-pdf-worker.js            # → public/pdfjs/（本地演示）
 *   node scripts/copy-pdf-worker.js dist/pdfjs # → 库产物目录
 *
 * 库消费方也需要一份：把 dist/pdfjs/pdf.worker.min.mjs 部署到静态资源，
 * 或调用 configurePdf({ workerSrc }) 指向自己的地址。
 */
const fs = require("fs");
const path = require("path");

const targetDir = path.resolve(process.argv[2] || "public/pdfjs");
const sources = [
  path.resolve("node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs"),
  path.resolve("node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"),
];

const from = sources.find((file) => fs.existsSync(file));
if (!from) {
  console.warn(
    "[copy-pdf-worker] 未找到 pdfjs-dist worker，跳过（请先 npm install）"
  );
  process.exit(0);
}

fs.mkdirSync(targetDir, { recursive: true });
const to = path.join(targetDir, "pdf.worker.min.mjs");
fs.copyFileSync(from, to);
const size = (fs.statSync(to).size / 1024).toFixed(0);
console.log(
  `[copy-pdf-worker] ${path.relative(process.cwd(), to)} (${size} KiB)`
);
