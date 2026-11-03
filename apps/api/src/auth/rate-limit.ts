// Лимиты частоты запроса кода (docs/10 §7): номер — 1 код в 60 с, 3 в час,
// 5 в сутки; IP — 10 в час. Счёт ведётся по otp_codes в базе: переживает
// перезапуск и работает при нескольких процессах API.

export interface WindowLimit {
  windowSec: number;
  max: number;
}

export const PHONE_LIMITS: readonly WindowLimit[] = [
  { windowSec: 60, max: 1 },
  { windowSec: 3600, max: 3 },
  { windowSec: 86400, max: 5 },
];

export const IP_LIMITS: readonly WindowLimit[] = [{ windowSec: 3600, max: 10 }];

/** Самое длинное окно — дальше история попыток не нужна. */
export const LONGEST_WINDOW_SEC = 86400;

/**
 * Через сколько секунд можно снова (для Retry-After) или null — можно сейчас.
 * times — моменты прошлых попыток (секунды). В окне W уже max попыток — ждём,
 * пока max-я с конца выйдет из окна.
 */
export function retryAfterSec(
  times: readonly number[],
  nowSec: number,
  limits: readonly WindowLimit[],
): number | null {
  const recentFirst = [...times].sort((a, b) => b - a);
  let wait = 0;
  for (const { windowSec, max } of limits) {
    const inWindow = recentFirst.filter((t) => t > nowSec - windowSec);
    const pivot = inWindow[max - 1];
    if (pivot !== undefined) wait = Math.max(wait, pivot + windowSec - nowSec);
  }
  return wait > 0 ? Math.max(1, Math.ceil(wait)) : null;
}

/**
 * Адрес для лимитов. IPv4 в записи IPv6 (::ffff:1.2.3.4) — обычный IPv4:
 * иначе сеть /56 для IPv6 склеила бы в один лимит всех IPv4-клиентов.
 * Сами сети /56 для IPv6 считает SQL (у арендованного сервера тысячи /64).
 */
export function normalizeIp(ip: string): string {
  return ip.startsWith("::ffff:") && ip.includes(".") ? ip.slice(7) : ip;
}
