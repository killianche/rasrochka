// Телефон для входа: мобильные номера РФ. В поле человек видит маску
// +7 (928) 123-45-67, внутри хранятся 10 национальных цифр, в API уходит
// E.164 +79XXXXXXXXX — та же форма, что users.phone в базе и normalizePhone в
// apps/api (сервер проверяет номер сам; здесь — чтобы не слать заведомо неверный).

const NATIONAL_LENGTH = 10;

/**
 * Национальные цифры из любого ввода: набор поверх маски, вставка
 * «8 928 123-45-67», «+79281234567», «тел.: 8 (928)…». Первая 8 или 7 — код
 * страны (мобильные номера начинаются с 9), лишние цифры отбрасываются.
 */
export function parsePhoneInput(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  // Первая 8 или 7 (в том числе из «+7») — код страны.
  if (/^[78]/.test(digits)) digits = digits.slice(1);
  return digits.slice(0, NATIONAL_LENGTH);
}

/** Маска по мере ввода: 9281 → «+7 (928) 1». Пусто — пусто, чтобы был виден пример. */
export function formatPhone(national: string): string {
  if (national === "") return "";
  const code = national.slice(0, 3);
  const a = national.slice(3, 6);
  const b = national.slice(6, 8);
  const c = national.slice(8, 10);
  let out = `+7 (${code}`;
  if (a) out += `) ${a}`;
  if (b) out += `-${b}`;
  if (c) out += `-${c}`;
  return out;
}

/** Полный мобильный номер: 10 цифр, первая — 9. */
export function isMobileNational(national: string): boolean {
  return /^9\d{9}$/.test(national);
}

/** +79281234567 — форма для API. */
export function toE164(national: string): string {
  return `+7${national}`;
}
