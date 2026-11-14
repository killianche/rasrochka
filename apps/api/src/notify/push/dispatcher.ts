// Очередь push (D-131, docs/06 §5): строки notifications с channel = 'push'
// кладёт база (заявка покупателя — триггер 0074), API их отправляет. Раз в
// NOTIFICATIONS.pollEverySec и сразу по kick (новая заявка) забирает созревшие
// (app_push_claim: тихие часы прошли, заявка ещё новая, право есть), шлёт на
// телефоны приложения магазина и пишет итог (app_push_done). Текст — из
// packages/texts здесь, в базе только id заявки.
import { businessHref, NOTIFICATIONS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";
import type { Db } from "../../db/client";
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
};

type Result = "sent" | "retry" | "failed" | "cancelled";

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

  constructor(
    private readonly deps: { db: Db; sender: PushSender | null; logger: FastifyBaseLogger },
  ) {}

  /** Отправитель есть — проверять очередь раз в intervalMs (и сразу по kick). */
  start(intervalMs = NOTIFICATIONS.pollEverySec * 1000): void {
    if (this.timer || this.deps.sender === null) return;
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
    if (sender === null) return Promise.resolve(0);
    this.running = (async () => {
      let total = 0;
      try {
        do {
          this.again = false;
          for (;;) {
            const { rows } = await this.deps.db.execute<Claimed>(
              sql`select * from public.app_push_claim(${NOTIFICATIONS.claimBatch})`,
            );
            if (rows.length === 0) break;
            for (const row of rows) await this.process(sender, row);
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

  private async done(id: string, result: Result, error: string | null, dead: string[] = []) {
    await this.deps.db.execute(
      sql`select public.app_push_done(${id}::uuid, ${result}, ${null}, ${error},
            ${`{${dead.join(",")}}`}::uuid[])`,
    );
  }

  private async process(sender: PushSender, row: Claimed): Promise<void> {
    try {
      if (row.code !== "application.new" || row.request_id === null) {
        return await this.done(row.id, "cancelled", "неизвестный push");
      }
      const message = requestNewMessage({ ...row, request_id: row.request_id });
      const targets = row.devices.filter(
        (d): d is { id: string; provider: PushProvider; token: string } =>
          isProvider(d.provider) && sender.supports(d.provider),
      );
      if (targets.length === 0) {
        const why = row.devices.length === 0 ? "нет телефона с приложением" : "нет провайдера";
        return await this.done(row.id, "cancelled", why);
      }
      const results = await Promise.all(
        targets.map((d) =>
          sender
            .send({ provider: d.provider, token: d.token, app: "business" }, message)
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
      await this.done(row.id, result, errors || null, dead);
    } catch (error) {
      this.deps.logger.error({ err: error, notificationId: row.id }, "push: не отправлен");
      // Строка разблокируется сама (locked_at через 2 минуты) и пойдёт ещё раз.
    }
  }
}
