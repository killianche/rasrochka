// Онлайн-оплата взноса (D-135): начать оплату (покупатель), проверить у
// провайдера и провести (уведомление, возврат покупателя, сверка). Проведение —
// функция базы online_pay_apply с тем же разнесением, что у кассы: порядок —
// ядро (payments/state.ts), база сверяет суммы. Тело уведомления не доверяем:
// статус и сумму берём только из ответа провайдера по ключу магазина.
import { ONLINE_PAY } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";
import type { SecretBox } from "../crypto/secret-box";
import type { Db, DbTx } from "../db/client";
import { withRlsContext } from "../db/rls";
import { sqlState } from "../db/sql-state";
import { ApiError } from "../http/errors";
import type { SmsSender } from "../notify/sms";
import { allocationsFor, receiptText, stateFromRow } from "../payments/state";
import {
  type PaymentProvider,
  type PaymentProviders,
  type ProviderAccount,
  ProviderAuthError,
  ProviderError,
  type ProviderPayment,
} from "./provider";

type Json = Record<string, unknown>;
const T = t.onlinePay.api;

/** Контекст секрета: шифртекст одного магазина не расшифруется для другого. */
export const secretContext = (orgId: string) => `onlinepay:${orgId}`;

export interface AttemptView {
  id: string;
  contractId: string;
  amountKop: number;
  status: string;
  confirmationUrl: string | null;
  paymentId: string | null;
  problem: string | null;
}

export const toAttempt = (j: Json): AttemptView => ({
  id: String(j.id),
  contractId: String(j.contractId),
  amountKop: Number(j.amountKop),
  status: String(j.status),
  confirmationUrl: (j.confirmationUrl as string | null) ?? null,
  paymentId: (j.paymentId as string | null) ?? null,
  problem: (j.problem as string | null) ?? null,
});

const DB_ERRORS: Record<string, () => ApiError> = {
  RS404: () => new ApiError(404, "contract.not_found", t.api.contracts.notFound),
  RS412: () => new ApiError(409, "online_pay.contract_closed", T.contractClosed),
  RSC03: () => new ApiError(409, "payment.key_reused", t.api.payments.keyReused),
  RSP02: () => new ApiError(422, "payment.exceeds_remaining", t.api.payments.exceeds),
  RSP03: () => new ApiError(422, "payment.over_next", t.api.payments.overNext),
  RSO01: () => new ApiError(409, "online_pay.not_connected", T.notConnected),
  RSO02: () => new ApiError(429, "online_pay.too_often", T.tooOften),
  RSO03: () =>
    new ApiError(
      422,
      "online_pay.too_small",
      T.tooSmall(`${Math.round(ONLINE_PAY.minKop / 100)} ₽`),
    ),
  "42501": () => new ApiError(403, "auth.client_only", t.api.client.only),
  "22023": () => new ApiError(400, "request.invalid", t.api.request.invalid),
};

export function rethrowOnlinePay(error: unknown): never {
  if (error instanceof ApiError) throw error;
  const known = DB_ERRORS[sqlState(error) ?? ""];
  throw known ? known() : error;
}

export interface OnlinePayDeps {
  db: Db;
  providers: PaymentProviders;
  /** Нет ключа шифрования — подключить ЮKassa нельзя (fake — можно). */
  box: SecretBox | null;
  sms: SmsSender | null;
  logger: FastifyBaseLogger;
  /** Адрес приложения покупателя: сюда провайдер вернёт после оплаты. */
  clientAppUrl: string | null;
  /**
   * Принимать ли тестовые платежи провайдера как деньги: да — демо и staging,
   * нет — production (там тестовый магазин ЮKassa не подключить, а тестовый
   * платёж уходит владельцу «требует внимания»).
   */
  allowTest: boolean;
}

/** Не чаще раза в столько миллисекунд спрашивать провайдера об одной попытке. */
const VERIFY_GAP_MS = 2000;

/** Ошибка базы, которая не пройдёт от повтора (не связь, не перегрузка, не взаимоблокировка). */
function permanentDbError(error: unknown): boolean {
  if (error instanceof ApiError) return true;
  const state = sqlState(error);
  return state !== undefined && state !== null && !/^(08|40|53|57|58)/.test(state);
}

const SYSTEM = { userId: null, orgId: null, surface: "system" as const };

export class OnlinePayService {
  private readonly checkedAt = new Map<string, number>();

  constructor(private readonly deps: OnlinePayDeps) {}

  get allowTest(): boolean {
    return this.deps.allowTest;
  }

  get providers(): PaymentProviders {
    return this.deps.providers;
  }

  sealSecret(orgId: string, secret: string): Buffer {
    if (this.deps.box === null) throw new ApiError(503, "online_pay.no_key", T.noKey);
    return this.deps.box.seal(Buffer.from(secret, "utf8"), secretContext(orgId));
  }

  private account(orgId: string, raw: unknown): ProviderAccount | null {
    if (raw === null || raw === undefined) return null;
    const a = raw as Json;
    const sealed = typeof a.secret === "string" ? a.secret : null;
    let secret: string | null = null;
    if (sealed !== null) {
      if (this.deps.box === null) return null;
      secret = this.deps.box
        .open(Buffer.from(sealed, "base64"), secretContext(orgId))
        .toString("utf8");
    }
    return {
      provider: a.provider as ProviderAccount["provider"],
      shopId: String(a.shopId),
      secret,
    };
  }

  /** Адрес возврата после оплаты — договор в приложении покупателя с номером попытки. */
  returnUrl(contractId: string, attemptId: string): string {
    const base = (this.deps.clientAppUrl ?? "").replace(/\/+$/, "");
    return `${base}/contract/${contractId}?pay=${attemptId}`;
  }

  /**
   * Покупатель начинает оплату: попытка в базе (свой договор, сумма в пределах
   * остатка, магазин подключил), затем платёж у провайдера с ключом = id попытки.
   */
  async start(
    withRls: <T>(fn: (tx: DbTx) => Promise<T>) => Promise<T>,
    contractId: string,
    amountKop: bigint,
    key: string,
  ): Promise<AttemptView & { replay: boolean }> {
    const r = await withRls(async (tx) => {
      const { rows } = await tx.execute<{ r: Json }>(
        sql`select public.client_online_pay_start(${contractId}::uuid, ${amountKop}, ${key}::uuid) as r`,
      );
      return rows[0]?.r ?? {};
    }).catch(rethrowOnlinePay);
    const attempt = toAttempt(r);
    const replay = Boolean(r.replay);
    // Уже создан у провайдера или закончен — отвечаем как есть (повтор нажатия).
    if (attempt.status !== "new" && attempt.status !== "failed") return { ...attempt, replay };
    const orgId = String(r.orgId);
    const account = this.account(orgId, r.account);
    const provider = account ? this.deps.providers.get(account.provider) : null;
    if (account === null || provider === null) {
      throw new ApiError(409, "online_pay.not_connected", T.notConnected);
    }
    const phone = typeof r.phone === "string" ? r.phone : null;
    const receipts = Boolean((r.account as Json).receipts);
    let created: ProviderPayment;
    try {
      created = await provider.create(account, {
        amountKop: BigInt(attempt.amountKop),
        idempotenceKey: attempt.id,
        description: t.onlinePay.description(String(r.number), String(r.orgName)),
        returnUrl: this.returnUrl(contractId, attempt.id),
        metadata: { attemptId: attempt.id, contractId, orgId },
        receipt:
          receipts && phone ? { phone, item: t.onlinePay.receiptItem(String(r.number)) } : null,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await withRls((tx) =>
        tx.execute(
          sql`select public.client_online_pay_set(${attempt.id}::uuid, null, null, ${message})`,
        ),
      ).catch(() => undefined);
      this.deps.logger.warn({ attemptId: attempt.id, err: message }, "онлайн-оплата: провайдер");
      if (error instanceof ProviderError)
        throw new ApiError(502, "online_pay.provider_down", T.providerDown);
      throw error;
    }
    await withRls((tx) =>
      tx.execute(sql`select public.client_online_pay_set(${attempt.id}::uuid, ${created.id},
                     ${created.confirmationUrl}, null)`),
    );
    return {
      ...attempt,
      status: "pending",
      confirmationUrl: created.confirmationUrl,
      replay,
    };
  }

  private async find(
    ref: { attemptId: string } | { provider: string; providerPaymentId: string },
  ): Promise<Json | null> {
    return withRlsContext(this.deps.db, SYSTEM, async (tx) => {
      const { rows } = await tx.execute<{ r: Json | null }>(
        "attemptId" in ref
          ? sql`select public.online_pay_find(${ref.attemptId}::uuid, null, null) as r`
          : sql`select public.online_pay_find(null, ${ref.provider}, ${ref.providerPaymentId}) as r`,
      );
      return rows[0]?.r ?? null;
    });
  }

  /**
   * Проверить попытку у провайдера и провести, если оплачена. Повтор безопасен:
   * проведённая попытка отвечает своим статусом, второго платежа нет.
   * Неизвестная попытка — null (уведомление о чужом платеже магазина).
   */
  async verify(
    ref: { attemptId: string } | { provider: string; providerPaymentId: string },
    opts: { throttle?: boolean } = {},
  ): Promise<AttemptView | null> {
    const found = await this.find(ref);
    if (found === null) return null;
    const attempt = toAttempt(found);
    if (attempt.status !== "pending" || found.providerPaymentId == null) return attempt;
    // Опрос покупателя — не чаще VERIFY_GAP_MS на попытку: каждый раз это запрос
    // к ЮKassa ключом магазина (её лимиты — на магазин). Уведомление и сверка — всегда.
    if (opts.throttle) {
      const now = Date.now();
      if (now - (this.checkedAt.get(attempt.id) ?? 0) < VERIFY_GAP_MS) return attempt;
      this.checkedAt.set(attempt.id, now);
      if (this.checkedAt.size > 10_000) this.checkedAt.clear();
    }
    const orgId = String(found.orgId);
    const account = this.account(orgId, found.account);
    const provider = this.deps.providers.get(String(found.provider));
    // Магазин выключил оплату (ключ стёрт) или провайдер выключен в окружении — проверить нечем.
    if (account === null || provider === null || account.provider !== found.provider) {
      return attempt;
    }
    let remote: ProviderPayment;
    try {
      remote = await provider.get(account, String(found.providerPaymentId));
    } catch (error) {
      if (error instanceof ProviderAuthError || error instanceof ProviderError) {
        this.deps.logger.warn(
          { attemptId: attempt.id, err: error.message },
          "онлайн-оплата: статус",
        );
        return attempt;
      }
      throw error;
    }
    // Чья это оплата — вторая сверка по метаданным, которые API положило при создании.
    const meta = remote.metadata?.attemptId;
    if (remote.id !== found.providerPaymentId || (meta !== undefined && meta !== attempt.id)) {
      this.deps.logger.warn({ attemptId: attempt.id }, "онлайн-оплата: чужой платёж провайдера");
      return attempt;
    }
    if (remote.status === "canceled") {
      await withRlsContext(this.deps.db, SYSTEM, (tx) =>
        tx.execute(
          sql`select public.online_pay_cancel(${attempt.id}::uuid, ${remote.cancelReason})`,
        ),
      );
      return { ...attempt, status: "canceled" };
    }
    if (remote.status !== "succeeded" || !remote.paid) return attempt;
    if (remote.test && !this.deps.allowTest) return this.flag(orgId, attempt, "test_payment");
    try {
      return await this.apply(provider, orgId, attempt, remote);
    } catch (error) {
      // Деньги у магазина, провести не вышло и повтор не поможет — не висеть
      // «ждёт оплаты» молча, а показать владельцу (ревью D-135, п. 2).
      if (!permanentDbError(error)) throw error;
      this.deps.logger.error({ attemptId: attempt.id, err: error }, "онлайн-оплата: не проведена");
      return this.flag(orgId, attempt, "apply_failed");
    }
  }

  private async flag(orgId: string, attempt: AttemptView, problem: string): Promise<AttemptView> {
    await withRlsContext(this.deps.db, { userId: null, orgId, surface: "system" }, (tx) =>
      tx.execute(sql`select public.online_pay_flag(${attempt.id}::uuid, ${problem})`),
    );
    return { ...attempt, status: "succeeded", problem };
  }

  private async apply(
    _provider: PaymentProvider,
    orgId: string,
    attempt: AttemptView,
    remote: ProviderPayment,
  ): Promise<AttemptView> {
    // Не рубли — сумма «другая»: в график не проводим, владелец разберётся.
    const amount = remote.currency === "RUB" ? remote.amountKop : -1n;
    const out = await withRlsContext(
      this.deps.db,
      { userId: null, orgId, surface: "system" },
      async (tx) => {
        const { rows } = await tx.execute<{ r: Json }>(
          sql`select public.online_pay_prepare(${attempt.id}::uuid) as r`,
        );
        const prepared = rows[0]?.r ?? {};
        const state = stateFromRow(prepared.contract as Json);
        const current = toAttempt(prepared.attempt as Json);
        const fits =
          current.status !== "succeeded" &&
          amount === BigInt(current.amountKop) &&
          state.status === "active" &&
          amount <= state.remaining;
        const allocations = fits ? allocationsFor(state, amount) : [];
        const receipt = fits ? receiptText(state, amount) : null;
        const res = await tx.execute<{ r: Json }>(
          sql`select public.online_pay_apply(${attempt.id}::uuid, ${amount < 0n ? null : amount},
                ${JSON.stringify(allocations)}::jsonb, ${receipt}) as r`,
        );
        return { r: res.rows[0]?.r ?? {}, receipt };
      },
    );
    const paymentId = (out.r.paymentId as string | null) ?? null;
    const problem = (out.r.problem as string | null) ?? null;
    if (!out.r.replay) {
      this.deps.logger.info(
        { attemptId: attempt.id, paymentId, problem },
        problem ? "онлайн-оплата: не проведена" : "онлайн-оплата: проведена",
      );
      await this.sendReceipt(orgId, out.r, out.receipt);
    }
    return { ...attempt, status: "succeeded", paymentId, problem };
  }

  /** Чек SMS, как у кассы: сбой отправки платёж не отменяет. */
  private async sendReceipt(orgId: string, r: Json, text: string | null) {
    const notificationId = (r.notificationId as string | null) ?? null;
    const phone = (r.receiptPhone as string | null) ?? null;
    if (notificationId === null || phone === null || text === null || this.deps.sms === null)
      return;
    const result = await this.deps.sms
      .send(phone, text)
      .catch((e: unknown) => ({ ok: false, providerId: undefined, error: String(e) }));
    await withRlsContext(this.deps.db, { userId: null, orgId, surface: "system" }, (tx) =>
      tx.execute(sql`select public.payment_receipt_sent(${notificationId}::uuid, ${result.ok},
                      ${result.providerId ?? null}, ${result.error ?? null})`),
    ).catch((e: unknown) => this.deps.logger.warn({ err: e }, "онлайн-оплата: чек не отмечен"));
  }

  /** Сверка: висящие попытки — спросить у провайдера (уведомление могло не дойти). */
  async reconcile(afterMinutes: number = ONLINE_PAY.reconcile.afterMinutes) {
    const ids = await withRlsContext(this.deps.db, SYSTEM, async (tx) => {
      const { rows } = await tx.execute<{ id: string }>(
        sql`select public.online_pay_pending(make_interval(mins => ${afterMinutes}::int),
              ${ONLINE_PAY.reconcile.days}::int, ${ONLINE_PAY.reconcile.batch}::int) as id`,
      );
      return rows.map((r) => String(r.id));
    });
    const result = { checked: 0, succeeded: 0, canceled: 0, problems: 0 };
    for (const attemptId of ids) {
      result.checked += 1;
      const v = await this.verify({ attemptId }).catch((e: unknown) => {
        this.deps.logger.warn({ attemptId, err: e }, "сверка онлайн-оплаты");
        return null;
      });
      if (v?.status === "succeeded") {
        if (v.problem) result.problems += 1;
        else result.succeeded += 1;
      }
      if (v?.status === "canceled") result.canceled += 1;
    }
    // Выключенные магазины без ждущих попыток — стереть ключ (оставался для проверки).
    await withRlsContext(this.deps.db, SYSTEM, (tx) =>
      tx.execute(sql`select public.online_pay_wipe_disabled()`),
    );
    return result;
  }
}
