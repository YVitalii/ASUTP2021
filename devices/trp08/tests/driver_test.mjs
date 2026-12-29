// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const driver = require("../driver.js");

describe("trp08 driver", () => {
  it("має регістри ТРП-08", () => {
    for (const id of [
      "state",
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
    ]) {
      expect(driver.has(id)).toBe(true);
    }
  });

  it("читає температуру з BCD-слова", () => {
    const reg = driver.regs.get("T");
    expect(reg._get().data).toEqual({ FC: 3, addr: 0x0001, data: 1 });
    expect(reg.get_(Buffer.from([0x12, 0x55])).data.value).toBe(1255);
  });

  it("пише tT як BCD-число для FC=6", () => {
    const reg = driver.regs.get("tT");
    expect(reg._set(1255).data).toEqual({
      FC: 6,
      addr: 0x0100,
      data: 0x1255,
    });
  });

  it("перетворює H з годин і хвилин у хвилини", () => {
    const reg = driver.regs.get("H");
    expect(reg.get_(Buffer.from([0x01, 0x20])).data.value).toBe(80);
    expect(reg._set(80).data.data).toBe(0x0120);
  });

  it("state читає код пуску і приймає лише 17 або 1", () => {
    const reg = driver.regs.get("state");
    expect(reg.get_(Buffer.from([0x00, 27])).data.value).toBe(27);
    expect(reg._set(17).data.data).toBe(17);
    expect(reg._set(5).err).toMatch(/17/);
  });
});
