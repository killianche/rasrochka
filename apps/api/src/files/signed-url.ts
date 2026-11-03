// Подписанные ссылки на приватные файлы (фото каталога до витрины): <img src>
// не шлёт заголовок входа, поэтому право на файл — подпись в ссылке. Срок —
// до конца следующего часа: внутри часа ссылка одна и та же, и браузер берёт
// картинку из кэша. Ключ подписи выводится из JWT_SECRET — нового секрета нет.
import { createHmac, timingSafeEqual } from "node:crypto";

const HOUR = 3600;

export class SignedFileUrls {
  private readonly key: Buffer;

  constructor(
    jwtSecret: string,
    private readonly now: () => number = () => Date.now(),
  ) {
    this.key = createHmac("sha256", jwtSecret).update("rasrochka:file-url:v1").digest();
  }

  private sig(fileId: string, exp: number): string {
    return createHmac("sha256", this.key).update(`${fileId}|${exp}`).digest("base64url");
  }

  /** «/v1/files/<id>?exp=…&sig=…» — путь от корня API. */
  url(fileId: string): string {
    const nowSec = Math.floor(this.now() / 1000);
    const exp = (Math.floor(nowSec / HOUR) + 2) * HOUR;
    return `/v1/files/${fileId}?exp=${exp}&sig=${this.sig(fileId, exp)}`;
  }

  /** Подпись верна и срок не вышел. */
  verify(fileId: string, exp: number, sig: string): boolean {
    if (!Number.isSafeInteger(exp) || exp * 1000 < this.now()) return false;
    const expected = Buffer.from(this.sig(fileId, exp));
    const given = Buffer.from(sig);
    return expected.length === given.length && timingSafeEqual(expected, given);
  }
}

/** Тип картинки по первым байтам — не по заголовку и не по имени файла. */
export function sniffImage(bytes: Buffer): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}
