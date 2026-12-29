const log = require("../../tools/log");
const pug = require("pug");
const resolvePath = require("path").resolve;
const express = require("express");

/** Клас для керування приладами */

class ClassDevicesManager {
  /**
   *
   * @param {*} props
   * @property {Object} props.iface - інтерфейс
   * @property {} props.baseUrl - базовий шлях (далі авт. додається "/devices")
   * @property {} props. -
   */
  constructor(props = {}) {
    this.ln = props.ln ? props.ln : "ClassDevicesManager::";
    let trace = 0,
      ln = this.ln + "constructor()::";

    // ------- baseUrl ----------
    this.baseUrl = props.baseUrl
      ? props.baseUrl
      : (() => {
          throw new Error(ln + "baseUrl must be setted!");
        })();
    this.homeURL = this.baseUrl + "/devicesManager/";
    // --------- devices ---------
    this.devices = {};
  } // constructor()

  /**
   * Реєструє прилад в менеджері. Інтерфейс передається кожному приладу окремо,
   *  так як в одному менеджері можуть бути прилади з різними інтерфейсами
   * @param {*} dev - екземпляр приладу
   * @param {String} id - ідентифікатор
   */
  addDevice(id, dev) {
    let trace = 0,
      ln = this.ln + `addDevice(${dev})::`;
    if (!dev) {
      throw new Error(ln + "the Device must be setted!");
    }
    if (this.devices[id]) {
      throw new Error(ln + "Other device with same name was defined before!");
    }
    this.devices[id] = dev;
  }

  /**
   * Повертає посилання на прилад.
   * @param {String} id - ідентифікатор
   */

  getDevice(id) {
    let trace = 0,
      ln = this.ln + `getDevice(${id})::`;
    return this.devices[id];
  }

  getAll(id) {
    return this.devices;
  }
  /** Зупиняє всі зареєстровані прилади  */
  async stopAll() {
    try {
      for (const dev in this.devices) {
        if (Object.hasOwnProperty.call(this.devices, dev)) {
          await this.devices[dev].stop();
        }
      }
      return true;
    } catch (error) {
      throw new Error(error);
    }
  } // async stopAll()

  renderDevicesHtml(req, full) {
    let content = "";
    for (let key in this.getAll()) {
      const device = this.getDevice(key);
      const props = {
        baseUrl: this.homeURL,
        prefix: "devicesManager_",
      };
      content += full ? device.getFullHtml(props) : device.getCompactHtml(props);
    }

    return pug.renderFile(
      resolvePath(
        req.locals.homeDir +
          "/devices/devicesManager/views/fullDevicesManager.pug"
      ),
      { homeURL: this.homeURL, content }
    );
  }

  getCompactHtml(req) {
    return this.renderDevicesHtml(req, false);
  }

  getFullHtml(req) {
    return this.renderDevicesHtml(req, true);
  }

  /**
   * Запит `/devicesManager/:id/...` передає роутеру зареєстрованого приладу.
   */
  router(req, res, next) {
    const deviceId = req.params.id;
    const device = this.getDevice(deviceId);
    if (!device) {
      res.send(`Device ${deviceId} not defined !!`);
      return;
    }
    req.dev = device;
    if (typeof device.router !== "function") {
      next();
      return;
    }
    return device.router(req, res, next);
  }

  /**
   * Роутер сторінки `./devicesManager/`.
   * `/` і `/full` малюють картки, `/:id/...` іде в роутер приладу.
   */
  static createRouter() {
    const router = express.Router();

    function pageTitle(req) {
      return {
        ua: `${req.entity.fullName["ua"]} <br> <small>Тестувальник приладів</small>`,
        en: `${req.entity.fullName["en"]} <br> <small>Testing for the devices</small>`,
        ru: `${req.entity.fullName["ru"]} <br> <small>Тестирование приборов</small>`,
      };
    }

    router.get("/full", function (req, res) {
      const html = req.entity.devicesManager.getFullHtml(req);
      res.send(
        pug.renderFile(req.locals.mainPug, {
          pageTitle: pageTitle(req),
          body: html,
        })
      );
    });

    router.all("/:id/*", (req, res, next) => {
      let trace = 0,
        ln = `router.all("/:id/")::${req.originalUrl}::`;
      req.params.baseUrl = req.baseUrl;
      if (trace) {
        log("i", ln, `req.params=`);
        console.dir(req.params);
      }
      req.dev = req.entity.devicesManager.getDevice(req.params.id);
      if (!req.dev) {
        res.send(`Device ${req.params.id} not defined !!`);
        return;
      }
      next();
    });

    router.use("/:id", (req, res, next) => {
      const url = req.url;
      const prefix = "/" + req.params.id;
      if (url === prefix || url.startsWith(prefix + "/")) {
        req.url = url.slice(prefix.length) || "/";
      }
      req.entity.devicesManager.router(req, res, (error) => {
        req.url = url;
        next(error);
      });
    });

    router.post("/:id/getState", (req, res, next) => {
      let trace = 0,
        ln = `router.post::${req.originalUrl}::`;
      trace ? log("w", ln, `Started`) : null;
      let data = req.dev.getState();
      res.json(data);
    });

    router.post("/:id/getRegs", async (req, res, next) => {
      let trace = 0,
        ln = `router.post::${req.originalUrl}::`;
      trace ? log("i", ln, `Started`) : null;
      req.params.baseUrl = req.baseUrl;
      let startTime = new Date();
      if (trace) {
        log("i", ln, `req.body.regsList=`);
        console.dir(req.body.regsList);
      }
      let dev = req.entity.devicesManager.getDevice(req.params.id);
      if (!dev) {
        res.send(`Device ${req.params.id} not defined !!`);
        return;
      }

      let data = await dev.getParams(req.body.regsList);

      if (trace) {
        let logText = "";
        for (let key in data) {
          if (data.hasOwnProperty(key)) {
            logText += `${data[key].id} = ${data[key].value};`;
          }
        }
        let duration = new Date(new Date().getTime() - startTime.getTime())
          .toISOString()
          .slice(17, -2);
        logText = logText + ` duration = ${duration} sek`;
        log("i", ln, `response:: data=${logText}`);
      }

      res.json(data);
    });

    router.get("/", function (req, res, next) {
      let html = req.entity.devicesManager.getCompactHtml(req);
      res.send(
        pug.renderFile(req.locals.mainPug, {
          pageTitle: pageTitle(req),
          body: html,
        })
      );
    });

    return router;
  }
}

module.exports = ClassDevicesManager;
