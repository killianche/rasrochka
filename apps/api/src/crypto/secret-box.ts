// Шифрование секретов в базе (D-023: AES-GCM в приложении): секрет TOTP
// админа, потом — паспорт клиента. Ключ — только в окружении сервера
// (DATA_ENCRYPTION_KEY, 32 байта в base64), в базе — шифртекст.
//
// Формат: 1 байт версии | 12 байт IV | 16 байт тега | шифртекст. Связанные
// данные (AAD) — «назначение:владелец», например «totp:<id пользователя>»:
// шифртекст, переложенный в чужую строку или чужое поле, не расшифруется.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const VERSION = 1;
const IV_BYTES = 12;
const TAG_BYTES = 16;
export const DATA_KEY_BYTES = 32;

export class SecretBoxError extends Error {
  override name = "SecretBoxError";
}

/** Ключ из base64: ровно 32 байта, иначе ошибка (без значения в тексте). */
export function parseDataKey(base64: string): Buffer {
  const key = Buffer.from(base64, "base64");
  if (key.length !== DATA_KEY_BYTES || key.toString("base64") !== base64.trim()) {
    throw new SecretBoxError("ключ шифрования — 32 байта в base64");
  }
  return key;
}

export class SecretBox {
  constructor(private readonly key: Buffer) {
    if (key.length !== DATA_KEY_BYTES) throw new SecretBoxError("ключ шифрования — 32 байта");
  }

  seal(plain: Buffer, context: string): Buffer {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    cipher.setAAD(Buffer.from(context, "utf8"));
    const body = Buffer.concat([cipher.update(plain), cipher.final()]);
    return Buffer.concat([Buffer.from([VERSION]), iv, cipher.getAuthTag(), body]);
  }

  /** Чужой ключ, чужой контекст или испорченные байты — ошибка, а не мусор. */
  open(sealed: Buffer, context: string): Buffer {
    if (sealed.length < 1 + IV_BYTES + TAG_BYTES + 1 || sealed[0] !== VERSION) {
      throw new SecretBoxError("неизвестный формат шифртекста");
    }
    const iv = sealed.subarray(1, 1 + IV_BYTES);
    const tag = sealed.subarray(1 + IV_BYTES, 1 + IV_BYTES + TAG_BYTES);
    const body = sealed.subarray(1 + IV_BYTES + TAG_BYTES);
    const decipher = createDecipheriv("aes-256-gcm", this.key, iv);
    decipher.setAAD(Buffer.from(context, "utf8"));
    decipher.setAuthTag(tag);
    try {
      return Buffer.concat([decipher.update(body), decipher.final()]);
    } catch {
      throw new SecretBoxError("шифртекст не расшифровался");
    }
  }
}
