import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import MaxPro645Full from "./MAXPro-645_Full.vue";

const post = vi.fn();

vi.mock("../../../vueComponents/composables/usePostJson", () => ({
  usePostJson: (...args: unknown[]) => post(...args),
}));

const children = {
  SN: {
    id: "SN",
    header: { ua: "Серійний номер", en: "Serial number", ru: "Серийный номер" },
    type: "number",
    readonly: true,
  },
  AI: {
    id: "AI",
    header: { ua: "AI", en: "AI", ru: "AI" },
    comment: { ua: "Аналоговий вхід", en: "Analog input", ru: "Аналоговый вход" },
    type: "number",
    readonly: true,
    min: 0,
    max: 100,
    units: { ua: "%", en: "%", ru: "%" },
  },
  AO: {
    id: "AO",
    header: { ua: "AO", en: "AO", ru: "AO" },
    type: "number",
    readonly: false,
    min: 0,
    max: 100,
    units: { ua: "%", en: "%", ru: "%" },
  },
  DI: {
    id: "DI",
    header: { ua: "DI", en: "DI", ru: "DI" },
    type: "lamp",
    readonly: true,
  },
  DO: {
    id: "DO",
    header: { ua: "DO", en: "DO", ru: "DO" },
    type: "switch",
    readonly: false,
  },
};

function headersResponse(fullComponent: boolean, emulation = false) {
  return {
    err: null,
    data: {
      id: "flowN2",
      emulation,
      fullComponent,
      headers: { ua: "MAXPro-645", en: "MAXPro-645", ru: "MAXPro-645" },
      comment: {
        ua: "Модуль вводу-виводу",
        en: "I/O module",
        ru: "Модуль ввода-вывода",
      },
      addr: 71,
      SN: 123,
      children,
    },
  };
}

function stateResponse(extra: Record<string, unknown> = {}) {
  return {
    err: null,
    data: { AI: 40, AO: 10, DI: 1, DO: 0, offLine: false, ...extra },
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

describe("MAXPro-645_Full", () => {
  it("у скороченому режимі всі поля readonly і немає кнопок", async () => {
    post.mockImplementation(async (url: string) => {
      if (url.endsWith("/get/headers")) return headersResponse(false);
      if (url.endsWith("/get/state")) return stateResponse();
      return { err: null, data: {} };
    });

    const wrapper = mount(MaxPro645Full, {
      props: { deviceId: "flowN2", fullComponent: false },
    });
    await flushPromises();

    expect(wrapper.attributes("title")).toBe("Модуль вводу-виводу");
    expect(wrapper.classes()).toContain("compact");
    expect(wrapper.classes()).toContain("device_onLine");
    expect(wrapper.find(".device_currentValue").exists()).toBe(true);
    expect(wrapper.find(".device_goal_readOnly").exists()).toBe(true);
    expect(wrapper.findAll("input[type='number']").every((el) => el.element.disabled)).toBe(
      true,
    );
    expect(wrapper.find(".switch-field").element.disabled).toBe(true);
    expect(wrapper.find(".lamp-field").classes()).toContain("on");
    expect(wrapper.findAll("button").filter((btn) => btn.text() === "Ok")).toHaveLength(0);
    expect(post).toHaveBeenCalledWith("/entity/devices/flowN2/get/headers", {
      fullComponent: false,
    });
  });

  it("у повному режимі редагує AO/DO і активує Cancel/Ok після зміни", async () => {
    post.mockImplementation(async (url: string, body?: Record<string, unknown>) => {
      if (url.endsWith("/get/headers")) {
        return headersResponse(body?.fullComponent === true);
      }
      if (url.endsWith("/get/state")) return stateResponse();
      if (url.endsWith("/set")) return { err: null, data: { DO: 1, AO: 50 } };
      return { err: null, data: {} };
    });

    const wrapper = mount(MaxPro645Full, {
      props: { deviceId: "flowN2", fullComponent: true },
    });
    await flushPromises();

    const inputs = wrapper.findAll("input[type='number']");
    expect(inputs[0].element.disabled).toBe(true);
    expect(inputs[1].element.disabled).toBe(false);

    const ok = wrapper.findAll("button").find((btn) => btn.text() === "Ok");
    const cancel = wrapper.findAll("button").find((btn) => btn.text() === "Cancel");
    expect(ok?.element.disabled).toBe(true);
    expect(cancel?.element.disabled).toBe(true);

    await inputs[1].setValue(50);
    expect(ok?.element.disabled).toBe(false);

    await ok?.trigger("click");
    await flushPromises();
    expect(post).toHaveBeenCalledWith("/entity/devices/flowN2/set", { AO: 50 });
  });

  it("Cancel повертає змінене поле до поточного стану", async () => {
    post.mockImplementation(async (url: string, body?: Record<string, unknown>) => {
      if (url.endsWith("/get/headers")) {
        return headersResponse(body?.fullComponent === true);
      }
      if (url.endsWith("/get/state")) return stateResponse();
      return { err: null, data: {} };
    });

    const wrapper = mount(MaxPro645Full, {
      props: { deviceId: "flowN2", fullComponent: true },
    });
    await flushPromises();

    const ao = wrapper.findAll("input[type='number']")[1];
    await ao.setValue(77);
    expect(Number(ao.element.value)).toBe(77);

    const cancel = wrapper.findAll("button").find((btn) => btn.text() === "Cancel");
    await cancel?.trigger("click");
    await flushPromises();
    expect(Number(ao.element.value)).toBe(10);
  });

  it("лампа DI горить лише при 1", async () => {
    post.mockImplementation(async (url: string) => {
      if (url.endsWith("/get/headers")) return headersResponse(false);
      if (url.endsWith("/get/state")) return stateResponse({ DI: 0 });
      return { err: null, data: {} };
    });

    const wrapper = mount(MaxPro645Full, {
      props: { deviceId: "flowN2" },
    });
    await flushPromises();
    expect(wrapper.find(".lamp-field").classes()).toContain("off");
    expect(wrapper.find(".lamp-field").classes()).not.toContain("on");
  });

  it("з baseUrl шле запити в корінь devicesManager", async () => {
    post.mockImplementation(async (url: string) => {
      if (url.endsWith("/get/headers")) return headersResponse(false);
      if (url.endsWith("/get/state")) return stateResponse();
      return { err: null, data: {} };
    });

    mount(MaxPro645Full, {
      props: {
        deviceId: "maxpro71",
        baseUrl: "/entity/test/devicesManager/maxpro71",
      },
    });
    await flushPromises();
    expect(post).toHaveBeenCalledWith(
      "/entity/test/devicesManager/maxpro71/get/headers",
      { fullComponent: false },
    );
    expect(post).toHaveBeenCalledWith(
      "/entity/test/devicesManager/maxpro71/get/state",
    );
  });

  it("offLine змінює вигляд компонента", async () => {
    post.mockImplementation(async (url: string) => {
      if (url.endsWith("/get/headers")) return headersResponse(false);
      if (url.endsWith("/get/state")) return stateResponse({ offLine: true });
      return { err: null, data: {} };
    });

    const wrapper = mount(MaxPro645Full, {
      props: { deviceId: "flowN2" },
    });
    await flushPromises();
    expect(wrapper.classes()).toContain("device_offLine");
  });

  it("без зв'язку кнопки fullComponent disabled", async () => {
    post.mockImplementation(async (url: string, body?: Record<string, unknown>) => {
      if (url.endsWith("/get/headers")) {
        return headersResponse(body?.fullComponent === true);
      }
      if (url.endsWith("/get/state")) return stateResponse({ offLine: true });
      return { err: null, data: {} };
    });

    const wrapper = mount(MaxPro645Full, {
      props: { deviceId: "flowN2", fullComponent: true },
    });
    await flushPromises();
    expect(wrapper.classes()).toContain("device_offLine");
    expect(wrapper.findAll("button").every((btn) => btn.element.disabled)).toBe(true);
    expect(wrapper.findAll("input[type='number']").every((el) => el.element.disabled)).toBe(
      true,
    );
  });

  it("опитує стан кожні 20 с", async () => {
    vi.useFakeTimers();
    post.mockImplementation(async (url: string) => {
      if (url.endsWith("/get/headers")) return headersResponse(false, true);
      if (url.endsWith("/get/state")) return stateResponse();
      return { err: null, data: {} };
    });

    mount(MaxPro645Full, { props: { deviceId: "flowN2" } });
    await flushPromises();
    const stateCalls = () =>
      post.mock.calls.filter((call) => String(call[0]).endsWith("/get/state")).length;
    expect(stateCalls()).toBe(1);

    await vi.advanceTimersByTimeAsync(19999);
    await flushPromises();
    expect(stateCalls()).toBe(1);

    await vi.advanceTimersByTimeAsync(1);
    await flushPromises();
    expect(stateCalls()).toBe(2);
  });
});
