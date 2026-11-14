// Код короткой ссылки /p/:код, /s/:код (E3.10, D-126): id товара или магазина
// в base64url — 22 знака вместо 36. Не секрет и не счётчик: по коду видно
// только то, что и так на витрине. Полный UUID тоже принимается.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE = /^[A-Za-z0-9_-]{22}$/;

/** UUID → 22 знака base64url. */
export function shareCode(id: string): string {
  return Buffer.from(id.replace(/-/g, ""), "hex").toString("base64url");
}

/** Код или UUID → UUID в нижнем регистре; не похоже ни на то, ни на другое — null. */
export function parseShareCode(code: string): string | null {
  if (UUID.test(code)) return code.toLowerCase();
  if (!CODE.test(code)) return null;
  const bytes = Buffer.from(code, "base64url");
  // Последний знак несёт лишние биты: код, который не даёт обратно себя же, — чужой.
  if (bytes.length !== 16 || bytes.toString("base64url") !== code) return null;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Абсолютная ссылка на страницу; без адреса приложения покупателя — null. */
export function shareUrl(base: string | null, kind: "p" | "s", id: string): string | null {
  return base === null ? null : `${base.replace(/\/+$/, "")}/${kind}/${shareCode(id)}`;
}
