// Очередь отправки (D-029, D-092, цикл 13): платёж, принятый у прилавка без
// сети, записывается на телефоне со своим Idempotency-Key (один ключ на платёж,
// навсегда) и уходит, когда связь появилась. Сервер решает той же
// payment_accept: повтор с тем же ключом — тот же платёж, второго нет.
//
// Состояния: queued → sending → sent | failed. «sending» после падения
// приложения снова становится «queued» — ключ тот же, поэтому безопасно.
// Отказ сервера по делу (договора нет, больше остатка, нет права) — «failed»
// с причиной, больше не шлём: решает человек. «Нет сети», 5xx, 429 — снова в
// очередь. Вход истёк — очередь стоит до входа, ничего не теряется.
//
// Модуль без React и без платформы: хранилище и отправка передаются снаружи
// (приложение магазина — SecureStore/localStorage и сгенерированный клиент API).
import { OFFLINE, type PaymentMethod } from "@rasrochka/rules";

export type OutboxStatus = "queued" | "sending" | "sent" | "failed";

/** Что принял кассир: договор (для строки в «Сегодня»), сумма, способ. */
export interface PaymentDraft {
  contractId: string;
  number: string;
  clientName: string;
  amountKop: number;
  method: PaymentMethod;
  /** Кассир подтвердил необычную сумму (PAYMENTS.unusualDueMultiple). */
  confirmUnusual?: boolean;
}

export interface OutboxEntry extends PaymentDraft {
  /** Idempotency-Key — один на платёж, создаётся при записи на телефон. */
  key: string;
  /** Время приёма по часам сервера: часы телефона + поправка сверки. */
  acceptedAt: string;
  /** Время по часам телефона — в журнал, если часы врали. */
  deviceAt: string;
  createdAt: string;
  status: OutboxStatus;
  attempts: number;
  paymentId?: string;
  sentAt?: string;
  /** Сервер пометил похожий приём (D-092): владелец проверит. */
  similar?: boolean;
  reason?: { code: string; message: string };
}

export type SendOutcome =
  | { type: "ok"; paymentId: string; replay: boolean; similar: boolean }
  /** Нет сети, сервер недоступен, 429 — попробуем ещё. */
  | { type: "retry"; code: string }
  /** Отказ по делу — больше не шлём. */
  | { type: "final"; code: string; message: string }
  /** Вход истёк: ждём входа. */
  | { type: "auth" };

export interface OutboxStorage {
  load(): Promise<OutboxEntry[] | null>;
  save(entries: OutboxEntry[]): Promise<void>;
}

/** Почему нельзя принять без сети (или null — можно). */
export type OfflineRefusal = "too_big" | "method" | "pending_full" | null;

export interface FlushResult {
  sent: number;
  failed: number;
  needsSignIn: boolean;
}

export function memoryStorage(initial: OutboxEntry[] = []): OutboxStorage {
  let saved: OutboxEntry[] = structuredClone(initial);
  return {
    load: async () => structuredClone(saved),
    save: async (entries) => {
      saved = structuredClone(entries);
    },
  };
}

const PENDING: readonly OutboxStatus[] = ["queued", "sending"];

export function createOutbox({
  storage,
  send,
  newKey,
  now = Date.now,
}: {
  storage: OutboxStorage;
  send: (entry: OutboxEntry) => Promise<SendOutcome>;
  newKey: () => string;
  now?: () => number;
}) {
  let entries: OutboxEntry[] = [];
  let loaded: Promise<void> | null = null;
  let flushing: Promise<FlushResult> | null = null;
  const listeners = new Set<() => void>();

  const persist = async () => {
    await storage.save(entries);
    for (const l of listeners) l();
  };
  const patch = (key: string, change: Partial<OutboxEntry>) => {
    entries = entries.map((e) => (e.key === key ? { ...e, ...change } : e));
  };
  const pending = () => entries.filter((e) => PENDING.includes(e.status));

  async function run(): Promise<FlushResult> {
    const result: FlushResult = { sent: 0, failed: 0, needsSignIn: false };
    // По одному и по порядку приёма: так разнесение на сервере идёт, как у прилавка.
    for (const e of pending()) {
      patch(e.key, { status: "sending", attempts: e.attempts + 1 });
      await persist();
      const current = entries.find((x) => x.key === e.key) as OutboxEntry;
      let outcome: SendOutcome;
      try {
        outcome = await send(current);
      } catch {
        outcome = { type: "retry", code: "unknown" };
      }
      if (outcome.type === "ok") {
        patch(e.key, {
          status: "sent",
          paymentId: outcome.paymentId,
          similar: outcome.similar,
          sentAt: new Date(now()).toISOString(),
        });
        result.sent++;
      } else if (outcome.type === "final") {
        patch(e.key, {
          status: "failed",
          reason: { code: outcome.code, message: outcome.message },
        });
        result.failed++;
      } else {
        patch(e.key, { status: "queued" });
      }
      await persist();
      if (outcome.type === "auth") {
        result.needsSignIn = true;
        break;
      }
      // Нет сети — следующие тоже не уйдут: не мучаем сеть.
      if (outcome.type === "retry") break;
    }
    return result;
  }

  return {
    ready(): Promise<void> {
      loaded ??= storage.load().then((saved) => {
        // «Отправляется» на момент падения — снова в очередь, ключ тот же.
        entries = (saved ?? []).map((e) =>
          e.status === "sending" ? { ...e, status: "queued" } : e,
        );
      });
      return loaded;
    },
    list: (): readonly OutboxEntry[] => entries,
    get: (key: string) => entries.find((e) => e.key === key),
    pending,
    failed: () => entries.filter((e) => e.status === "failed"),
    /** Ждёт ли что-то по договору: пилюля «ждёт отправки» в строке «Сегодня». */
    forContract: (contractId: string) => entries.filter((e) => e.contractId === contractId),
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /** Можно ли принять без сети (с сетью — всегда null: решает сервер). */
    check(d: PaymentDraft, { online = false }: { online?: boolean } = {}): OfflineRefusal {
      if (online) return null;
      if (!OFFLINE.methods.includes(d.method)) return "method";
      if (d.amountKop > OFFLINE.maxPaymentKop) return "too_big";
      const wait = pending();
      const waitKop = wait.reduce((s, e) => s + e.amountKop, 0);
      if (wait.length >= OFFLINE.maxPending || waitKop + d.amountKop > OFFLINE.maxPendingKop) {
        return "pending_full";
      }
      return null;
    },

    /**
     * Записать платёж на телефон. Возвращает после записи в хранилище — экран
     * «Принято на этом телефоне» показывается только после неё.
     */
    async add(d: PaymentDraft, { skewMs }: { skewMs: number }): Promise<OutboxEntry> {
      await this.ready();
      const at = now();
      const entry: OutboxEntry = {
        ...d,
        key: newKey(),
        acceptedAt: new Date(at + skewMs).toISOString(),
        deviceAt: new Date(at).toISOString(),
        createdAt: new Date(at).toISOString(),
        status: "queued",
        attempts: 0,
      };
      entries = [...entries, entry];
      await persist();
      return entry;
    },

    /** Отправить ждущее. Одновременно идёт одна отправка: второй вызов ждёт первую. */
    flush(): Promise<FlushResult> {
      flushing ??= this.ready()
        .then(run)
        .finally(() => {
          flushing = null;
        });
      return flushing;
    },

    /** Убрать отправленное старше OFFLINE.sentKeepMinutes. */
    async prune(): Promise<void> {
      const edge = now() - OFFLINE.sentKeepMinutes * 60_000;
      const before = entries.length;
      entries = entries.filter((e) => e.status !== "sent" || Date.parse(e.sentAt ?? "") > edge);
      if (entries.length !== before) await persist();
    },

    /** «Понятно» у отклонённого: владелец разберётся в кабинете. Ждущие не скрываются. */
    async dismiss(key: string): Promise<void> {
      entries = entries.filter((e) => !(e.key === key && e.status === "failed"));
      await persist();
    },

    /** Выйти или сменить магазин можно, только когда ничего не ждёт отправки (иначе деньги потеряются). */
    canSignOut: () => pending().length === 0,

    /** Стереть всё (выход, смена магазина — после canSignOut). */
    async clear(): Promise<void> {
      entries = [];
      await persist();
    },
  };
}

export type Outbox = ReturnType<typeof createOutbox>;
