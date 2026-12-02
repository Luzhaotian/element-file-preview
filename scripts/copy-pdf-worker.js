#!/usr/bin/env node
/**
 * 把 pdfjs-dist 的运行时静态资源拷到目标目录：
 *
 *   - pdf.worker.min.mjs      渲染 worker
 *   - cmaps/                  CJK 等 CID 字体映射（缺了会导致 PDF 只剩线条/表格、文字消失）
 *   - standard_fonts/         PDF 标准 14 字体（未内嵌字体的文档需要）
 *   - wasm/                   pdf.js 6.x 的部分图像/JPEG2000 解码模块
 *
 *   node scripts/copy-pdf-worker.js            # → public/pdfjs/（本地演示）
 *   node scripts/copy-pdf-worker.js dist/pdfjs # → 库产物目录
 *
 * 库消费方也需要部署一份，或调用 configurePdf({ workerSrc, cMapUrl, standardFontDataUrl }) 指向自己的地址。
 */
const fs = require("fs");
const path = require("path");

const targetDir = path.resolve(process.argv[2] || "public/pdfjs");
const workerSources = [
  path.resolve("node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs"),
  path.resolve("node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"),
];

/** 递归拷贝目录（Node 16+ 的 fs.cpSync 即可，这里显式判断避免低版本报错） */
function copyDir(from, to) {
  if (!fs.existsSync(from)) return 0;
  fs.mkdirSync(to, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dest = path.join(to, entry.name);
    if (entry.isDirectory()) {
      count += copyDir(src, dest);
    } else {
      fs.copyFileSync(src, dest);
      count += 1;
    }
  }
  return count;
}

const from = workerSources.find((file) => fs.existsSync(file));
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

const assetDirs = ["cmaps", "standard_fonts", "wasm"];
assetDirs.forEach((name) => {
  const srcDir = path.resolve(`node_modules/pdfjs-dist/${name}`);
  const destDir = path.join(targetDir, name);
  const count = copyDir(srcDir, destDir);
  if (count) {
    console.log(
      `[copy-pdf-worker] ${path.relative(process.cwd(), destDir)} (${count} files)`
    );
  }
});
