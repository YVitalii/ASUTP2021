/**
 * HTTP-роути модуля WAD-MIO-MAXPro-645.
 *
 * POST /get/headers → { err, data }
 *   data: { id, emulation, fullComponent, headers, comment, addr, SN, children }
 *   headers[lang] — заголовок компонента; id — приховане поле.
 * POST /get/state → { err, data: { AI, AO, DI, DO, offLine } }
 * POST /set → body { DO: 1, AO: 44 } → device.setRegs(...)
 *
 * Повні картки всіх приладів: GET /entity/:id/devicesManager/full
 * HTML береться з manager.getFullHtml().
 */
const express = require("express");
const log = require("../../../tools/log.js");

const STATE_REGS = "AI;AO;DI;DO";

/** Округлення аналогових значень до 0,1 */
function roundTenth(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return value;
  return Math.round(number * 10) / 10;
}

function errorText(error) {
  return error && error.message ? error.message : String(error);
}

function getChildren(device) {
  const children = {};
  for (const key in device.regs) {
    if (Object.prototype.hasOwnProperty.call(device.regs, key)) {
      children[key] = device.regs[key].getAll();
    }
  }
  return children;
}

async function getHeaders(device, body = {}) {
  return {
    id: device.id,
    emulation: device.emulation === true,
    fullComponent: body.fullComponent === true,
    headers: device.header,
    comment: device.comment,
    addr: device.addr,
    SN: await device.getRegister("SN"),
    children: getChildren(device),
  };
}

async function getState(device) {
  const values = await device.getRegsValues(STATE_REGS);
  return {
    AI: roundTenth(values.AI),
    AO: roundTenth(values.AO),
    DI: Number(values.DI) === 1 ? 1 : 0,
    DO: values.DO,
    offLine: values.offLine,
  };
}

/**
 * @param {Object} device - екземпляр менеджера MaxPRO_645
 * @returns {express.Router}
 */
function createRouter(device) {
  if (!device || !device.regs) {
    throw new Error("MAXPro-645 router: device with regs must be defined");
  }

  const router = express.Router();

  router.post("/get/headers", async (req, res) => {
    const ln = `POST ${req.originalUrl}::`;
    try {
      res.json({ err: null, data: await getHeaders(device, req.body || {}) });
    } catch (error) {
      log("e", ln, errorText(error));
      res.json({ err: errorText(error), data: null });
    }
  });

  router.post("/get/state", async (req, res) => {
    const ln = `POST ${req.originalUrl}::`;
    try {
      res.json({ err: null, data: await getState(device) });
    } catch (error) {
      log("e", ln, errorText(error));
      res.json({ err: errorText(error), data: null });
    }
  });

  router.post("/set", async (req, res) => {
    const ln = `POST ${req.originalUrl}::`;
    try {
      const data = await device.setRegs(req.body || {});
      res.json({ err: null, data });
    } catch (error) {
      log("e", ln, errorText(error));
      res.json({ err: errorText(error), data: null });
    }
  });

  return router;
}

module.exports = createRouter;
