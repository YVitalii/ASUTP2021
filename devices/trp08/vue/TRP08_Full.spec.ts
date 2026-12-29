import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import Trp08Full from "./TRP08_Full.vue";

const post = vi.fn();

vi.mock("../../../vueComponents/composables/usePostJson", () => ({
  usePostJson: (...args: unknown[]) => post(...args),
}));

const children = {
  T: { id: "T", header: { ua: "Поточна температура", en: "Current temperature", ru: "T" }, comment: { ua: "Поточна температура", en: "Current temperature", ru: "T" }, type: "number", readonly: true, units: { ua: "°C", en: "°C", ru: "°C" } },
  state: { id: "state", header: { ua: "Стан приладу", en: "State", ru: "state" }, comment: { ua: "Стан приладу", en: "State", ru: "state" }, type: "number", readonly: false },
  timer: { id: "timer", header: { ua: "Час від початку кроку", en: "Timer", ru: "timer" }, comment: { ua: "Час від початку кроку", en: "Timer", ru: "timer" }, type: "timer", readonly: true },
  regMode: { id: "regMode", header: { ua: "Закон регулювання", en: "Mode", ru: "regMode" }, comment: { ua: "Закон регулювання", en: "Mode", ru: "regMode" }, type: "number", readonly: false, min: 0, max: 3 },
  tT: { id: "tT", header: { ua: "Цільова температура", en: "Goal", ru: "tT" }, comment: { ua: "Цільова температура", en: "Goal", ru: "tT" }, type: "number", readonly: false, min: 0, max: 1300 },
  H: { id: "H", header: { ua: "Час розігрівання", en: "Heat", ru: "H" }, comment: { ua: "Час розігрівання", en: "Heat", ru: "H" }, type: "timer", readonly: false },
  Y: { id: "Y", header: { ua: "Час витримки", en: "Hold", ru: "Y" }, comment: { ua: "Час витримки", en: "Hold", ru: "Y" }, type: "timer", readonly: false },
  o: { id: "o", header: { ua: "Підсилення", en: "Gain", ru: "o" }, comment: { ua: "Підсилення", en: "Gain", ru: "o" }, type: "number", readonly: false },
  ti: { id: "ti", header: { ua: "Інтегрування", en: "Ti", ru: "ti" }, comment: { ua: "Інтегрування", en: "Ti", ru: "ti" }, type: "number", readonly: false },
  td: { id: "td", header: { ua: "Диференціювання", en: "Td", ru: "td" }, comment: { ua: "Диференціювання", en: "Td", ru: "td" }, type: "number", readonly: false },
  u: { id: "u", header: { ua: "Зміщення", en: "Offset", ru: "u" }, comment: { ua: "Зміщення", en: "Offset", ru: "u" }, type: "number", readonly: false, min: 0, max: 99 },
};

function headersResponse() {
  return {
    err: null,
    data: {
      id: "furnace",
      headers: { ua: "ТРП-08", en: "TRP-08", ru: "ТРП-08" },
      comment: { ua: "Терморегулятор", en: "Regulator", ru: "Регулятор" },
      addr: 2,
      children,
    },
  };
}

function stateResponse(extra: Record<string, unknown> = {}) {
  return {
    err: null,
    data: {
      offLine: false,
      T: 20,
      state: 7,
      timer: 0,
      regMode: 1,
      tT: 100,
      H: 100,
      Y: 100,
      o: 2,
      ti: 0,
      td: 0,
      u: 0,
      ...extra,
    },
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

describe("TRP08_Full", () => {
  it("показує всі регістри і дозволяє змінювати writable поля в Стоп", async () => {
    post.mockImplementation(async (url: string) => {
      if (url.endsWith("/get/headers")) return headersResponse();
      if (url.endsWith("/get/state/full")) return stateResponse();
      return { err: null, data: {} };
    });

    const wrapper = mount(Trp08Full, {
      props: { deviceId: "furnace", baseUrl: "/entity/test/devicesManager/furnace" },
    });
    await flushPromises();

    expect(wrapper.find(".trp08__header").text()).toBe("ТРП-08 [#2]");
    expect(wrapper.findAll(".trp08__field")).toHaveLength(10);
    expect(wrapper.findAll(".trp08__label").map((el) => el.text())).toEqual([
      "T",
      "timer",
      "regMode",
      "tT",
      "H",
      "Y",
      "o",
      "ti",
      "td",
      "u",
    ]);
    expect(wrapper.attributes("title")).toContain("Стоп");
    const timerField = wrapper
      .findAll(".trp08__field")
      .find((el) => el.find(".trp08__label").text() === "timer");
    expect(timerField?.attributes("title")).toBe("Час від початку кроку");
    const inputs = wrapper.findAll("input[type='number']");
    const tInput = inputs.find((el) => el.element.disabled && el.element.value === "20");
    expect(tInput).toBeTruthy();
    const goal = inputs.find((el) => el.element.value === "100" && !el.element.disabled);
    expect(goal).toBeTruthy();
    expect(wrapper.findAll("button").some((btn) => btn.text() === "Пуск")).toBe(true);
  });

  it("у режимі Пуск блокує зміну полів", async () => {
    post.mockImplementation(async (url: string) => {
      if (url.endsWith("/get/headers")) return headersResponse();
      if (url.endsWith("/get/state/full")) return stateResponse({ state: 27 });
      return { err: null, data: {} };
    });

    const wrapper = mount(Trp08Full, { props: { deviceId: "furnace" } });
    await flushPromises();
    expect(wrapper.classes()).toContain("device_running");
    expect(wrapper.attributes("title")).toContain("Пуск");
    expect(wrapper.findAll(".trp08__label").some((el) => el.text() === "state")).toBe(false);
    expect(wrapper.findAll("input[type='number']").every((el) => el.element.disabled)).toBe(true);
    expect(wrapper.findAll("button").some((btn) => btn.text() === "Стоп")).toBe(true);
  });

  it("аварія в режимі Стоп лишає картку waiting", async () => {
    post.mockImplementation(async (url: string) => {
      if (url.endsWith("/get/headers")) return headersResponse();
      if (url.endsWith("/get/state/full")) return stateResponse({ state: 71 });
      return { err: null, data: {} };
    });

    const wrapper = mount(Trp08Full, { props: { deviceId: "furnace" } });
    await flushPromises();
    expect(wrapper.classes()).toContain("device_waiting");
    expect(wrapper.attributes("title")).toContain("Аварія в режимі Стоп");
    expect(wrapper.findAll("button").some((btn) => btn.text() === "Пуск")).toBe(true);
  });

  it("кнопка Пуск пише state=17 і чекає state=27", async () => {
    let current = 7;
    post.mockImplementation(async (url: string, body?: Record<string, unknown>) => {
      if (url.endsWith("/get/headers")) return headersResponse();
      if (url.endsWith("/get/state/full")) return stateResponse({ state: current });
      if (url.endsWith("/set")) {
        current = body?.state === 17 ? 27 : 7;
        return { err: null, data: { state: current, offLine: false } };
      }
      return { err: null, data: {} };
    });

    const wrapper = mount(Trp08Full, { props: { deviceId: "furnace" } });
    await flushPromises();
    const start = wrapper.findAll("button").find((btn) => btn.text() === "Пуск");
    await start!.trigger("click");
    await flushPromises();
    expect(
      post.mock.calls.some(
        (call) =>
          call[0] === "/entity/devices/furnace/set" && call[1]?.state === 17,
      ),
    ).toBe(true);
    expect(wrapper.classes()).toContain("device_running");
    expect(wrapper.findAll("button").some((btn) => btn.text() === "Стоп")).toBe(true);

    const stop = wrapper.findAll("button").find((btn) => btn.text() === "Стоп");
    await stop!.trigger("click");
    await flushPromises();
    expect(
      post.mock.calls.some(
        (call) =>
          call[0] === "/entity/devices/furnace/set" && call[1]?.state === 1,
      ),
    ).toBe(true);
    expect(wrapper.classes()).toContain("device_waiting");
    expect(wrapper.findAll("button").some((btn) => btn.text() === "Пуск")).toBe(true);
  });

  it("без зв'язку з приладом кнопки disabled", async () => {
    post.mockImplementation(async (url: string) => {
      if (url.endsWith("/get/headers")) return headersResponse();
      if (url.endsWith("/get/state/full")) return stateResponse({ offLine: true });
      return { err: null, data: {} };
    });

    const wrapper = mount(Trp08Full, { props: { deviceId: "furnace" } });
    await flushPromises();
    expect(wrapper.classes()).toContain("device_offLine");
    expect(wrapper.findAll("button").every((btn) => btn.element.disabled)).toBe(true);
  });
});
