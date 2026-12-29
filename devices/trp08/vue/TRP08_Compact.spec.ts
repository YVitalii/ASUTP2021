import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import Trp08Compact from "./TRP08_Compact.vue";

const post = vi.fn();

vi.mock("../../../vueComponents/composables/usePostJson", () => ({
  usePostJson: (...args: unknown[]) => post(...args),
}));

function headersResponse() {
  return {
    err: null,
    data: {
      id: "furnace",
      emulation: true,
      fullComponent: false,
      headers: { ua: "ТРП-08", en: "TRP-08", ru: "ТРП-08" },
      comment: {
        ua: "Терморегулятор ТРП-08",
        en: "TRP-08 thermoregulator",
        ru: "Терморегулятор ТРП-08",
      },
      addr: 2,
    },
  };
}

function stateResponse(extra: Record<string, unknown> = {}) {
  return {
    err: null,
    data: { offLine: false, state: 7, tT: 100, T: 20, ...extra },
  };
}

beforeEach(() => {
  post.mockReset();
  Object.defineProperty(navigator, "language", {
    value: "uk-UA",
    configurable: true,
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("TRP08_Compact", () => {
  it("показує header[#addr], T і tT, усі поля лише для читання", async () => {
    post.mockImplementation(async (url: string) => {
      if (url.endsWith("/get/headers")) return headersResponse();
      if (url.endsWith("/get/state/compact")) return stateResponse();
      return { err: null, data: {} };
    });

    const wrapper = mount(Trp08Compact, {
      props: {
        deviceId: "furnace",
        baseUrl: "/entity/test/devicesManager/furnace",
      },
    });
    await flushPromises();

    expect(wrapper.find(".trp08__header").text()).toBe("ТРП-08 [#2]");
    expect(wrapper.find(".trp08__T").text()).toBe("20");
    expect(wrapper.find(".trp08__tT").text()).toBe("100");
    expect(wrapper.findAll("input")).toHaveLength(0);
    expect(wrapper.classes()).toContain("device_waiting");
    expect(wrapper.attributes("title")).toContain("Стоп");
    expect(wrapper.find(".trp08__T").classes()).toContain("device_currentValue");
    expect(wrapper.find(".trp08__T").classes()).toContain("readOnly");
    expect(wrapper.find(".trp08__tT").classes()).toContain("device_goal");
    expect(wrapper.find(".trp08__tT").classes()).toContain("device_goal_readOnly");
    expect(post).toHaveBeenCalledWith(
      "/entity/test/devicesManager/furnace/get/headers",
      { fullComponent: false },
    );
    expect(post).toHaveBeenCalledWith(
      "/entity/test/devicesManager/furnace/get/state/compact",
    );
  });

  it("у режимі пуску має клас running", async () => {
    post.mockImplementation(async (url: string) => {
      if (url.endsWith("/get/headers")) return headersResponse();
      if (url.endsWith("/get/state/compact")) return stateResponse({ state: 27 });
      return { err: null, data: {} };
    });

    const wrapper = mount(Trp08Compact, { props: { deviceId: "furnace" } });
    await flushPromises();
    expect(wrapper.classes()).toContain("device_running");
    expect(wrapper.attributes("title")).toContain("Пуск");
  });

  it("offline показує ??? і клас offline", async () => {
    post.mockImplementation(async (url: string) => {
      if (url.endsWith("/get/headers")) return headersResponse();
      if (url.endsWith("/get/state/compact")) {
        return stateResponse({ offLine: true, T: 20, tT: 100 });
      }
      return { err: null, data: {} };
    });

    const wrapper = mount(Trp08Compact, { props: { deviceId: "furnace" } });
    await flushPromises();
    expect(wrapper.classes()).toContain("device_offLine");
    expect(wrapper.find(".trp08__T").text()).toBe("???");
    expect(wrapper.find(".trp08__tT").text()).toBe("???");
  });
});
