const ManagerClass = require("./ManagerClass");

/**
 * Новий виклик: new TRP08({ iface, addr, id, addT, emulate, emulator }).
 * Старий виклик: new TRP08(iface, addr, params) — для наявних печей.
 */
function TRP08(props = {}, addr, params = {}) {
  if (props && typeof props === "object" && props.iface) {
    return new ManagerClass(props);
  }

  const settings = params && typeof params === "object" ? params : {};
  const iface =
    props && typeof props.send != "function" && props.w2 ? props.w2 : props;

  return new ManagerClass({
    iface,
    addr,
    id: settings.id || "trp08_" + addr,
    addT: settings.addT,
    header: settings.header,
    emulate: false,
    emulator: settings.emulator,
  });
}

module.exports = TRP08;
