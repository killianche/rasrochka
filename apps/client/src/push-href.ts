// Куда ведёт касание push покупателя (E1.7, D-133): напоминание о платеже —
// договор (если платёж один) или «Рассрочки»; поручителю о просрочке (D-134) —
// окно «Вы поручитель»; запрос подтверждения договора (D-142) — окно
// подтверждения; любые другие данные — никуда.
import { clientHref } from "@rasrochka/rules";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function pushHref(data: unknown): string | null {
  if (typeof data !== "object" || data === null) return null;
  const { type, contractId } = data as Record<string, unknown>;
  if (type === "guarantor.overdue") {
    return typeof contractId === "string" && UUID.test(contractId)
      ? clientHref("guarantee", { id: contractId })
      : clientHref("guarantees");
  }
  if (type === "contract.confirm") {
    return typeof contractId === "string" && UUID.test(contractId)
      ? clientHref("contract-confirm", { id: contractId })
      : clientHref("installments");
  }
  if (type !== "payment.reminder") return null;
  return typeof contractId === "string" && UUID.test(contractId)
    ? clientHref("contract", { id: contractId })
    : clientHref("installments");
}
