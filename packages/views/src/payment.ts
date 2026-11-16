// Принятый платёж строкой — что показать (13.11.2026, правки в одном месте):
// покупатель («Платежи», договор), приложение магазина (договор у прилавка) и
// кабинет (вкладка «Платежи» договора) рисуют строку каждый своим видом, но
// вид взноса, способ, статус и причину отмены берут отсюда.
//
// Покупателю — его словами (D-097): «Принято», «Отменён магазином: …»; магазину —
// «Принят», «Отменён: …» («Другое» — словами кассира; 5в «Сейфа»: без слова «сторно»).
import { t } from "@rasrochka/texts";
import type { Audience } from "./audience";

const P = t.payments;

export interface PaymentInput {
  /** regular | down_payment. */
  kind: string;
  method: string;
  /** confirmed | reversed | rejected | pending. */
  status: string;
  reversalCode?: string | null;
  /** Своими словами — при reversalCode = "other". */
  reversalReason?: string | null;
}

export interface PaymentView {
  /** Принятый первый взнос — своим видом (D-103): сиреневая плитка и кошелёк. */
  down: boolean;
  /** Платёж — первый взнос (в любом статусе): в кабинете он назван «Первый взнос». */
  downKind: boolean;
  confirmed: boolean;
  /** Сторно или отклонён — сумма зачёркнута. */
  struck: boolean;
  /** Чем внесён: «Наличные»; у взноса — «Первый взнос». */
  method: string;
  /** Как внесён — всегда способ: «Терминал» (и у взноса). */
  channel: string;
  /** Статус словами зрителя: «Принят» / «Принято», «Отменён» (магазину и покупателю). */
  status: string;
  /** Почему отменён; нет — null. */
  note: string | null;
}

function methodName(method: string): string | undefined {
  return P.method[method as keyof typeof P.method];
}

function statusName(status: string, audience: Audience): string {
  const store = P.status[status as keyof typeof P.status] ?? status;
  return audience === "buyer"
    ? (t.buyer.paymentStatus[status as keyof typeof t.buyer.paymentStatus] ?? store)
    : store;
}

function reversalNote(p: PaymentInput, audience: Audience): string | null {
  if (p.status !== "reversed" || !p.reversalCode) return null;
  const reason = P.reverse.reasons[p.reversalCode as keyof typeof P.reverse.reasons];
  if (audience === "buyer") return t.buyer.reversedBecause(reason);
  return P.reversedBecause(
    p.reversalCode === "other" && p.reversalReason ? p.reversalReason : reason,
  );
}

export function paymentView(p: PaymentInput, audience: Audience): PaymentView {
  const downKind = p.kind === "down_payment";
  const confirmed = p.status === "confirmed";
  const channel = methodName(p.method) ?? p.method;
  return {
    down: downKind && confirmed,
    downKind,
    confirmed,
    struck: p.status === "reversed" || p.status === "rejected",
    // Неизвестный способ покупателю не показываем кодом (как раньше в приложении).
    method: downKind
      ? P.kind.down_payment
      : (methodName(p.method) ?? (audience === "buyer" ? "" : p.method)),
    channel,
    status: statusName(p.status, audience),
    note: reversalNote(p, audience),
  };
}
