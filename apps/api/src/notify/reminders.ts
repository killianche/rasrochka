// Напоминания покупателю (E1.7, D-133, docs/06 §2): строки notifications с
// plan_day кладёт ночной план (app_reminders_plan), API их отправляет тем же
// PushDispatcher, что и push о заявке. app_reminder_claim отдаёт группы
// (человек, код, день, канал) целиком — одна группа = одно сообщение со
// списком магазинов. Текст — packages/texts здесь: магазин, сумма, дата; без
// имени покупателя, номера договора и товаров (экран блокировки, 06 §2).
import { formatRub } from "@rasrochka/core";
import { BUYER_REMINDERS, clientHref } from "@rasrochka/rules";
import { formatDayMonth, type ReminderInfo, type ReminderLine, t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";
import type { Db } from "../db/client";
import { PUSH_PROVIDERS, type PushProvider, type PushSender } from "./push/sender";
import type { PushMessage } from "./push/types";
import type { SmsSender } from "./sms";

export type ReminderRow = {
  id: string;
  /** Ключ группы: человек, код, день, канал (и телефон для SMS). */
  grp: string;
  channel: "push" | "sms";
  code: string;
  contract_id: string | null;
  org_id: string | null;
  store: string | null;
  /** Остаток платежа, копейки строкой. */
  left_kop: string | null;
  /** Срок платежа, YYYY-MM-DD. */
  due_date: string | null;
  seller: string | null;
  show_amounts: boolean;
  phone: string | null;
  devices: { id: string; provider: string; token: string }[];
  /** Приложение покупателя давно не выходило на связь — SMS сразу (06 §1). */
  silent: boolean;
  locked_at: string;
};

type Result = "sent" | "retry" | "failed" | "cancelled";

const isProvider = (v: string): v is PushProvider =>
  (PUSH_PROVIDERS as readonly string[]).includes(v);

const offsetOf = (code: string): number =>
  BUYER_REMINDERS.schedule.find((s) => s.code === code)?.offsetDays ?? 0;

/**
 * Что сказать по группе строк: по магазину — сумма остатков его платежей
 * (несколько договоров в одном магазине — одна строка), продавец — если платёж
 * один. Суммы скрыты, если покупатель выключил «Показывать суммы».
 */
export function reminderInfo(rows: readonly ReminderRow[]): ReminderInfo {
  const first = rows[0];
  const showAmounts = rows.every((r) => r.show_amounts);
  const byOrg = new Map<string, { store: string; kop: bigint; sellers: Set<string>; n: number }>();
  for (const r of rows) {
    const key = r.org_id ?? "";
    const line = byOrg.get(key) ?? { store: r.store ?? "", kop: 0n, sellers: new Set(), n: 0 };
    line.kop += BigInt(r.left_kop ?? "0");
    if (r.seller) line.sellers.add(r.seller);
    line.n += 1;
    byOrg.set(key, line);
  }
  const lines: ReminderLine[] = [...byOrg.values()].map((l) => ({
    store: l.store,
    amount: showAmounts ? formatRub(l.kop) : null,
    seller: l.n === 1 && l.sellers.size === 1 ? ([...l.sellers][0] ?? null) : null,
  }));
  return {
    code: first?.code ?? "",
    date: first?.due_date ? formatDayMonth(first.due_date) : "",
    days: Math.max(offsetOf(first?.code ?? ""), 0),
    lines,
  };
}

/** Push покупателю: касание — договор (один) или «Рассрочки» (несколько). */
export function reminderPush(rows: readonly ReminderRow[]): PushMessage {
  const info = reminderInfo(rows);
  const contracts = [...new Set(rows.map((r) => r.contract_id).filter((c) => c !== null))];
  const [only] = contracts;
  return {
    title: t.notifications.reminders.title(info.code),
    body: t.notifications.reminders.body(info),
    data: {
      type: "payment.reminder",
      code: info.code,
      ...(contracts.length === 1 && only ? { contractId: only } : {}),
      path:
        contracts.length === 1 && only
          ? clientHref("contract", { id: only })
          : clientHref("installments"),
    },
  };
}

export function reminderSmsText(rows: readonly ReminderRow[]): string {
  return t.notifications.reminders.sms(reminderInfo(rows), BUYER_REMINDERS.smsMaxChars);
}

/** Группы claim по ключу, в порядке прихода. */
export function groupReminders(rows: readonly ReminderRow[]): ReminderRow[][] {
  const groups = new Map<string, ReminderRow[]>();
  for (const r of rows) groups.set(r.grp, [...(groups.get(r.grp) ?? []), r]);
  return [...groups.values()];
}

export class ReminderSender {
  constructor(
    private readonly deps: {
      db: Db;
      push: PushSender | null;
      sms: SmsSender | null;
      logger: FastifyBaseLogger;
    },
  ) {}

  /** Каналы, которые сейчас можно забирать: push — всегда (без ключей — сразу в SMS). */
  channels(): string {
    return this.deps.sms ? "{push,sms}" : "{push}";
  }

  async claim(limit: number): Promise<ReminderRow[]> {
    const { rows } = await this.deps.db.execute<ReminderRow>(
      sql`select c.id, c.grp, c.channel, c.code, c.contract_id, c.org_id, c.store,
                 c.left_kop::text as left_kop, c.due_date::text as due_date, c.seller,
                 c.show_amounts, c.phone, c.devices, c.silent, c.locked_at::text as locked_at
            from public.app_reminder_claim(${limit}, ${this.channels()}::text[]) c`,
    );
    return rows;
  }

  private async done(
    rows: readonly ReminderRow[],
    result: Result,
    error: string | null,
    opts: { providerId?: string | null; dead?: string[]; smsNow?: boolean } = {},
  ) {
    const ids = `{${rows.map((r) => r.id).join(",")}}`;
    const dead = `{${(opts.dead ?? []).join(",")}}`;
    await this.deps.db.execute(
      sql`select public.app_reminder_done(${ids}::uuid[], ${rows[0]?.locked_at}::timestamptz,
            ${result}, ${opts.providerId ?? null}, ${error}, ${dead}::uuid[], ${opts.smsNow === true})`,
    );
  }

  /** Отправить одну группу и записать итог; сбой — строки разблокируются сами. */
  async process(rows: readonly ReminderRow[]): Promise<void> {
    const first = rows[0];
    if (first === undefined) return;
    try {
      if (first.channel === "sms") return await this.sendSms(rows, first);
      return await this.sendPush(rows, first);
    } catch (error) {
      this.deps.logger.error(
        { err: error, notificationIds: rows.map((r) => r.id) },
        "напоминание: не отправлено",
      );
    }
  }

  private async sendSms(rows: readonly ReminderRow[], first: ReminderRow) {
    const sms = this.deps.sms;
    if (sms === null || first.phone === null) return this.done(rows, "cancelled", "no_sms");
    const r = await sms.send(first.phone, reminderSmsText(rows));
    return r.ok
      ? this.done(rows, "sent", null, { providerId: r.providerId ?? null })
      : this.done(rows, "retry", r.error ?? "sms_error");
  }

  private async sendPush(rows: readonly ReminderRow[], first: ReminderRow) {
    const sender = this.deps.push;
    const targets = first.devices.filter(
      (d): d is { id: string; provider: PushProvider; token: string } =>
        isProvider(d.provider) && sender?.supports(d.provider) === true,
    );
    if (sender === null || targets.length === 0) {
      // Нет телефона с приложением или ключа провайдера — каскад в SMS сразу.
      const why = first.devices.length === 0 ? "no_device" : "no_provider";
      return this.done(rows, "cancelled", why);
    }
    const message = reminderPush(rows);
    const results = await Promise.all(
      targets.map((d) =>
        sender
          .send({ provider: d.provider, token: d.token, app: "client" }, message)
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
    return this.done(rows, result, errors || null, { dead, smsNow: first.silent });
  }
}
