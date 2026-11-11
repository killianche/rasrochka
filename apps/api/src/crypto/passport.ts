// Паспорт клиента (D-023, D-074): шифртекст AES-256-GCM с контекстом
// «passport:<id человека>» (чужую запись не подставить), поиск дублей — HMAC
// серии и номера на отдельном ключе PASSPORT_HMAC_KEY, открыто — только 4
// последние цифры номера для маскировки.
import { createHmac } from "node:crypto";
import type { Passport } from "@rasrochka/contracts";
import { SecretBox } from "./secret-box";

export interface PassportData {
  series: string;
  number: string;
  issuedBy: string | null;
  issuedAt: string | null;
  divisionCode: string | null;
}

export const passportContext = (personId: string) => `passport:${personId}`;

/** Серия и номер — только цифры, остальное — как ввели или null. */
export function normalizePassport(p: Passport): PassportData {
  const code = p.divisionCode?.replace("-", "") ?? null;
  return {
    series: p.series,
    number: p.number,
    issuedBy: p.issuedBy?.trim() || null,
    issuedAt: p.issuedAt ?? null,
    divisionCode: code === null ? null : `${code.slice(0, 3)}-${code.slice(3)}`,
  };
}

/**
 * Строка поиска — паспорт целиком (11.11.2026): ровно 10 цифр — серия и номер;
 * пробелы, «№» и дефисы между ними допустимы. Иначе null: по части номера не
 * ищем — в базе только HMAC серии и номера (D-074).
 */
export function passportQuery(
  q: string | null | undefined,
): { series: string; number: string } | null {
  if (!q || !/^[\d\s№-]+$/.test(q)) return null;
  const digits = q.replace(/\D/g, "");
  return digits.length === 10 ? { series: digits.slice(0, 4), number: digits.slice(4) } : null;
}

export class PassportVault {
  private readonly box: SecretBox;
  private readonly hmacKey: Buffer;

  constructor(dataKeyBase64: string, hmacKeyBase64: string) {
    this.box = new SecretBox(Buffer.from(dataKeyBase64, "base64"));
    this.hmacKey = Buffer.from(hmacKeyBase64, "base64");
  }

  /**
   * HMAC-SHA256 «v1|серия|номер»: одинаков для одного паспорта, без расшифровки.
   * Версия во входе — чтобы ключ можно было сменить (пересчитать все хэши).
   * Соли нет и быть не может: иначе не найти дубль. Поэтому при утечке дампа
   * вместе с этим ключом серия и номер перебираются (D-074) — ключ хранится
   * отдельно от базы и от DATA_ENCRYPTION_KEY.
   */
  hash(series: string, number: string): Buffer {
    return createHmac("sha256", this.hmacKey).update(`v1|${series}|${number}`).digest();
  }

  seal(personId: string, data: PassportData): Buffer {
    return this.box.seal(Buffer.from(JSON.stringify(data), "utf8"), passportContext(personId));
  }

  open(personId: string, sealed: Buffer): PassportData {
    return JSON.parse(this.box.open(sealed, passportContext(personId)).toString("utf8"));
  }
}
