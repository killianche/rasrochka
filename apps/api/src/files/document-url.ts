// Подписанные ссылки на документы договора (12 §3.3): 5 минут, ключ — свой,
// выводится из JWT_SECRET. Ссылку выдают кабинет (contracts.documents, с
// записью в журнал договора) и приложение покупателя (только свой договор).
import { createHmac, timingSafeEqual } from "node:crypto";
import { CONTRACTS } from "@rasrochka/rules";

/** Подписанные ссылки на документы договора: 5 минут (12 §3.3), ключ — свой. */
export class DocumentUrls {
  private readonly key: Buffer;
  constructor(secret: string) {
    this.key = createHmac("sha256", secret).update("rasrochka:contract-doc:v1").digest();
  }
  private sig(docId: string, exp: number) {
    return createHmac("sha256", this.key).update(`${docId}|${exp}`).digest("base64url");
  }
  url(docId: string): string {
    const exp = Math.floor(Date.now() / 1000) + CONTRACTS.documentLinkTtlSec;
    return `/v1/contract-documents/${docId}?exp=${exp}&sig=${this.sig(docId, exp)}`;
  }
  verify(docId: string, exp: number, sig: string): boolean {
    if (!Number.isSafeInteger(exp) || exp * 1000 < Date.now()) return false;
    if (exp - Math.floor(Date.now() / 1000) > CONTRACTS.documentLinkTtlSec + 5) return false;
    const a = Buffer.from(this.sig(docId, exp));
    const b = Buffer.from(sig);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
