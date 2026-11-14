// Провайдер онлайн-оплаты (D-135, docs/10 §4 «payments-online»): магазин — сам
// мерчант, у провайдера его ключ. Настоящий — ЮKassa (yookassa.ts), выдуманный
// — для демо и тестов (fake.ts). Деньги — целые копейки; у провайдера — строкой
// «1234.56», переводим без float.
import type { OnlinePayProvider } from "@rasrochka/rules";

/** Подключение магазина у провайдера (секрет уже расшифрован). */
export interface ProviderAccount {
  provider: OnlinePayProvider;
  shopId: string;
  secret: string | null;
}

export interface ProviderPayment {
  id: string;
  /** pending | waiting_for_capture | succeeded | canceled (как у ЮKassa). */
  status: string;
  paid: boolean;
  amountKop: bigint;
  currency: string;
  confirmationUrl: string | null;
  cancelReason: string | null;
  test: boolean;
  /** Что API положило при создании (attemptId) — вторая сверка, чья это оплата. */
  metadata: Record<string, string> | null;
}

export interface CreatePaymentInput {
  amountKop: bigint;
  /** Ключ идемпотентности у провайдера — id попытки: повтор не создаёт второй платёж. */
  idempotenceKey: string;
  description: string;
  returnUrl: string;
  metadata: Record<string, string>;
  /** Чек 54-ФЗ, если у магазина включены чеки провайдера. */
  receipt: { phone: string; item: string } | null;
}

export interface AccountInfo {
  ok: boolean;
  test: boolean;
  receipts: boolean;
}

export interface PaymentProvider {
  readonly name: OnlinePayProvider;
  /** Проверить ключ магазина: верный ли, тестовый ли, включены ли чеки. */
  checkAccount(account: ProviderAccount): Promise<AccountInfo>;
  create(account: ProviderAccount, input: CreatePaymentInput): Promise<ProviderPayment>;
  /** Статус платежа — только так подтверждаем оплату (тело уведомления не доверяем). */
  get(account: ProviderAccount, paymentId: string): Promise<ProviderPayment>;
}

/** Провайдер не ответил или ответил ошибкой (не «ключ неверный»). */
export class ProviderError extends Error {
  override name = "ProviderError";
  constructor(
    message: string,
    readonly status: number | null = null,
  ) {
    super(message);
  }
}

/** Ключ магазина не принят провайдером (401/403). */
export class ProviderAuthError extends ProviderError {
  override name = "ProviderAuthError";
}

const MONEY = /^(\d{1,12})(?:\.(\d{1,2}))?$/;

/** «1234.5» → 123450n копеек; не число — ошибка. */
export function kopFromValue(value: unknown): bigint {
  const m = typeof value === "string" ? MONEY.exec(value) : null;
  if (m === null) throw new ProviderError(`сумма провайдера: ${String(value)}`);
  return BigInt(m[1] as string) * 100n + BigInt((m[2] ?? "").padEnd(2, "0"));
}

/** 123450n → «1234.50». */
export function valueFromKop(kop: bigint): string {
  if (kop <= 0n) throw new ProviderError("сумма должна быть больше нуля");
  return `${kop / 100n}.${String(kop % 100n).padStart(2, "0")}`;
}

/** Провайдеры этого окружения: ЮKassa всегда, выдуманный — только ONLINE_PAY_FAKE=1. */
export class PaymentProviders {
  private readonly byName = new Map<string, PaymentProvider>();
  constructor(list: PaymentProvider[]) {
    for (const p of list) this.byName.set(p.name, p);
  }
  get(name: string): PaymentProvider | null {
    return this.byName.get(name) ?? null;
  }
  has(name: string): boolean {
    return this.byName.has(name);
  }
}
