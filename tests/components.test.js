import { describe, it, expect, beforeEach } from "vitest";
import { mount } from "@vue/test-utils";
import Vue from "vue";
import FilePreview from "../packages/components/FilePreview.vue";
import FilePreviewThumb from "../packages/components/FilePreviewThumb.vue";

// 组件依赖 Element UI 的图标类名，这里只挂载结构，不引入真实 Element
Vue.config.productionTip = false;

const IMAGE = { url: "https://x/a.png", type: "image/png", name: "a.png" };
const VIDEO = { url: "https://x/b.mp4", type: "video/mp4", name: "b.mp4" };

describe("FilePreview", () => {
  let wrapper;

  beforeEach(() => {
    wrapper = null;
  });

  it("按 urls 渲染缩略格，并过滤不支持的项", async () => {
    wrapper = mount(FilePreview, {
      propsData: { urls: [IMAGE, VIDEO, { url: "https://x/c.zip" }] },
    });
    await Vue.nextTick();
    const thumbs = wrapper.findAll(".file-preview-thumb");
    expect(thumbs).toHaveLength(2);
    wrapper.destroy();
  });

  it("点击缩略格打开全屏预览，Esc 关闭", async () => {
    wrapper = mount(FilePreview, {
      propsData: { urls: [IMAGE, VIDEO] },
      attachTo: document.body,
    });
    await Vue.nextTick();
    expect(wrapper.find(".file-preview-viewer").exists()).toBe(false);

    await wrapper.findAll(".file-preview-thumb").at(1).trigger("click");
    await Vue.nextTick();
    expect(wrapper.find(".file-preview-viewer").exists()).toBe(true);
    expect(document.body.style.overflow).toBe("hidden");

    const viewer = wrapper.findComponent({ name: "MediaPreviewViewer" });
    viewer.vm.hide();
    await Vue.nextTick();
    expect(wrapper.find(".file-preview-viewer").exists()).toBe(false);
    expect(document.body.style.overflow).toBe("");

    wrapper.destroy();
  });

  it("全屏内左右切换按 urls 顺序循环", async () => {
    wrapper = mount(FilePreview, {
      propsData: { urls: [IMAGE, VIDEO], infinite: true },
      attachTo: document.body,
    });
    await Vue.nextTick();
    await wrapper.findAll(".file-preview-thumb").at(0).trigger("click");
    await Vue.nextTick();

    const viewer = wrapper.findComponent({ name: "MediaPreviewViewer" });
    expect(viewer.vm.currentItem.url).toBe(IMAGE.url);
    viewer.vm.next();
    expect(viewer.vm.currentItem.url).toBe(VIDEO.url);
    viewer.vm.next(); // 循环回第一项
    expect(viewer.vm.currentItem.url).toBe(IMAGE.url);
    viewer.vm.prev();
    expect(viewer.vm.currentItem.url).toBe(VIDEO.url);

    wrapper.destroy();
  });

  it("infinite=false 时首尾不循环", async () => {
    wrapper = mount(FilePreview, {
      propsData: { urls: [IMAGE, VIDEO], infinite: false },
      attachTo: document.body,
    });
    await Vue.nextTick();
    await wrapper.findAll(".file-preview-thumb").at(0).trigger("click");
    await Vue.nextTick();

    const viewer = wrapper.findComponent({ name: "MediaPreviewViewer" });
    expect(viewer.vm.isFirst).toBe(true);
    viewer.vm.prev();
    expect(viewer.vm.currentItem.url).toBe(IMAGE.url);

    wrapper.destroy();
  });

  it("urls 中移除 blob 项时释放对应对象 URL", async () => {
    const revoked = [];
    const originalRevoke = URL.revokeObjectURL;
    URL.revokeObjectURL = (u) => revoked.push(u);
    const blobItem = {
      url: "blob:http://localhost/abc",
      type: "image/png",
      __isObjectUrl: true,
    };
    wrapper = mount(FilePreview, { propsData: { urls: [blobItem] } });
    await Vue.nextTick();
    await wrapper.setProps({ urls: [] });
    await Vue.nextTick();
    expect(revoked).toContain("blob:http://localhost/abc");
    URL.revokeObjectURL = originalRevoke;
    wrapper.destroy();
  });

  it("同一个对象 URL 只释放一次（移除时已释放，销毁时不重复释放）", async () => {
    const revoked = [];
    const originalRevoke = URL.revokeObjectURL;
    URL.revokeObjectURL = (u) => revoked.push(u);
    const blobItem = {
      url: "blob:http://localhost/once",
      type: "image/png",
      __isObjectUrl: true,
    };
    wrapper = mount(FilePreview, { propsData: { urls: [blobItem] } });
    await Vue.nextTick();
    await wrapper.setProps({ urls: [] });
    await Vue.nextTick();
    // 组件销毁时 urls 仍为空，不应再释放一次
    wrapper.destroy();
    expect(revoked).toEqual(["blob:http://localhost/once"]);
    URL.revokeObjectURL = originalRevoke;
  });

  it("urls 中由业务方自建的 blob URL 不会被误释放", async () => {
    const revoked = [];
    const originalRevoke = URL.revokeObjectURL;
    URL.revokeObjectURL = (u) => revoked.push(u);
    const blobItem = {
      url: "blob:http://localhost/owned-by-user",
      type: "image/png",
    };
    wrapper = mount(FilePreview, { propsData: { urls: [blobItem] } });
    await Vue.nextTick();
    await wrapper.setProps({ urls: [] });
    await Vue.nextTick();
    expect(revoked).toEqual([]);
    URL.revokeObjectURL = originalRevoke;
    wrapper.destroy();
  });

  it("thumbSize / gap 生效", async () => {
    wrapper = mount(FilePreview, {
      propsData: { urls: [IMAGE], thumbSize: 96, gap: 8 },
    });
    await Vue.nextTick();
    const gallery = wrapper.find(".file-preview-gallery");
    expect(gallery.attributes("style")).toContain("gap: 8px");
    expect(wrapper.find(".file-preview-tile").attributes("style")).toContain(
      "width: 96px"
    );
    wrapper.destroy();
  });

  it("不支持预览的条目显示占位格，而不是静默消失", async () => {
    wrapper = mount(FilePreview, {
      propsData: {
        urls: [
          IMAGE,
          { url: "https://x/b.zip", name: "b.zip" },
          { url: "https://x/c.txt", name: "c.txt" },
        ],
      },
    });
    await Vue.nextTick();
    expect(wrapper.findAll(".file-preview-thumb")).toHaveLength(1);
    const placeholders = wrapper.findAll(".file-preview-tile--unsupported");
    expect(placeholders).toHaveLength(2);
    expect(placeholders.at(0).text()).toContain("ZIP");
    expect(placeholders.at(0).text()).toContain("b.zip");
    expect(placeholders.at(0).attributes("title")).toContain("不支持预览");
    wrapper.destroy();
  });

  it("占位格保持 urls 原始顺序，且 HEIC 等无法解码的图片按占位处理", async () => {
    wrapper = mount(FilePreview, {
      propsData: {
        urls: [
          { url: "https://x/a.zip", name: "a.zip" },
          IMAGE,
          { url: "https://x/b.heic", name: "b.heic" },
          VIDEO,
        ],
      },
    });
    await Vue.nextTick();

    const tiles = wrapper.findAll(".file-preview-tile");
    expect(tiles).toHaveLength(4);
    // 顺序：zip 占位 → 图片 → heic 占位 → 视频
    expect(tiles.at(0).classes()).toContain("file-preview-tile--unsupported");
    expect(tiles.at(0).text()).toContain("ZIP");
    expect(tiles.at(1).find(".file-preview-thumb__img").exists()).toBe(true);
    expect(tiles.at(2).classes()).toContain("file-preview-tile--unsupported");
    expect(tiles.at(2).text()).toContain("HEIC");
    expect(tiles.at(3).find("video").exists()).toBe(true);
    // HEIC 不应被渲染成 <img>（否则是破图）
    expect(wrapper.findAll("img.file-preview-thumb__img")).toHaveLength(1);

    wrapper.destroy();
  });

  it("showUnsupported=false 时不渲染占位格", async () => {
    wrapper = mount(FilePreview, {
      propsData: {
        urls: [IMAGE, { url: "https://x/b.zip", name: "b.zip" }],
        showUnsupported: false,
      },
    });
    await Vue.nextTick();
    expect(wrapper.findAll(".file-preview-tile")).toHaveLength(1);
    expect(wrapper.find(".file-preview-tile--unsupported").exists()).toBe(
      false
    );
    wrapper.destroy();
  });

  it("unsupported 插槽可完全接管占位渲染", async () => {
    wrapper = mount(FilePreview, {
      propsData: { urls: [{ url: "https://x/b.zip", name: "b.zip" }] },
      scopedSlots: {
        unsupported: `<div class="custom-unsupported" slot-scope="{ items }">{{ items.length }} 个不支持</div>`,
      },
    });
    await Vue.nextTick();
    const custom = wrapper.find(".custom-unsupported");
    expect(custom.exists()).toBe(true);
    expect(custom.text()).toBe("1 个不支持");
    wrapper.destroy();
  });
});

describe("FilePreviewThumb", () => {
  it("点击时抛出 activate 事件并携带 item", async () => {
    const item = { url: "https://x/a.png", mediaKind: "image", name: "a.png" };
    const wrapper = mount(FilePreviewThumb, { propsData: { item } });
    await wrapper.trigger("click");
    expect(wrapper.emitted("activate")[0][0]).toEqual(item);
    wrapper.destroy();
  });

  it("Enter / Space 也可触发", async () => {
    const item = { url: "https://x/a.png", mediaKind: "image" };
    const wrapper = mount(FilePreviewThumb, { propsData: { item } });
    await wrapper.trigger("keydown.enter");
    await wrapper.trigger("keydown.space");
    expect(wrapper.emitted("activate")).toHaveLength(2);
    wrapper.destroy();
  });

  it("按 mediaKind 选择对应缩略子组件", () => {
    const kinds = {
      image: "img",
      video: "video",
      pdf: "PdfPreviewThumb",
      excel: "ExcelPreviewThumb",
      word: "WordPreviewThumb",
      audio: "AudioPreviewThumb",
    };
    Object.entries(kinds).forEach(([kind, selector]) => {
      const wrapper = mount(FilePreviewThumb, {
        propsData: { item: { url: "https://x/a", mediaKind: kind } },
      });
      if (kind === "image" || kind === "video") {
        expect(wrapper.find(selector).exists()).toBe(true);
      } else {
        expect(wrapper.findComponent({ name: selector }).exists()).toBe(true);
      }
      wrapper.destroy();
    });
  });
});
