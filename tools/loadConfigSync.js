const fs = require("fs");
const path = require("path");

function createDefault(filePath, defaults) {
  fs.writeFileSync(filePath, JSON.stringify(defaults, null, 2), "utf8");
  return defaults;
}

/**
 * Синхронно читає JSON-конфіг.
 * Тека filePath має існувати, інакше помилка.
 * Немає файла, помилка читання або невалідний JSON → записує defaults і повертає їх.
 * @param {String} filePath
 * @param {Object} [defaults={}]
 * @returns {Object}
 */
function loadConfigSync(filePath, defaults = {}) {
  if (defaults == null || typeof defaults !== "object" || Array.isArray(defaults))
    defaults = {};

  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) throw new Error(`Directory not found: ${dir}`);

  if (!fs.existsSync(filePath)) return createDefault(filePath, defaults);

  let raw;
  try {
    raw = fs.readFileSync(filePath, "utf8");
  } catch (error) {
    return createDefault(filePath, defaults);
  }

  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data))
      return createDefault(filePath, defaults);
    return data;
  } catch (error) {
    return createDefault(filePath, defaults);
  }
}

module.exports = loadConfigSync;
