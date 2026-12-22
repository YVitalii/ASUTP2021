/** модуль описує всі пристрої, що є в системі */
const iface = require("../../../conf_iface.js");

const TRP08 = require("../../../devices/trp08/manager.js");

const log = require("../../../tools/log.js");

const devices = [];

devices.TRP = new TRP08({ iface: iface.w2, addr: 1, id: "TRP" });

module.exports = devices;

// console.dir(devices);
