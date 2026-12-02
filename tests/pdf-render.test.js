// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

// 用可控的假 pdf.js 替换真实依赖，验证渲染调度逻辑。
// 不使用 vi.fn 的 mockResolvedValue（当前 vitest 版本下返回值不可靠），改为手写记录。
const calls = [];
const fakeLib = {
  version: "5.6.205",
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: (params) => {
    calls.push(params);
    return fakeLib._nextTask;
  },
  _nextTask: null,
};

vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => ({ default: fakeLib }));

function makeFakeDocument(pageCount, hooks = {}) {
  const renderedPages = [];
  return {
    numPages: pageCount,
    renderedPages,
    getPage: async (n) => {
      if (hooks.onGetPage) hooks.onGetPage(n);
      return {
        getViewport: () => ({ width: 100, height: 200 }),
        render: () => {
          renderedPages.push(n);
          return { promise: Promise.resolve() };
        },
      };
    },
    destroy: async () => {
      if (hooks.onDestroy) hooks.onDestroy();
    },
  };
}

function setDocument(doc) {
  fakeLib._nextTask = {
    promise: Promise.resolve(doc),
    destroy: () => {},
  };
}

function installFakeDom() {
  global.document = {
    baseURI: "http://localhost/",
    currentScript: null,
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({}),
      toDataURL: () => "data:image/png;base64,AAA",
    }),
  };
  global.window = { location: { href: "http://localhost/" } };
  global.location = { origin: "http://localhost" };
  global.fetch = async () => ({ ok: true });
}

describe("renderPdfPagesToImages", () => {
  beforeEach(() => {
    calls.length = 0;
    fakeLib._nextTask = null;
    fakeLib.GlobalWorkerOptions.workerSrc = "";
    installFakeDom();
  });

  it("maxPages=1 时只渲染封面页", async () => {
    const doc = makeFakeDocument(10);
    setDocument(doc);
    const { renderPdfPagesToImages } =
      await import("../packages/utils/pdf-render");
    const pages = await renderPdfPagesToImages("http://x/a.pdf", {
      maxPages: 1,
    });
    expect(pages).toHaveLength(1);
    expect(pages[0].pageNumber).toBe(1);
    expect(doc.renderedPages).toEqual([1]);
  });

  it("pageNumbers 只渲染指定页，越界页码忽略", async () => {
    const doc = makeFakeDocument(10);
    setDocument(doc);
    const { renderPdfPagesToImages } =
      await import("../packages/utils/pdf-render");
    const pages = await renderPdfPagesToImages(new ArrayBuffer(4), {
      pageNumbers: [3, 99],
    });
    expect(pages.map((p) => p.pageNumber)).toEqual([3]);
    expect(doc.renderedPages).toEqual([3]);
  });

  it("默认渲染全部页", async () => {
    const doc = makeFakeDocument(3);
    setDocument(doc);
    const { renderPdfPagesToImages } =
      await import("../packages/utils/pdf-render");
    const pages = await renderPdfPagesToImages("http://x/a.pdf");
    expect(pages.map((p) => p.pageNumber)).toEqual([1, 2, 3]);
  });

  it("signal 已中断时不做任何渲染", async () => {
    const controller = new AbortController();
    controller.abort();
    const { renderPdfPagesToImages } =
      await import("../packages/utils/pdf-render");
    const pages = await renderPdfPagesToImages("http://x/a.pdf", {
      signal: controller.signal,
    });
    expect(pages).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("渲染期间中断会停止后续页并销毁文档", async () => {
    let destroyed = false;
    const controller = new AbortController();
    const doc = makeFakeDocument(5, {
      // 第 1 页渲染完后再中断，循环会在下一页开始前停下
      onGetPage: (n) => {
        if (n === 2) controller.abort();
      },
      onDestroy: () => {
        destroyed = true;
      },
    });
    setDocument(doc);
    const { renderPdfPagesToImages } =
      await import("../packages/utils/pdf-render");
    const pages = await renderPdfPagesToImages("http://x/a.pdf", {
      signal: controller.signal,
    });
    expect(pages.map((p) => p.pageNumber)).toEqual([1]);
    expect(doc.renderedPages).toEqual([1]);
    expect(destroyed).toBe(true);
  });

  it("透传 URL / ArrayBuffer（pdfjs-dist 6 已无 isEvalSupported 默认项）", async () => {
    setDocument(makeFakeDocument(1));
    const { renderPdfPagesToImages } =
      await import("../packages/utils/pdf-render");
    await renderPdfPagesToImages("http://x/a.pdf");
    expect(calls[0]).toMatchObject({ url: "http://x/a.pdf" });

    calls.length = 0;
    setDocument(makeFakeDocument(1));
    const buf = new ArrayBuffer(4);
    await renderPdfPagesToImages(buf);
    expect(calls[0].data).toBe(buf);
    expect(calls[0].url).toBeUndefined();
  });

  it("configurePdf 可覆盖 workerSrc 与静态资源地址", async () => {
    const { configurePdf, renderPdfPagesToImages } =
      await import("../packages/utils/pdf-render");
    configurePdf({
      workerSrc: "/static/pdf.worker.min.mjs",
      cMapUrl: "/cmaps/",
    });
    setDocument(makeFakeDocument(1));
    await renderPdfPagesToImages("http://x/a.pdf");
    expect(fakeLib.GlobalWorkerOptions.workerSrc).toBe(
      "/static/pdf.worker.min.mjs"
    );
    expect(calls[0].cMapUrl).toBe("/cmaps/");
    configurePdf({ workerSrc: null, cMapUrl: null });
  });

  it("未配置时自动探测站点根 /pdfjs 下的 cMap 与标准字体", async () => {
    // 前面的用例已初始化过 pdf.js（模块级 promise / window 缓存），
    // 这里重置模块并清掉全局缓存，确保探测真的重新执行。
    vi.resetModules();
    delete window.__FILE_PREVIEW_PDFJS__;
    delete window.__FILE_PREVIEW_PDF_CONFIG__;
    const probed = [];
    global.fetch = async (url) => {
      probed.push(url);
      return { ok: String(url).includes("/pdfjs/") };
    };
    const { renderPdfPagesToImages } =
      await import("../packages/utils/pdf-render");
    setDocument(makeFakeDocument(1));
    await renderPdfPagesToImages("http://x/a.pdf");

    // 同源探测必须命中站点根，而不是异步 chunk 所在目录（如 /js/pdfjs/）
    expect(probed).toContain("http://localhost/pdfjs/cmaps/UniGB-UCS2-H.bcmap");
    expect(calls[0].cMapUrl).toBe("http://localhost/pdfjs/cmaps/");
    expect(calls[0].standardFontDataUrl).toBe(
      "http://localhost/pdfjs/standard_fonts/"
    );
    expect(fakeLib.GlobalWorkerOptions.workerSrc).toBe(
      "http://localhost/pdfjs/pdf.worker.min.mjs"
    );
  });
});
