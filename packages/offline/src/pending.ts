// Защита на одном телефоне (E2.4, вариант А): что по договору уже принято на
// этом телефоне и какой остаток показать на «Принять». Кэш договора на телефоне
// («Сегодня», поиск) мог не узнать о приёме — тогда остаток в кэше прежний.
// Сервер решает сам; здесь — только то, что видно глазами. Деньги — целые копейки.
//
// Что показываем строкой «уже принято» и для чего просим одно подтверждение:
// любой ждущий (queued, sending) и любой отправленный, пока он держится на
// телефоне (OFFLINE.sentKeepMinutes), — независимо от времени кэша.
//
// Что вычитаем из остатка — только то, чего кэш точно не видел (время кэша —
// когда его получили или сохранили, по часам этого же телефона):
//   • sent — если отправлен позже кэша (связь мигнула, кэш не перезапросился);
//     отправлен раньше — кэш его уже учёл;
//   • queued / sending — если принят позже кэша. Принят раньше кэша и всё ещё
//     ждёт — нельзя честно различить «до сервера не дошёл» и «дошёл, но ответ
//     потерялся» (тогда свежий кэш его уже учёл). Компромисс: не вычитаем, чтобы
//     не занизить остаток ложно и не отказать «больше остатка»; строка и
//     подтверждение всё равно показываются. Узкое окно: запрос кэша ушёл до
//     отправки, ответ пришёл после — платёж не вычтется, но строка и
//     подтверждение есть.
// failed намеренно не входит никуда: сервер его не принял, деньги у кассира —
// исправляют через «Не отправлено» (outbox-summary), а не здесь.
import type { OutboxEntry } from "./outbox";

export type PhoneEntry = Pick<
  OutboxEntry,
  "contractId" | "amountKop" | "status" | "createdAt" | "sentAt"
>;

export interface ContractOnPhone {
  /** Ждёт отправки (queued, sending), копеек. */
  waitingKop: number;
  /** Отправлено и ещё держится на телефоне, копеек. */
  sentKop: number;
  /** Чего кэш договора не видел — вычитается из остатка, копеек. */
  unseenKop: number;
  /** Остаток из кэша минус unseenKop; не ниже 0. */
  remainingKop: number;
}

export function contractOnPhone(
  entries: readonly PhoneEntry[],
  contractId: string,
  cachedRemainingKop: number,
  cachedAt: number,
): ContractOnPhone {
  let waitingKop = 0;
  let sentKop = 0;
  let unseenKop = 0;
  for (const e of entries) {
    if (e.contractId !== contractId) continue;
    if (e.status === "queued" || e.status === "sending") {
      waitingKop += e.amountKop;
      if (Date.parse(e.createdAt) > cachedAt) unseenKop += e.amountKop;
    } else if (e.status === "sent") {
      sentKop += e.amountKop;
      if (Date.parse(e.sentAt ?? "") > cachedAt) unseenKop += e.amountKop;
    }
  }
  return {
    waitingKop,
    sentKop,
    unseenKop,
    remainingKop: Math.max(0, cachedRemainingKop - unseenKop),
  };
}
