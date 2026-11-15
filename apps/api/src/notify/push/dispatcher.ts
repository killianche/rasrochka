// Очередь уведомлений (D-131, D-133, docs/06 §5): строки notifications кладёт
// база (заявка покупателя — триггер 0074, напоминания покупателю — ночной план
// 0075), API их отправляет. Раз в NOTIFICATIONS.pollEverySec и сразу по kick
// (новая заявка) забирает созревшие: push о заявке (app_push_claim: тихие часы
// прошли, заявка ещё новая, право есть) — на телефоны приложения магазина,
// напоминания (app_reminder_claim) — покупателю push или SMS (ReminderSender).
// Текст — из packages/texts здесь, в базе только ссылки.
import { formatRub } from "@rasrochka/core";
import { businessHref, clientHref, NOTIFICATIONS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";
import type { Db } from "../../db/client";
import { groupReminders, ReminderSender } from "../reminders";
import type { SmsSender } from "../sms";
import { PUSH_PROVIDERS, type PushProvider, type PushSender } from "./sender";
import type { PushMessage } from "./types";

type Claimed = {
  id: string;
  user_id: string;
  org_id: string;
  code: string;
  request_id: string | null;
  product_title: string | null;
  buyer_name: string | null;
  devices: { id: string; provider: string; token: string }[];
  /** Метка захвата строкой (микросекунды): app_push_done примет итог только с ней. */
  locked_at: string;
};

type Result = "sent" | "retry" | "failed" | "cancelled";

/** Сводка магазину или push поручителю (app_notice_claim, D-134). */
type Notice = {
  id: string;
  user_id: string;
  org_id: string | null;
  code: string;
  contract_id: string | null;
  data: Record<string, unknown> | null;
  devices: { id: string; provider: string; token: string }[];
  locked_at: string;
};

const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0));

/**
 * Текст сводки или push поручителю; null — сказать нечего (сводка без платежей
 * и просрочки). Касание: сводка — «Сегодня» приложения магазина, поручитель —
 * окно «Вы поручитель» этого договора.
 */
export function noticeMessage(
  row: Pick<Notice, "code" | "contract_id" | "data" | "org_id">,
): { app: "business" | "client"; message: PushMessage } | null {
  const d = row.data ?? {};
  if (row.code === "digest.daily") {
    const due = num(d.dueCount);
    const overdue = num(d.overdueCount);
    if (due === 0 && overdue === 0) return null;
    return {
      app: "business",
      message: {
        title: t.notifications.digest.title,
        body: t.notifications.digest.body({
          due,
          dueSum: formatRub(BigInt(String(d.dueKop ?? 0))),
          overdue,
          overdueSum: formatRub(BigInt(String(d.overdueKop ?? 0))),
        }),
        data: {
          type: "digest.daily",
          ...(row.org_id ? { orgId: row.org_id } : {}),
          path: businessHref("today"),
        },
      },
    };
  }
  if (row.code === "guarantor.overdue" && row.contract_id && typeof d.store === "string") {
    return {
      app: "client",
      message: {
        title: t.notifications.guarantor.title,
        body: t.notifications.guarantor.body(d.store, num(d.days)),
        data: {
          type: "guarantor.overdue",
          contractId: row.contract_id,
          path: clientHref("guarantee", { id: row.contract_id }),
        },
      },
    };
  }
  if (row.code === "contract.confirm" && row.contract_id && typeof d.store === "string") {
    return {
      app: "client",
      message: {
        title: t.notifications.contractConfirm.title,
        body: t.notifications.contractConfirm.body(d.store, String(d.number ?? "")),
        data: {
          type: "contract.confirm",
          contractId: row.contract_id,
          path: clientHref("contract-confirm", { id: row.contract_id }),
        },
      },
    };
  }
  return null;
}

const isProvider = (v: string): v is PushProvider =>
  (PUSH_PROVIDERS as readonly string[]).includes(v);

/** Push о новой заявке: товар или «с витрины», имя — только клиента магазина (D-111). */
export function requestNewMessage(row: {
  org_id: string;
  request_id: string;
  product_title: string | null;
  buyer_name: string | null;
}): PushMessage {
  return {
    title: t.notifications.requestNew.title,
    body: t.notifications.requestNew.body(row.product_title, row.buyer_name),
    data: {
      type: "application.new",
      requestId: row.request_id,
      orgId: row.org_id,
      // Куда открыть по касанию — адрес из карты окон (D-115).
      path: businessHref("request", { id: row.request_id }),
    },
  };
}

export class PushDispatcher {
  private running: Promise<number> | null = null;
  private again = false;
  private timer: NodeJS.Timeout | null = null;
  private readonly reminders: ReminderSender;

  constructor(
    private readonly deps: {
      db: Db;
      sender: PushSender | null;
      /** SMS напоминаний (каскад 06 §1); нет — SMS ждут в очереди до конца дня. */
      sms?: SmsSender | null;
      logger: FastifyBaseLogger;
    },
  ) {
    this.reminders = new ReminderSender({
      db: deps.db,
      push: deps.sender,
      sms: deps.sms ?? null,
      logger: deps.logger,
    });
  }

  /**
   * Проверять очередь раз в intervalMs (и сразу по kick). Без отправителя
   * (production без ключей) — только снимать устаревшее, чтобы очередь не росла.
   */
  start(intervalMs = NOTIFICATIONS.pollEverySec * 1000): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.kick(), intervalMs);
    this.timer.unref();
    this.kick();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.deps.sender?.close?.();
  }

  kick(): void {
    void this.drain().catch((error: unknown) =>
      this.deps.logger.error({ err: error }, "push: очередь"),
    );
  }

  /**
   * Разобрать созревшее до конца; сколько push обработано. Позвали, пока идёт
   * разбор, — после него ещё один круг (новая заявка не ждёт таймера).
   */
  drain(): Promise<number> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    const sender = this.deps.sender;
    this.running = (async () => {
      let total = 0;
      try {
        do {
          this.again = false;
          if (sender === null) {
            // Без ключей push о заявке не уйдёт — только снять устаревшее.
            await this.deps.db.execute(sql`select public.app_push_expire()`);
          }
          for (;;) {
            if (sender === null) break;
            const { rows } = await this.deps.db.execute<Claimed>(
              sql`select c.*, c.locked_at::text as locked_at
                    from public.app_push_claim(${NOTIFICATIONS.claimBatch}) c`,
            );
            if (rows.length === 0) break;
            for (const row of rows) await this.process(sender, row);
            total += rows.length;
          }
          // Сводка магазину и поручителям (D-134): без ключей — только снять устаревшее.
          if (sender === null) {
            await this.deps.db.execute(sql`select public.app_notice_expire()`);
          }
          for (;;) {
            if (sender === null) break;
            const { rows } = await this.deps.db.execute<Notice>(
              sql`select c.id, c.user_id, c.org_id, c.code, c.contract_id, c.data, c.devices,
                         c.locked_at::text as locked_at
                    from public.app_notice_claim(${NOTIFICATIONS.claimBatch}) c`,
            );
            if (rows.length === 0) break;
            for (const row of rows) await this.processNotice(sender, row);
            total += rows.length;
          }
          // Напоминания покупателю: push, без ключей — сразу каскад в SMS.
          for (;;) {
            const rows = await this.reminders.claim(NOTIFICATIONS.claimBatch);
            if (rows.length === 0) break;
            for (const group of groupReminders(rows)) await this.reminders.process(group);
            total += rows.length;
          }
        } while (this.again);
        return total;
      } finally {
        this.running = null;
      }
    })();
    return this.running;
  }

  private async done(
    row: { id: string; locked_at: string },
    result: Result,
    error: string | null,
    dead: string[] = [],
  ) {
    await this.deps.db.execute(
      sql`select public.app_push_done(${row.id}::uuid, ${row.locked_at}::timestamptz, ${result},
            ${null}, ${error}, ${`{${dead.join(",")}}`}::uuid[])`,
    );
  }

  /** Разослать push на телефоны строки и записать итог (общий путь заявки и сводки). */
  private async deliver(
    sender: PushSender,
    row: { id: string; locked_at: string; devices: Claimed["devices"] },
    app: "business" | "client",
    message: PushMessage,
  ): Promise<void> {
    const targets = row.devices.filter(
      (d): d is { id: string; provider: PushProvider; token: string } =>
        isProvider(d.provider) && sender.supports(d.provider),
    );
    if (targets.length === 0) {
      const why = row.devices.length === 0 ? "no_device" : "no_provider";
      return this.done(row, "cancelled", why);
    }
    const results = await Promise.all(
      targets.map((d) =>
        sender
          .send({ provider: d.provider, token: d.token, app }, message)
          .catch((e: unknown) => ({ ok: false, gone: false, error: String(e) }))
          .then((r) => ({ ...r, deviceId: d.id })),
      ),
    );
    const dead = results.filter((r) => r.gone).map((r) => r.deviceId);
    const errors = results.flatMap((r) => (r.ok || !r.error ? [] : [r.error])).join("; ");
    const result: Result = results.some((r) => r.ok)
      ? "sent"
      : dead.length === results.length
        ? "cancelled"
        : "retry";
    await this.done(row, result, errors || null, dead);
  }

  private async processNotice(sender: PushSender, row: Notice): Promise<void> {
    try {
      const built = noticeMessage(row);
      if (built === null) {
        const why = row.code === "digest.daily" ? "empty" : "unknown_code";
        return await this.done(row, "cancelled", why);
      }
      await this.deliver(sender, row, built.app, built.message);
    } catch (error) {
      this.deps.logger.error({ err: error, notificationId: row.id }, "push: не отправлен");
    }
  }

  private async process(sender: PushSender, row: Claimed): Promise<void> {
    try {
      if (row.code !== "application.new" || row.request_id === null) {
        return await this.done(row, "cancelled", "unknown_code");
      }
      const message = requestNewMessage({ ...row, request_id: row.request_id });
      await this.deliver(sender, row, "business", message);
    } catch (error) {
      this.deps.logger.error({ err: error, notificationId: row.id }, "push: не отправлен");
      // Строка разблокируется сама (NOTIFICATIONS.lockSec) и пойдёт ещё раз:
      // доставка «хотя бы раз» — если итог не записался после отправки, повтор возможен.
    }
  }
}
