import { describe, it, expect } from "vitest";
import {
  inferTypeFromFileName,
  inferTypeFromUrl,
  mediaKindFromType,
  normalizePreviewItems,
  previewItemsFromFiles,
  revokePreviewObjectUrls,
  isPreviewSupported,
} from "../packages/utils/resolve-items";

describe("inferTypeFromFileName", () => {
  it("按扩展名推断常见类型", () => {
    expect(inferTypeFromFileName("a.JPG")).toBe("image/jpeg");
    expect(inferTypeFromFileName("dir/b.mp4")).toBe("video/mp4");
    expect(inferTypeFromFileName("c.mp3")).toBe("audio/mpeg");
    expect(inferTypeFromFileName("d.xlsx")).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    expect(inferTypeFromFileName("e.docx")).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
    expect(inferTypeFromFileName("f.pdf")).toBe("application/pdf");
  });

  it("兼容路径分隔符、query、hash 与大小写", () => {
    expect(inferTypeFromFileName("C:\\tmp\\x.PDF?v=1")).toBe("application/pdf");
    expect(inferTypeFromFileName("/a/b/c.png#frag")).toBe("image/png");
  });

  it("无法识别时返回 unknown", () => {
    expect(inferTypeFromFileName("readme")).toBe("unknown");
    expect(inferTypeFromFileName("a.")).toBe("unknown");
    expect(inferTypeFromFileName("")).toBe("unknown");
    expect(inferTypeFromFileName(null)).toBe("unknown");
  });
});

describe("inferTypeFromUrl", () => {
  it("解析 data URL 的 MIME", () => {
    expect(inferTypeFromUrl("data:image/svg+xml;base64,PHN2Zz4=")).toBe(
      "image/svg+xml"
    );
    expect(inferTypeFromUrl("data:image/png,abc")).toBe("image/png");
    expect(inferTypeFromUrl("data:,hello")).toBe("unknown");
  });

  it("从 URL 路径推断，忽略 query / hash", () => {
    expect(inferTypeFromUrl("https://x.com/a/b.mp4?token=1#t=2")).toBe(
      "video/mp4"
    );
    expect(inferTypeFromUrl("/static/a/b.pdf")).toBe("application/pdf");
    expect(inferTypeFromUrl("//cdn.com/a.png")).toBe("image/png");
  });

  it("无法识别时返回 unknown", () => {
    expect(inferTypeFromUrl("blob:http://localhost/uuid")).toBe("unknown");
    expect(inferTypeFromUrl("")).toBe("unknown");
    expect(inferTypeFromUrl(undefined)).toBe("unknown");
  });
});

describe("mediaKindFromType", () => {
  it("识别 MIME 与语义别名", () => {
    expect(mediaKindFromType("image/png")).toBe("image");
    expect(mediaKindFromType("IMAGE/PNG")).toBe("image");
    expect(mediaKindFromType("image/png;charset=utf-8")).toBe("image");
    expect(mediaKindFromType("video")).toBe("video");
    expect(mediaKindFromType("audio/ogg")).toBe("audio");
    expect(mediaKindFromType("pdf")).toBe("pdf");
    expect(mediaKindFromType("application/x-pdf")).toBe("pdf");
    expect(mediaKindFromType("excel")).toBe("excel");
    expect(mediaKindFromType("text/csv")).toBe("excel");
    expect(mediaKindFromType("word")).toBe("word");
    expect(mediaKindFromType("docx")).toBe("word");
  });

  it("识别扩展名形态的 type", () => {
    expect(mediaKindFromType("png")).toBe("image");
    expect(mediaKindFromType("mp4")).toBe("video");
    expect(mediaKindFromType("csv")).toBe("excel");
  });

  it("未知类型返回 null", () => {
    expect(mediaKindFromType("")).toBeNull();
    expect(mediaKindFromType("unknown")).toBeNull();
    expect(mediaKindFromType("application/zip")).toBeNull();
    expect(mediaKindFromType(null)).toBeNull();
  });
});

describe("normalizePreviewItems", () => {
  const silent = { warn: false };

  it("显式 type 优先，且保留 name / poster / resetOnClose", () => {
    const [item] = normalizePreviewItems(
      [
        {
          url: "https://x/a.bin",
          type: "image/png",
          name: "a.bin",
          poster: "https://x/p.jpg",
          resetOnClose: false,
        },
      ],
      silent
    );
    expect(item.type).toBe("image/png");
    expect(item.mediaKind).toBe("image");
    expect(item.typeSource).toBe("explicit");
    expect(item.supported).toBe(true);
    expect(item.poster).toBe("https://x/p.jpg");
    expect(item.resetOnClose).toBe(false);
    expect(item.name).toBe("a.bin");
  });

  it("type 缺省时先按 name 推断，再按 url 推断", () => {
    const [byName, byUrl] = normalizePreviewItems(
      [
        { url: "blob:http://localhost/uuid", name: "clip.MP4" },
        { url: "https://x/a.pdf?t=1" },
      ],
      silent
    );
    expect(byName.mediaKind).toBe("video");
    expect(byName.typeSource).toBe("inferred");
    expect(byUrl.mediaKind).toBe("pdf");
    expect(byUrl.typeSource).toBe("inferred");
  });

  it("语义别名会补全为具体 MIME", () => {
    const [item] = normalizePreviewItems([{ url: "x", type: "image" }], silent);
    expect(item.type).toBe("image");
    expect(item.mediaKind).toBe("image");
  });

  it("完全无法识别的类型标记 supported=false 且 typeSource=none", () => {
    const [item] = normalizePreviewItems([{ url: "https://x/a.foo" }], silent);
    expect(item.supported).toBe(false);
    expect(item.mediaKind).toBeNull();
    expect(item.typeSource).toBe("none");
    expect(isPreviewSupported(item)).toBe(false);
  });

  it("可识别但不支持预览的类型（zip/txt）仍保留推断出的 MIME", () => {
    const [zip, txt] = normalizePreviewItems(
      [{ url: "https://x/a.zip" }, { name: "notes.txt" }],
      silent
    );
    expect(zip).toMatchObject({
      supported: false,
      mediaKind: null,
      type: "application/zip",
      typeSource: "inferred",
    });
    expect(txt).toMatchObject({
      supported: false,
      type: "text/plain",
      typeSource: "inferred",
    });
  });

  it("非生产环境会 warn 不支持的项，可关闭", () => {
    expect(() =>
      normalizePreviewItems([{ url: "https://x/a.zip" }], { warn: false })
    ).not.toThrow();
  });

  it("保留 __isObjectUrl 标记", () => {
    const [item] = normalizePreviewItems(
      [{ url: "blob:x", type: "image/png", __isObjectUrl: true }],
      silent
    );
    expect(item.__isObjectUrl).toBe(true);
  });

  it("非数组输入返回空数组", () => {
    expect(normalizePreviewItems(null, silent)).toEqual([]);
    expect(normalizePreviewItems(undefined, silent)).toEqual([]);
  });
});

describe("previewItemsFromFiles / revokePreviewObjectUrls", () => {
  const makeFile = (name, type) => new File(["x"], name, { type });

  it("为 Blob 生成对象 URL，并标记 __isObjectUrl", () => {
    const blob = makeFile("a.png", "image/png");
    const [item] = previewItemsFromFiles([blob]);
    expect(item.url.startsWith("blob:")).toBe(true);
    expect(item.type).toBe("image/png");
    expect(item.name).toBe("a.png");
    expect(item.__isObjectUrl).toBe(true);
    expect(item.resetOnClose).toBe(true);
  });

  it("type 为 octet-stream 时按文件名推断", () => {
    const blob = makeFile("b.pdf", "application/octet-stream");
    const [item] = previewItemsFromFiles(blob);
    expect(item.type).toBe("application/pdf");
  });

  it("新增扩展名（heic/zip/mkv/tsv）可被识别", () => {
    const items = previewItemsFromFiles([
      makeFile("photo.heic", "application/octet-stream"),
      makeFile("archive.zip", ""),
      makeFile("movie.mkv", "application/octet-stream"),
      makeFile("data.tsv", ""),
    ]);
    expect(items.map((i) => i.type)).toEqual([
      "image/heic",
      "application/zip",
      "video/x-matroska",
      "text/tab-separated-values",
    ]);
  });

  it("浏览器给出的具体 MIME 不被扩展名覆盖", () => {
    const [item] = previewItemsFromFiles([makeFile("a.jpg", "image/jpeg")]);
    expect(item.type).toBe("image/jpeg");
  });

  it("只释放本库创建的对象 URL（onlyOwned 默认 true）", () => {
    const spy = [];
    global.URL.revokeObjectURL = (u) => spy.push(u);
    revokePreviewObjectUrls([
      { url: "blob:a", __isObjectUrl: true },
      { url: "blob:b" },
      { url: "https://x/c.png", __isObjectUrl: true },
    ]);
    expect(spy).toEqual(["blob:a"]);

    revokePreviewObjectUrls([{ url: "blob:a" }, { url: "blob:b" }], {
      onlyOwned: false,
    });
    expect(spy).toEqual(["blob:a", "blob:a", "blob:b"]);
  });
});
