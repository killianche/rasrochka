// Справка «Долга нет» (цикл 11, Д-8): одна выдача на магазин (карточка
// договора) и покупателя (приложение). Данные и право — функции базы
// payoff_certificate_data / payoff_certificate_issue (0043); здесь — PDF и код
// проверки. Байты — после записи в базу (как лист операции): сбой записи
// откатывает и учёт.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { businessToday, PAYOFF_CERTIFICATE } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { DbTx } from "../db/client";
import type { FileStorage } from "../files/storage";
import { renderPayoffCertificate } from "./pdf";

/** Crockford base32: без I, L, O, U — их не спутать с 1, 0 и V при вводе. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** Новый код: codeLength знаков по 5 случайных бит (16 → 80 бит). */
export function newVerifyCode(): string {
  const bits = PAYOFF_CERTIFICATE.codeLength * 5;
  const bytes = randomBytes(Math.ceil(bits / 8));
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  let out = "";
  for (let i = 0; i < PAYOFF_CERTIFICATE.codeLength; i++) {
    out = ALPHABET[Number(n & 31n)] + out;
    n >>= 5n;
  }
  return out;
}

/** «7K2M9QXAP4TDH3WN» → «7K2M-9QXA-P4TD-H3WN» — как на справке. */
export function formatVerifyCode(code: string): string {
  const g = PAYOFF_CERTIFICATE.codeGroup;
  return code.match(new RegExp(`.{1,${g}}`, "g"))?.join("-") ?? code;
}

/**
 * Код, который человек ввёл: регистр, пробелы и дефисы не важны; O → 0,
 * I и L → 1 (как принято в Crockford). Не код — null.
 */
export function parseVerifyCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  if (code.length !== PAYOFF_CERTIFICATE.codeLength) return null;
  return [...code].every((ch) => ALPHABET.includes(ch)) ? code : null;
}

type Json = Record<string, unknown>;

/**
 * Справка по договору: уже выдана — её id и код; нет — PDF, запись в базу,
 * байты в хранилище. Право, «чей договор» и «закрыт ли» проверяет база.
 */
export async function issuePayoffCertificate(
  tx: DbTx,
  storage: FileStorage,
  contractId: string,
  ip: string,
  checkBaseUrl: string | null,
): Promise<{ documentId: string; number: string; verifyCode: string }> {
  const { rows } = await tx.execute<{ d: Json }>(
    sql`select public.payoff_certificate_data(${contractId}::uuid) as d`,
  );
  const d = rows[0]?.d as Json;
  const number = t.contracts.payoff.number(String(d.number));
  if (d.documentId) {
    await tx.execute(
      sql`select public.payoff_certificate_link_log(${contractId}::uuid, ${String(d.documentId)}::uuid, ${ip}::inet)`,
    );
    return {
      documentId: String(d.documentId),
      number,
      verifyCode: formatVerifyCode(String(d.verifyCode)),
    };
  }
  const code = newVerifyCode();
  const seller = d.seller as Json;
  const buyer = d.buyer as Json;
  const pdf = await renderPayoffCertificate({
    number,
    contractNumber: String(d.number),
    issuedOn: businessToday(),
    signedOn: String(d.signedOn),
    closedOn: String(d.closedOn),
    lastPaidOn: d.lastPaidOn ? String(d.lastPaidOn) : null,
    seller: {
      name: String(seller.name),
      inn: (seller.inn as string | null) ?? null,
      address: (seller.address as string | null) ?? null,
      phone: (seller.phone as string | null) ?? null,
    },
    buyerName: [buyer.lastName, buyer.firstName, buyer.middleName].filter(Boolean).join(" "),
    items: (d.items as Json[]).map((i) => ({
      name: String(i.name),
      qty: Number(i.qty),
      amountKop: BigInt(String(i.amountKop)),
    })),
    totalKop: BigInt(String(d.totalKop)),
    paidKop: BigInt(String(d.paidKop)),
    waivedKop: BigInt(String(d.waivedKop)),
    verifyCode: formatVerifyCode(code),
    checkUrl: checkBaseUrl === null ? null : `${checkBaseUrl.replace(/\/$/, "")}/proverka`,
  });
  const fileId = randomUUID();
  const sheet = {
    fileId,
    key: `contracts/certificates/${fileId}.pdf`,
    size: pdf.length,
    sha256: createHash("sha256").update(pdf).digest("hex"),
  };
  const { rows: issued } = await tx.execute<{ r: Json }>(
    sql`select public.payoff_certificate_issue(${contractId}::uuid, ${JSON.stringify(sheet)}::jsonb,
          ${code}, ${ip}::inet) as r`,
  );
  const r = issued[0]?.r as Json;
  // Двое нажали одновременно: база вернула справку первого — свой файл не пишем.
  if (r.created === true) await storage.put(sheet.key, pdf);
  return {
    documentId: String(r.id),
    number,
    verifyCode: formatVerifyCode(String(r.verifyCode)),
  };
}
