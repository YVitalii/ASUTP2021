const log = require("../../tools/log.js");
const ClassFileManager = require("../fileManager/ClassFileManager.js");
const ClassLoggerRegisters = require("./ClassLoggerRegister.js");
const pug = require("pug");
const normalizePath = require("path").normalize;
const dummy = require("../../tools/dummy").dummyPromise;

module.exports = class ClassLoggerManager {
  /**
   *
   * @param {*} props
   * @prop {String} props.ln="ClassLoggerManager::" - заголовок для логів
   * @prop {String} props.baseUrl="" - базова адреса this.homeUrl=props.baseUrl + "/"+this.id
   * @prop {String} props.baseDir=__dirname - базова адреса на локальному диску this.homeDir=props.baseDir + "/"+this.id
   * @prop {Number} props.period=10*1000 - мс, період опитування та запису стану регістрів
   * @prop {String} props.fileName="tmp" - імя поточного файлу логування
   * @prop {Object} props.regs=[{}] - масив регістрів для логування, кожний регістр екземпляр of ClassLoggerRegister
   * @prop {} props.= -
   *
   */
  constructor(props = {}) {
    this.ln = props.ln ? props.ln : "ClassLoggerManager::";
    this.id = "loggerManager";
    // посилання
    this.baseUrl = props.baseUrl ? props.baseUrl : "";
    this.baseDir = props.baseDir ? props.baseDir : __dirname;
    // локальні шляхи
    this.homeUrl = this.baseUrl + "/" + this.id;
    this.homeDir = normalizePath(this.baseDir + "/" + this.id);
    // період між запитами
    this.period = props.period ? props.period : 10 * 1000;
    // файловий менеджер
    this.fileManager = new ClassFileManager({
      homeDir: this.homeDir,
      homeUrl: this.homeUrl,
    });
    this.tmpLogFileName = "tmp";
    // поточне імя файлу
    this.fileName = props.fileName ? props.fileName : this.tmpLogFileName;
    // розширення для файлів
    this._fileExtensions = {
      logger: ".log", // файл з записом параметрів процесу
      tasks: ".tsk", // файл з завданням та описом поточного процесу (програма)
      points: ".pnt", // файл з точками подій
      regs: ".regs", // опис регістрів на момент старту нового файлу процесу
    };

    // масив з id регістрів для забезпечення сталого порядку при записі
    this.regsId = new Array(); // ["T1","tT1", ..]
    // список регістрів для логування параметрів процесу
    this.regs = {};
    // реєструємо регістри
    if (props.regs) {
      this.addReg(props.regs);
    }

    // останній записаний рядок, використовується для відповіді побудовнику графіку в браузеру
    this.lastDataLine = "";

    //опис можливих станів, щоб все було в одному місці
    this._states = {
      stoped: {
        id: "stoped",
        header: { ua: `Зупинено`, en: `Stoped`, ru: `Остановлен` },
      },
      going: {
        id: "going",
        header: { ua: `Запис`, en: `Writing`, ru: `Запись` },
      },
      stoping: {
        id: "stoping",
        header: { ua: `Зупиняється`, en: `Stoping`, ru: `Останавливается` },
      },
    }; //this._states={
    this.state = this._states.stoped;
    this._writeTimer = null;
    this._truncateTimer = null;
    this._writeInProgress = false;
    this._opChain = Promise.resolve();
    this._fileChain = Promise.resolve();
    // не можна в цьому місці запускати запис , так як запис запускає processManager і отримуємо 2 конкуруючі паралельні записи
    // ПОМИЛКА: запускаємо запис поточного стану в тимчасовий файл
    // setTimeout(() => {
    //   this.start(this.tmpLogFileName);
    // }, 3000);
  } // constructor

  _enqueue(task) {
    const run = this._opChain.then(task, task);
    this._opChain = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  _withFileLock(task) {
    const run = this._fileChain.then(task, task);
    this._fileChain = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  _clearWriteTimer() {
    if (this._writeTimer) {
      clearTimeout(this._writeTimer);
      this._writeTimer = null;
    }
  }

  _clearTruncateTimer() {
    if (this._truncateTimer) {
      clearTimeout(this._truncateTimer);
      this._truncateTimer = null;
    }
  }

  _scheduleWrite() {
    this._clearWriteTimer();
    this._writeTimer = setTimeout(() => {
      this.writeLine().catch((error) => {
        log("e", this.ln + "writeLine()::", error && error.message ? error.message : error);
      });
    }, this.period);
  }

  _scheduleTruncate(delay) {
    this._clearTruncateTimer();
    this._truncateTimer = setTimeout(() => {
      this.truncateTmpFile().catch((error) => {
        log(
          "e",
          this.ln + "truncateTmpFile()::",
          error && error.message ? error.message : error
        );
      });
    }, delay);
  }

  _refreshFileList() {
    this.fileManager.readFileList();
  }

  _logBaseName(fileName) {
    if (!fileName) {
      return "";
    }
    const ext = this._fileExtensions.logger;
    if (fileName.endsWith(ext)) {
      return fileName.slice(0, -ext.length);
    }
    return fileName;
  }

  _normalizeLogValue(val) {
    if (typeof val === "number") {
      return Number.isFinite(val) ? val : null;
    }
    if (typeof val === "string" && val.trim() !== "") {
      const num = Number(val);
      return Number.isFinite(num) ? num : null;
    }
    return null;
  }

  async _writeHeaderIfMissing() {
    const logFile = this.fileName + this._fileExtensions.logger;
    this._refreshFileList();
    if (this.fileManager.exist(logFile)) {
      return false;
    }
    let firstLine = "time";
    for (let i = 0; i < this.regsId.length; i++) {
      firstLine += `\t${this.regsId[i]}`;
    }
    firstLine += "\n";
    await this._withFileLock(() => this.fileManager.writeFile(logFile, firstLine));
    return true;
  }

  /** Опис зареєстрованих регістрів для архіву: { regId: {units, header, comment}, ... } */
  getRegsArchiveDescription() {
    const res = {};
    for (let i = 0; i < this.regsId.length; i++) {
      const reg = this.regs[this.regsId[i]];
      res[reg.id] = {
        units: reg.units,
        header: reg.header,
        comment: reg.comment,
      };
    }
    return res;
  }

  /**
   * Пише опис регістрів у файл процесу, наприклад 2026-12-22_12-42.regs
   * Лише для нового файлу процесу, щоб архів зберігав опис на момент старту.
   */
  async _writeProcessRegsFile() {
    if (this.fileName === this.tmpLogFileName) {
      return;
    }
    const regsFile = this.fileName + this._fileExtensions.regs;
    await this._withFileLock(() =>
      this.fileManager.writeFile(
        regsFile,
        JSON.stringify(this.getRegsArchiveDescription())
      )
    );
  }

  /**
   * Додає регістр(и) для логування
   * @param {Object | Array } reg - (масив) опис регістра
   * @returns
   */
  addReg(reg = undefined) {
    let trace = 1,
      ln = this.ln + "addRegs()::";
    if (reg == undefined) {
      throw new Error(ln + "regs=undefined");
    }
    if (Array.isArray(reg)) {
      for (let i = 0; i < reg.length; i++) {
        const element = reg[i];
        this.addReg(element);
      }
      return;
    }
    // не масив отже додаємо
    if (!reg.id) {
      throw new Error(ln + "reg.id=undefined");
    }
    this.regs[reg.id] = new ClassLoggerRegisters(reg);
    if (!this.regsId.includes(reg.id)) {
      this.regsId.push(reg.id);
    }
  }

  getRegsDescription(lang = "ua") {
    let res = "";
    for (let i = 0; i < this.regsId.length; i++) {
      const el = this.regs[this.regsId[i]];
      res += `<b><i>${el.header[lang]}</b></i> - ${el.comment[lang]}; `;
    }
    return res;
  }

  /**
   * Продовжує запис процесу у вказаний файл (наприклад після збою - продовжити процес)
   * @param {String} fileName - назва файлу логу
   */
  async resume(fileName) {
    return this._enqueue(() => this._resume(fileName));
  }

  async _resume(fileName) {
    let ln = this.ln + `resume(${fileName})::`;
    const baseName = this._logBaseName(fileName);
    if (!baseName) {
      throw new Error(ln + "fileName is empty");
    }
    this._refreshFileList();
    const logFile = baseName + this._fileExtensions.logger;
    if (!this.fileManager.exist(logFile)) {
      throw new Error(
        `Cant resume write file, because the Log File '${logFile}' does not exist`
      );
    }
    await this._stop();
    this.fileName = baseName;
    await this._writeHeaderIfMissing();
    this.state = this._states.going;
    await this.writeLine();
    await this.addPoint({
      ua: `Запис "${logFile}" продовжено`,
      en: `Write file "${logFile}" resumed.`,
      ru: `Запись "${logFile}" продолжена.`,
    });
    if (this.fileName === this.tmpLogFileName) {
      this._scheduleTruncate(3000);
    }
    log("i", ln, "Resumed");
  }

  /**
   * Запускає процес запису
   * @param {*} fileName
   */
  async start(fileName = "") {
    return this._enqueue(() => this._start(fileName));
  }

  async _start(fileName = "") {
    let trace = 1;
    let ln = this.ln + `start(${fileName})::`;
    trace ? log("i", ln, `Started`) : null;
    await this._stop();
    trace
      ? log("i", ln, `Current records "${this.fileName}" was stoped.`)
      : null;
    // ------------ імя файлу не вказано, або це тимчасовий файл -------------
    if (fileName === "" || fileName == this.tmpLogFileName) {
      fileName = this.tmpLogFileName;
      // видаляємо tmp-файли, бо якщо показувати записи за минулий день - дуже стиснутий графік
      // 1. тому ми обрізаємо тимчасовий файл і залишаємо останні 4 години
      // 2. у Замовника сервер буде перезапускатися рідко, тому все буде працювати Ок
      // 3. після  закінчення програми запис буде починатися з початку
      // 4. при наладці, коли змінюєш перелік логуємих регістрів і файл не видаляється - потрібно
      // видаляти тимч. файл вручну, а так це виконується автоматично
      this._refreshFileList();
      let fn = fileName + this._fileExtensions["logger"];
      if (this.fileManager.exist(fn)) {
        await this._withFileLock(() => this.fileManager.deleteFile(fn));
        log("w", ln + `File ${fn} was deleted`);
      }

      fn = fileName + this._fileExtensions["points"];
      this._refreshFileList();
      if (this.fileManager.exist(fn)) {
        await this._withFileLock(() => this.fileManager.deleteFile(fn));
        log("w", ln + `File ${fn} was deleted`);
      }
    } // if (fileName === "")

    ln = this.ln + `start(${fileName})::`;
    this.fileName = fileName;
    log("i", ln, `Started`);
    const logCreated = await this._writeHeaderIfMissing();
    if (logCreated) {
      await this._writeProcessRegsFile();
    }

    // змінюємо стан
    this.state = this._states.going;
    let msg = ` "${this.fileName + this._fileExtensions.logger}" `;
    // запускаємо періодичне опитування
    await this.writeLine();
    // додаємо визначну точку
    await this.addPoint({
      ua: `Запис ${msg} розпочато`,
      en: `Write file ${msg} started.`,
      ru: `Запись ${msg} начата.`,
    });
    // запускаємо очищення тимчасового файлу
    if (this.fileName === this.tmpLogFileName) {
      // оскільки сервер може не перезапускатися тижнями,
      // періодично обрізаємо дані
      // що старше останніх 4 годин
      this._scheduleTruncate(3000);
    }
  } //   async start(fileName = "")

  async stop() {
    return this._enqueue(() => this._stop());
  }

  async _stop() {
    let trace = 0,
      ln = this.ln + "stop()::";
    trace ? log("i", ln, `Started this.state.id=${this.state.id}`) : null;
    if (this.state.id == this._states.going.id) {
      this.state = this._states.stoping;
    }
    this._clearWriteTimer();
    this._clearTruncateTimer();
    while (this._writeInProgress) {
      await dummy(50);
    }
    this.state = this._states.stoped;
    log("i", ln, `Stoped`);
    return 1;
  }

  /**
   * Опитує поточний стан регістрів та записує їх в поточний файл.
   * @returns Promise
   */
  async writeLine() {
    let trace = 0,
      ln =
        this.ln + `writeLine(${this.fileName + this._fileExtensions.logger})::`;
    if (this._writeInProgress) {
      return 1;
    }
    this._writeInProgress = true;
    try {
      // якщо режим не "started" - виходимо
      if (this.state.id != this._states.going.id) {
        log("i", ln, 'state.id != "going" exit.');
        if (trace) {
          log("i", ln, `this.state=`);
          console.dir(this.state);
        }
        return 1;
      }

      // опитуємо датчики + формуємо рядок для запису
      let line = getCurrTimeString();

      for (let i = 0; i < this.regsId.length; i++) {
        let regName = this.regsId[i];
        let reg = this.regs[regName];
        let val = null;
        try {
          val = await reg.getValue();
          trace ? log("i", ln, `${reg.id}.getValue()=`, val) : null;
        } catch (error) {
          val = null;
          log("e", ln, `Error in reg.getValue() for ${regName}:`, error.message);
          console.dir(error);
          if (trace) {
            log("i", ln, `reg=`);
            console.dir(reg);
          }
        }
        val = this._normalizeLogValue(val);
        reg.value = val; // зберігаємо значення в регістрі
        line += `\t${val}`;
      } // for (let i = 0; i < this.regsId.length; i++) {
      line += "\n";
      this.lastDataLine = line;

      await this._withFileLock(() =>
        this.fileManager.appendFile(
          this.fileName + this._fileExtensions.logger,
          line
        )
      );
      trace ? log("", ln, `Was appended line=`, line) : null;
    } catch (error) {
      log(
        "e",
        ln,
        error && error.message ? error.message : error
      );
    } finally {
      this._writeInProgress = false;
      if (this.state.id == this._states.going.id) {
        // плануємо наступний запуск
        this._scheduleWrite();
      } else {
        this.state = this._states.stoped;
      }
    }
  }

  /**
   * Перевіряє тимчасові файли, залишає інформацію за останні 4 години
   * Так як при перерві в роботі файл tmp буде маленький, а між останніми точками буде
   * декілька діб, тому розмір не перевіряємо, а просто залишаємо інфо за останні 4 години
   *
   */
  async truncateTmpFile() {
    let ln = this.ln + "truncateTmpFile()::";
    this._truncateTimer = null;
    let fileName = this.fileName;
    // --- якщо це файл тимчасового логу плануємо наступгий запуск через 1 годину---------------
    if (fileName === this.tmpLogFileName && this.state.id == this._states.going.id) {
      let trimTo = Date.now() - 4 * 60 * 60 * 1000; // останні 4 години
      try {
        await this._withFileLock(async () => {
          this._refreshFileList();
          const logFile = fileName + this._fileExtensions.logger;
          const pointsFile = fileName + this._fileExtensions.points;
          if (this.fileManager.exist(logFile)) {
            await this.fileManager.truncateFileBeforeDate(logFile, trimTo);
          }
          if (this.fileManager.exist(pointsFile)) {
            await this.fileManager.truncateFileBeforeDate(pointsFile, trimTo);
          }
        });
      } catch (error) {
        log(
          "e",
          ln + `File not exist`,
          error && error.message ? error.message : error
        );
      }
      if (
        this.fileName === this.tmpLogFileName &&
        this.state.id == this._states.going.id
      ) {
        this._scheduleTruncate(1 * 60 * 60 * 1000);
      }
    }
  } //  async truncateTmpFile()

  /**
   * Записує перелік кроків активного процесу
   * @param {string} tasks - імя файлу без розширення
   */
  async saveTasks(tasks = {}) {
    await this._withFileLock(() =>
      this.fileManager.writeFile(
        this.fileName + this._fileExtensions.tasks,
        JSON.stringify(tasks)
      )
    );
  }

  /** читає список завдань та повертає їх у вигляді Object
   *  @param {string} fName=this.fileName - імя файлу без розширення
   */
  async readTasks(fName = "") {
    fName = fName == "" ? this.fileName : fName;
    fName = fName + this._fileExtensions.tasks;
    this._refreshFileList();
    if (!this.fileManager.exist(fName)) {
      return null;
    }
    try {
      let res = await this.fileManager.readFile(fName);
      return JSON.parse(res);
    } catch (error) {
      throw new Error(error);
    }
  } // async readTasks

  /**
   * Додає визначну точку процесу в файл етапів
   * @param {Object} note={ua:"???",en:"???",ru:"???"} - опис точки
   */
  async addPoint(note = undefined) {
    if (note === undefined) {
      return;
    }
    let trace = 1,
      ln = this.ln + "addPoint()::";
    let now = getCurrTimeString();
    let line = now + "\t" + JSON.stringify(note) + "\n";
    await this._withFileLock(() =>
      this.fileManager.appendFile(
        this.fileName + this._fileExtensions.points,
        line
      )
    );
    log("i", ln, `Process point: "${note.en}" was appended! `);
  } //async addPoint(note

  /**
   * Повертає рядок з поточними значеннями регістрів для запиту з браузера
   *  "05.04.2024, 13:44:36\t195\t199\n"
   */
  getRegsValue() {
    let trace = 0,
      ln = this.ln + "getRegsValue()";
    let res = this.lastDataLine;
    trace ? log("i", ln, `res=`, res) : null;
    return res;
  } //getRegsValue()

  async getFile(fileName = "", fileExt = "") {
    let trace = 1,
      ln = this.ln + ` getFile(${fileName})`;
    fileName = fileName === "" ? this.fileName : fileName;
    fileExt = fileExt === "" ? this._fileExtensions.logger : fileExt;
    return await this.fileManager.readFile(fileName + fileExt);
  }

  getFilesList() {
    let trace = 0,
      ln = this.ln + "getFilesList ()::";
    trace ? log("i", ln, `Started=`) : null;
    let fList = this.fileManager.getFilesList();
    if (trace) {
      log("i", ln, `fList=`);
      console.dir(fList);
    }
    let res = [];
    for (let i = 0; i < fList.length; i++) {
      const el = fList[i].split(".");
      trace
        ? log(
            "i",
            ln,
            `${el[0]} type  "${el[1]}"  logger: ${this._fileExtensions.logger}`
          )
        : null;
      if ("." + el[1] === this._fileExtensions.logger) {
        res.push(el[0]);
      }
    }
    res.sort();
    res.reverse();
    if (trace) {
      log("i", ln, `res=`);
      console.dir(res);
    }
    return res;
  }

  async deleteFile(fileName) {
    if (fileName == this.fileName) {
      return {
        err: {
          ua: `Ви не можете видалити файл активний файл "${fileName}"`,
          en: `You can't delete active log file "${fileName}"`,
          ru: `Вы не можете удалить активный файл записи "${fileName}"`,
        },
        data: null,
      };
    }
    for (const key in this._fileExtensions) {
      if (Object.hasOwnProperty.call(this._fileExtensions, key)) {
        const ext = this._fileExtensions[key];
        try {
          await this._withFileLock(() =>
            this.fileManager.deleteFile(fileName + ext)
          );
        } catch (error) {
          log("e", error);
        }
      }
    } // for
    return {
      err: null,
      data: {
        ua: `Запис "${fileName}" успішно видалено`,
        en: `The record "${fileName}" was deleted successfully`,
        ru: `Запись "${fileName}" была успешно удалена`,
      },
    };
  } //async deleteFile(fileName

  async getLoggerArchiv(fileName = "") {
    return this.getFile(fileName, this._fileExtensions.logger);
  }

  async getPointsArchiv(fileName = "") {
    return this.getFile(fileName, this._fileExtensions.points);
  }

  async getTasksArchiv(fileName = "") {
    let trace = 1,
      ln = this.ln + `getTasksArchiv(${fileName})::`;
    trace ? log("i", ln, `Started`) : null;
    try {
      let res = await this.getFile(fileName, this._fileExtensions.tasks);
      //res = JSON.parse(res);

      if (trace) {
        log("i", ln, `res=`);
        console.dir(res);
      }
      return res;
    } catch (error) {
      throw new Error(error);
    }
    return;
  }

  getCompactHtml(req) {
    let html = pug.renderFile(
      normalizePath(
        req.locals.homeDir +
          "/controllers/loggerManager/views/loggerCompact.pug"
      ),
      {
        entity: req.entity,
        logger: req.entity.loggerManager,
      } //homeUrl: req.entity.devicesManager.homeUrl, content
    );
    return html;
  } //getCompactHtml (req){

  getFullHtml(req) {
    let chart = this.getCompactHtml(req);
    let html = pug.renderFile(
      normalizePath(
        req.locals.homeDir + "/controllers/loggerManager/views/loggerFull.pug"
      ),
      {
        req,
        lang: req.user.lang,
        entity: req.entity,
        logger: req.entity.loggerManager,
        chart: chart,
      } //homeUrl: req.entity.devicesManager.homeUrl, content
    );
    return html;
  } //getFullHtml (req)
}; // class ClassLoggerManager

/** Повертає текстове подання поточного часу
 *  винесено окремою функцією, щоб за потреби змінити формат часу в усіх файлах в одночасно
 */
function getCurrTimeString() {
  return new Date().toISOString();
}
