// @vitest-environment node
import { describe, it, expect, afterAll } from "vitest";
import { createRequire } from "module";
import fs from "fs";
import os from "os";
import path from "path";

const require = createRequire(import.meta.url);
const loadConfigSync = require("../loadConfigSync.js");

const homeDir = fs.mkdtempSync(path.join(os.tmpdir(), "load-cfg-"));
afterAll(() => fs.rmSync(homeDir, { recursive: true, force: true }));

const defaults = { tT: 100, regMode: 1 };

describe("loadConfigSync", () => {
  it("кидає помилку, якщо теки немає", () => {
    const missing = path.join(homeDir, "no-such-dir", "a.cfg");
    expect(() => loadConfigSync(missing, defaults)).toThrow(/Directory not found/);
  });

  it("створює файл зі значеннями за замовчуванням, якщо його немає", () => {
    const file = path.join(homeDir, "new.cfg");
    const loaded = loadConfigSync(file, defaults);
    expect(loaded).toEqual(defaults);
    expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual(defaults);
  });

  it("повертає розібраний JSON і не перезаписує файл", () => {
    const file = path.join(homeDir, "saved.cfg");
    const stored = { tT: 250, regMode: 2 };
    fs.writeFileSync(file, JSON.stringify(stored), "utf8");
    expect(loadConfigSync(file, defaults)).toEqual(stored);
    expect(fs.readFileSync(file, "utf8")).toBe(JSON.stringify(stored));
  });

  it("зіпсований JSON замінює значеннями за замовчуванням", () => {
    const file = path.join(homeDir, "broken.cfg");
    fs.writeFileSync(file, "{not json", "utf8");
    expect(loadConfigSync(file, defaults)).toEqual(defaults);
    expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual(defaults);
  });
});
