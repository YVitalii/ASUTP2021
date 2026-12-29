/**
 * HTTP-роути модуля ТРП-08.
 *
 * POST /get/headers → { err, data }
 *   data: { id, emulation, fullComponent, headers, comment, addr, children }
 * POST /get/state/compact → { err, data: { offLine, state, tT, T } }
 * POST /get/state/full → { err, data: { offLine, T, state, timer, regMode, tT, H, Y, o, ti, td, u } }
 * POST /set → body { ...regs } → device.setRegs(...)
 *   Пуск { state: 17 } і Стоп { state: 1 } повертають прочитаний state 7 або 27
 */
const express = require("express");
const log = require("../../../tools/log.js");

const COMPACT_REGS = "state;tT;T";
const FULL_REGS = "T;state;timer;regMode;tT;H;Y;o;ti;td;u";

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
    children: getChildren(device),
  };
}

function pickState(values, names) {
  const data = { offLine: values.offLine };
  for (const name of names) {
    data[name] = values[name];
  }
  return data;
}

async function getCompactState(device) {
  const values = await device.getRegsValues(COMPACT_REGS);
  return pickState(values, ["offLine", "state", "tT", "T"]);
}

async function getFullState(device) {
  const values = await device.getRegsValues(FULL_REGS);
  return pickState(values, [
    "offLine",
    "T",
    "state",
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
}

/**
 * @param {Object} device - екземпляр менеджера ТРП-08
 * @returns {express.Router}
 */
function createRouter(device) {
  if (!device || !device.regs) {
    throw new Error("TRP-08 router: device with regs must be defined");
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

  router.post("/get/state/compact", async (req, res) => {
    const ln = `POST ${req.originalUrl}::`;
    try {
      res.json({ err: null, data: await getCompactState(device) });
    } catch (error) {
      log("e", ln, errorText(error));
      res.json({ err: errorText(error), data: null });
    }
  });

  router.post("/get/state/full", async (req, res) => {
    const ln = `POST ${req.originalUrl}::`;
    try {
      res.json({ err: null, data: await getFullState(device) });
    } catch (error) {
      log("e", ln, errorText(error));
      res.json({ err: errorText(error), data: null });
    }
  });

  router.post("/set", async (req, res) => {
    const ln = `POST ${req.originalUrl}::`;
    try {
      const body = req.body || {};
      const data = await device.setRegs(body);
      const command = Number(body.state);
      if (command === 17 || command === 1) {
        device.regs.state.timestamp = 0;
        const fresh = await device.getRegsValues("state");
        data.state = fresh.state;
        data.offLine = fresh.offLine;
      }
      res.json({ err: null, data });
    } catch (error) {
      log("e", ln, errorText(error));
      res.json({ err: errorText(error), data: null });
    }
  });

  return router;
}

module.exports = createRouter;
