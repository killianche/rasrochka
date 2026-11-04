// Второй шаг входа админа платформы (10 §4.2): TOTP по RFC 6238 — HMAC-SHA1,
// шаг 30 секунд, 6 цифр (так считают Google Authenticator, Яндекс Ключ,
// 1Password). Принимаем текущий шаг и по одному соседнему (часы телефона
// расходятся); номер принятого шага запоминается — тот же код дважды не войдёт.

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { t } from "@rasrochka/texts";

export const TOTP_STEP_SEC = 30;
export const TOTP_DIGITS = 6;
/** Сколько соседних шагов принимаем в каждую сторону. */
const DRIFT_STEPS = 1;
/** Секрет — 20 байт (160 бит), как советует RFC 4226 §4. */
const SECRET_BYTES = 20;

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text: string): Buffer {
  const clean = text.replace(/[\s=-]/g, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    if (index < 0) throw new Error("не base32");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function newTotpSecret(): Buffer {
  return randomBytes(SECRET_BYTES);
}

/** Номер шага для момента времени (мс). */
export function totpStep(nowMs: number): number {
  return Math.floor(nowMs / 1000 / TOTP_STEP_SEC);
}

/** Код шага (RFC 4226 §5.3, динамическое усечение). */
export function totpCode(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac("sha1", secret).update(counter).digest();
  const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
  const binary = hmac.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, "0");
}

/**
 * Шаг, которому соответствует код, или null. Повтор (шаг не позже последнего
 * принятого) проверяет вызывающий. Сравнение — за постоянное время.
 */
export function matchTotp(secret: Buffer, code: string, nowMs: number): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const now = totpStep(nowMs);
  let matched: number | null = null;
  for (let step = now - DRIFT_STEPS; step <= now + DRIFT_STEPS; step++) {
    const expected = Buffer.from(totpCode(secret, step));
    // Проверяем все шаги, без раннего выхода: время ответа не выдаёт, какой совпал.
    if (timingSafeEqual(expected, Buffer.from(code)) && matched === null) matched = step;
  }
  return matched;
}

/** Строка для приложения-аутентификатора (QR или ручной ввод). */
export function otpauthUri(secret: Buffer, account: string): string {
  const label = encodeURIComponent(`${t.domain.appName}:${account}`);
  const issuer = encodeURIComponent(t.domain.appName);
  return `otpauth://totp/${label}?secret=${base32Encode(secret)}&issuer=${issuer}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_STEP_SEC}`;
}
