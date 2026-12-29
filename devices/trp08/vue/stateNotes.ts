/** Розшифровка state з devices/trp08/driver.js. */

export const STATE_NOTES: Record<number, string> = {
  7: "Стоп",
  27: "Пуск",
  71: "Аварія в режимі Стоп",
  87: "Аварія в режимі Пуск",
};

export function stateNote(code: unknown): string {
  return STATE_NOTES[Number(code)] ?? "";
}

export function isRunningState(code: unknown): boolean {
  return stateNote(code).includes("Пуск");
}
