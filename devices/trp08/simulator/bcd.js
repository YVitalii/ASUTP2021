/**
 * 1255 → Buffer[0x01, 0x02, 0x05, 0x05]
 * Кожна десяткова цифра займає один байт. Коротке число доповнюється нулями до 4 цифр.
 * @param {Number} number
 * @returns {Buffer}
 */
function NumberToBCD(number) {
  const n = Number(number);
  if (!Number.isInteger(n) || n < 0)
    throw new Error("number must be a non-negative integer");

  const digits = String(n).padStart(4, "0");
  return Buffer.from([...digits].map((digit) => Number(digit)));
}

/**
 * Buffer[0x01, 0x02, 0x05, 0x05] → 1255
 * @param {Buffer|Uint8Array} buffer
 * @returns {Number}
 */
function BCDtoNumber(buffer) {
  if (!Buffer.isBuffer(buffer) && !(buffer instanceof Uint8Array))
    throw new Error("buffer must be a Buffer");

  let value = 0;
  for (const digit of buffer) {
    if (digit > 9) throw new Error("BCD digit must be 0..9");
    value = value * 10 + digit;
  }
  return value;
}

/**
 * [0x01, 0x02, 0x05, 0x05] → "12:55" → 12*60+55
 * @param {Buffer|Uint8Array} buffer
 * @returns {Number} хвилини
 */
function BCDtoMinutes(buffer) {
  const value = BCDtoNumber(buffer);
  const hours = Math.floor(value / 100);
  const minutes = value % 100;
  if (minutes > 59) throw new Error("minutes must be 0..59");
  return hours * 60 + minutes;
}

/**
 * 12*60+55 → "12:55" → [0x01, 0x02, 0x05, 0x05]
 * @param {Number} number хвилини
 * @returns {Buffer}
 */
function MinutesToBCD(number) {
  const n = Number(number);
  if (!Number.isInteger(n) || n < 0)
    throw new Error("number must be a non-negative integer");

  const hours = Math.floor(n / 60);
  const minutes = n % 60;
  return NumberToBCD(hours * 100 + minutes);
}

module.exports = { NumberToBCD, BCDtoNumber, BCDtoMinutes, MinutesToBCD };
