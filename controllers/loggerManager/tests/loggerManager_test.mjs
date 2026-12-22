// @vitest-environment node
import { describe, it, expect, afterEach } from "vitest";
import { createRequire } from "module";
import fs from "fs";
import os from "os";
import path from "path";

const require = createRequire(import.meta.url);
const ClassLoggerManager = require("../ClassLoggerManager.js");

const homes = [];
const loggers = [];

function makeLogger(props = {}) {
  const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), "logger-mgr-"));
  homes.push(baseDir);
  const logger = new ClassLoggerManager({
    ln: "loggerTest::",
    baseDir,
    period: 40,
    regs: [
      {
        id: "T1",
        header: { ua: "T1", en: "T1", ru: "T1" },
        comment: { ua: "", en: "", ru: "" },
        getValue: async () => 21,
      },
      {
        id: "T2",
        header: { ua: "T2", en: "T2", ru: "T2" },
        comment: { ua: "", en: "", ru: "" },
        getValue: async () => 0,
      },
    ],
    ...props,
  });
  loggers.push(logger);
  return logger;
}

afterEach(async () => {
  while (loggers.length) {
    const logger = loggers.pop();
    await logger.stop();
  }
  while (homes.length) {
    fs.rmSync(homes.pop(), { recursive: true, force: true });
  }
});

describe("ClassLoggerManager", () => {
  it("повторний addReg не дублює id і пише заголовок у порядку regsId", async () => {
    const logger = makeLogger();
    logger.addReg({
      id: "T1",
      header: { ua: "T1b", en: "T1b", ru: "T1b" },
      comment: { ua: "", en: "", ru: "" },
      getValue: async () => 33,
    });
    expect(logger.regsId).toEqual(["T1", "T2"]);

    await logger.start("order");
    const text = await logger.getLoggerArchiv("order");
    const [header, first] = text.trim().split("\n");
    expect(header).toBe("time\tT1\tT2");
    expect(first.split("\t").slice(1)).toEqual(["33", "0"]);
  });

  it("новий файл процесу отримує .regs з описом регістрів", async () => {
    const logger = makeLogger({
      regs: [
        {
          id: "T1",
          units: { ua: "°C", en: "°C", ru: "°C" },
          header: { ua: "Низ", en: "Bottom", ru: "Низ" },
          comment: { ua: "Температура низу", en: "Bottom T", ru: "Температура низа" },
          getValue: async () => 21,
        },
      ],
    });
    await logger.start("2026-12-22_12-42");
    const regsPath = path.join(logger.homeDir, "2026-12-22_12-42.regs");
    expect(fs.existsSync(regsPath)).toBe(true);
    expect(JSON.parse(fs.readFileSync(regsPath, "utf8"))).toEqual({
      T1: {
        units: { ua: "°C", en: "°C", ru: "°C" },
        header: { ua: "Низ", en: "Bottom", ru: "Низ" },
        comment: { ua: "Температура низу", en: "Bottom T", ru: "Температура низа" },
      },
    });

    logger.addReg({
      id: "T1",
      units: { ua: "K", en: "K", ru: "K" },
      header: { ua: "Інше", en: "Other", ru: "Другое" },
      comment: { ua: "змінено", en: "changed", ru: "изменено" },
      getValue: async () => 30,
    });
    await logger.start("2026-12-22_12-42");
    expect(JSON.parse(fs.readFileSync(regsPath, "utf8")).T1.header.ua).toBe("Низ");
  });

  it("readTasks повертає об'єкт і null, якщо файлу немає", async () => {
    const logger = makeLogger();
    await logger.start("tasks");
    expect(await logger.readTasks("tasks")).toBeNull();
    await logger.saveTasks([{ name: "heat" }]);
    expect(await logger.readTasks("tasks")).toEqual([{ name: "heat" }]);
  });

  it("нечислові значення пишуться як null, нуль зберігається", async () => {
    const logger = makeLogger({
      regs: [
        {
          id: "A",
          getValue: async () => " ",
        },
        {
          id: "B",
          getValue: async () => true,
        },
        {
          id: "C",
          getValue: async () => 0,
        },
      ],
    });
    await logger.start("vals");
    const line = (await logger.getLoggerArchiv("vals")).trim().split("\n")[1];
    expect(line.split("\t").slice(1)).toEqual(["null", "null", "0"]);
  });

  it("start чекає запис точки і stop завершується після збою appendFile", async () => {
    const logger = makeLogger();
    await logger.start("points");
    const points = await logger.getPointsArchiv("points");
    expect(points).toContain("started");

    logger.fileManager.appendFile = async () => {
      throw new Error("disk full");
    };
    await logger.writeLine();
    const stopped = await Promise.race([
      logger.stop().then(() => "stopped"),
      new Promise((resolve) => setTimeout(() => resolve("timeout"), 1000)),
    ]);
    expect(stopped).toBe("stopped");
    expect(logger.state.id).toBe("stoped");
  });

  it("паралельні start серіалізуються і лишають один цикл запису", async () => {
    const logger = makeLogger({ period: 30 });
    await Promise.all([logger.start("one"), logger.start("two")]);
    expect(logger.fileName).toBe("two");
    expect(logger.state.id).toBe("going");
    await new Promise((resolve) => setTimeout(resolve, 120));
    const lines = (await logger.getLoggerArchiv("two"))
      .trim()
      .split("\n")
      .filter(Boolean);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.length).toBeLessThan(8);
  });

  it("resume продовжує існуючий файл і не стирає попередні рядки", async () => {
    const logger = makeLogger();
    await logger.start("keep");
    await logger.stop();
    const before = await logger.getLoggerArchiv("keep");
    await logger.resume("keep.log");
    const after = await logger.getLoggerArchiv("keep");
    expect(after.startsWith(before.trim())).toBe(true);
    expect(after.trim().split("\n").length).toBeGreaterThan(
      before.trim().split("\n").length
    );
  });

  it("truncateTmpFile лишає лише свіжі рядки tmp", async () => {
    const logger = makeLogger();
    await logger.start();
    await logger.stop();
    const logFile = path.join(logger.homeDir, "tmp.log");
    const old = "2020-01-01T00:00:00.000Z\t1\t2\n";
    const fresh = `${new Date().toISOString()}\t3\t4\n`;
    fs.writeFileSync(logFile, `time\tT1\tT2\n${old}${fresh}`);
    logger.fileName = "tmp";
    logger.state = logger._states.going;
    await logger.truncateTmpFile();
    const text = fs.readFileSync(logFile, "utf8");
    expect(text).toContain("time\tT1\tT2");
    expect(text).toContain("\t3\t4");
    expect(text).not.toContain("2020-01-01T00:00:00.000Z");
  });
});
