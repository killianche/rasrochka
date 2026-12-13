// Очередь отправки на телефоне (цикл 13, E2.2) — один модуль @rasrochka/offline
// (createOutbox, property-тест), здесь — только подключение: хранилище
// телефона (на человека и магазин), отправка тем же acceptPayment с ключом
// платежа, когда отправлять (сеть появилась, раз в 30 с, «Отправить сейчас»), и
// что обновить после отправки. Любой приём — через очередь: с сетью он уходит
// сразу, без сети ждёт; экран успеха показывается после записи на телефон.
import { ApiFailure, acceptPayment, unwrap } from "@rasrochka/api-client";
import { deviceStorage } from "@rasrochka/app-shell";
import {
  createOutbox,
  type Outbox,
  type OutboxEntry,
  type SendOutcome,
  uuid,
} from "@rasrochka/offline";
import { onlineManager, useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { getDeviceId } from "./device";

const FLUSH_EVERY_MS = 30_000;
/** Ушёл сразу (с сетью) — это не приём без сети: время телефона не шлём. */
const ONLINE_GRACE_MS = 30_000;

async function send(entry: OutboxEntry): Promise<SendOutcome> {
  const queued = Date.now() - Date.parse(entry.createdAt) > ONLINE_GRACE_MS || entry.attempts > 1;
  try {
    const result = await unwrap(
      acceptPayment({
        path: { id: entry.contractId },
        headers: { "idempotency-key": entry.key },
        body: {
          amountKop: entry.amountKop,
          method: entry.method,
          ...(entry.confirmUnusual ? { confirmUnusual: true } : {}),
          ...(queued ? { deviceAt: entry.acceptedAt, deviceId: await getDeviceId() } : {}),
        },
        throwOnError: false,
      }),
    );
    return {
      type: "ok",
      paymentId: result.payment.id,
      replay: result.replay,
      similar: result.payment.similarStatus === "open",
    };
  } catch (error) {
    if (error instanceof ApiFailure) {
      if (
        error.kind === "offline" ||
        error.kind === "unavailable" ||
        error.kind === "rate_limited"
      ) {
        return { type: "retry", code: error.kind };
      }
      if (error.kind === "unauthorized") return { type: "auth" };
      return { type: "final", code: error.code ?? "rejected", message: error.message };
    }
    return { type: "retry", code: "unknown" };
  }
}

const OutboxContext = createContext<Outbox | null>(null);

/**
 * Одна очередь на человека и магазин на всё приложение. Вкладки и экран
 * «Принять» (модальный, вне вкладок) ставят каждый свой <OutboxProvider>: со
 * своей копией очереди вкладки не видели приём без сети, не отправляли его, а
 * «Выйти» стирал его из хранилища (проверка 09.11.2026).
 */
const boxes = new Map<string, Outbox>();

export function outboxFor(userId: string, orgId: string): Outbox {
  const key = `rasrochka.business.outbox.${userId}.${orgId}`;
  const existing = boxes.get(key);
  if (existing) return existing;
  const box = createOutbox({
    storage: {
      load: async () => {
        const raw = await deviceStorage.get(key);
        return raw === null ? null : (JSON.parse(raw) as OutboxEntry[]);
      },
      save: (entries) =>
        entries.length === 0
          ? deviceStorage.remove(key)
          : deviceStorage.set(key, JSON.stringify(entries)),
    },
    send,
    newKey: uuid,
  });
  boxes.set(key, box);
  return box;
}

export function OutboxProvider({
  userId,
  orgId,
  children,
}: {
  userId: string;
  orgId: string;
  children: ReactNode;
}) {
  const client = useQueryClient();
  const box = useMemo(() => outboxFor(userId, orgId), [userId, orgId]);

  useEffect(() => {
    const flush = async () => {
      if (box.pending().length === 0) return;
      const result = await box.flush();
      if (result.sent > 0 || result.failed > 0) {
        await client.invalidateQueries({ queryKey: ["business", orgId] });
      }
      await box.prune();
    };
    void box.ready().then(flush);
    const off = onlineManager.subscribe((online) => {
      if (online) void flush();
    });
    const timer = setInterval(() => void flush(), FLUSH_EVERY_MS);
    return () => {
      off();
      clearInterval(timer);
    };
  }, [box, client, orgId]);

  return <OutboxContext.Provider value={box}>{children}</OutboxContext.Provider>;
}

/** Очередь и её строки (перерисовка на каждое изменение). */
export function useOutbox() {
  const box = useContext(OutboxContext);
  if (!box) throw new Error("useOutbox() вне <OutboxProvider>");
  const entries = useSyncExternalStore(box.subscribe, box.list, box.list);
  return { box, entries };
}
