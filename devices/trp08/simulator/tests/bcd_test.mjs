// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { NumberToBCD, BCDtoNumber, BCDtoMinutes, MinutesToBCD } = require("../bcd.js");

describe("NumberToBCD", () => {
  it("перетворює 1255 на Buffer[0x01, 0x02, 0x05, 0x05]", () => {
    expect(NumberToBCD(1255)).toEqual(Buffer.from([0x01, 0x02, 0x05, 0x05]));
  });

  it("доповнює коротке число нулями до 4 цифр", () => {
    expect(NumberToBCD(15)).toEqual(Buffer.from([0x00, 0x00, 0x01, 0x05]));
    expect(NumberToBCD(0)).toEqual(Buffer.from([0x00, 0x00, 0x00, 0x00]));
  });
});

describe("BCDtoNumber", () => {
  it("перетворює Buffer[0x01, 0x02, 0x05, 0x05] на 1255", () => {
    expect(BCDtoNumber(Buffer.from([0x01, 0x02, 0x05, 0x05]))).toBe(1255);
  });

  it("повертає початкове число після NumberToBCD", () => {
    expect(BCDtoNumber(NumberToBCD(1255))).toBe(1255);
    expect(BCDtoNumber(NumberToBCD(15))).toBe(15);
  });
});

describe("BCDtoMinutes", () => {
  it("перетворює [0x01, 0x02, 0x05, 0x05] на 12*60+55", () => {
    expect(BCDtoMinutes(Buffer.from([0x01, 0x02, 0x05, 0x05]))).toBe(12 * 60 + 55);
  });
});

describe("MinutesToBCD", () => {
  it("перетворює 12*60+55 на [0x01, 0x02, 0x05, 0x05]", () => {
    expect(MinutesToBCD(12 * 60 + 55)).toEqual(
      Buffer.from([0x01, 0x02, 0x05, 0x05]),
    );
  });

  it("повертає початкові хвилини після BCDtoMinutes", () => {
    const minutes = 12 * 60 + 55;
    expect(BCDtoMinutes(MinutesToBCD(minutes))).toBe(minutes);
  });
});
