// Выдуманный провайдер (D-135): демо и тесты. Платёж живёт в памяти процесса;
// «оплатить» — только страница демо-оплаты (routes/online-pay.ts) или тест.
// Включается ONLINE_PAY_FAKE=1 (в production запрещено конфигом).
import { randomUUID } from "node:crypto";
import type {
  AccountInfo,
  CreatePaymentInput,
  PaymentProvider,
  ProviderAccount,
  ProviderPayment,
} from "./provider";
import { ProviderError } from "./provider";

interface FakeRecord extends ProviderPayment {
  shopId: string;
  idempotenceKey: string;
  metadata: Record<string, string>;
  description: string;
  returnUrl: string;
}

export class FakeProvider implements PaymentProvider {
  readonly name = "fake" as const;
  private readonly payments = new Map<string, FakeRecord>();
  private readonly byKey = new Map<string, string>();

  /** Адрес страницы оплаты: id платежа подставляется в конец. */
  constructor(private readonly pageUrl: (id: string) => string) {}

  async checkAccount(): Promise<AccountInfo> {
    return { ok: true, test: true, receipts: false };
  }

  async create(account: ProviderAccount, input: CreatePaymentInput): Promise<ProviderPayment> {
    const seen = this.byKey.get(input.idempotenceKey);
    if (seen !== undefined) return this.snapshot(seen);
    const id = `fake-${randomUUID()}`;
    this.payments.set(id, {
      id,
      status: "pending",
      paid: false,
      amountKop: input.amountKop,
      currency: "RUB",
      confirmationUrl: this.pageUrl(id),
      cancelReason: null,
      test: true,
      shopId: account.shopId,
      idempotenceKey: input.idempotenceKey,
      metadata: input.metadata,
      description: input.description,
      returnUrl: input.returnUrl,
    });
    this.byKey.set(input.idempotenceKey, id);
    return this.snapshot(id);
  }

  async get(_account: ProviderAccount, paymentId: string): Promise<ProviderPayment> {
    return this.snapshot(paymentId);
  }

  /** Что видит страница демо-оплаты; нет — null (процесс перезапущен или чужой id). */
  find(paymentId: string): FakeRecord | null {
    return this.payments.get(paymentId) ?? null;
  }

  /** «Оплатить (демо)» / «Отказаться»: платёж становится окончательным. */
  settle(paymentId: string, outcome: "succeeded" | "canceled", amountKop?: bigint): void {
    const p = this.payments.get(paymentId);
    if (p === undefined) throw new ProviderError("платежа нет");
    if (p.status !== "pending") return;
    p.status = outcome;
    p.paid = outcome === "succeeded";
    if (amountKop !== undefined) p.amountKop = amountKop;
    p.cancelReason = outcome === "canceled" ? "canceled_by_merchant" : null;
  }

  private snapshot(id: string): ProviderPayment {
    const p = this.payments.get(id);
    if (p === undefined) throw new ProviderError("платежа нет", 404);
    const {
      shopId: _s,
      idempotenceKey: _k,
      metadata: _m,
      description: _d,
      returnUrl: _r,
      ...rest
    } = p;
    return { ...rest };
  }
}
