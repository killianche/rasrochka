// ЮKassa API v3 (https://yookassa.ru/developers/api): Basic shopId:секретный
// ключ, Idempotence-Key на создание. Платёж — со страницей оплаты (redirect):
// покупатель сам выбирает карту, СБП, SberPay — что включено у магазина.
// Подтверждение оплаты — только повторным GET /payments/{id} (D-135).
import {
  type AccountInfo,
  type CreatePaymentInput,
  kopFromValue,
  type PaymentProvider,
  type ProviderAccount,
  ProviderAuthError,
  ProviderError,
  type ProviderPayment,
  valueFromKop,
} from "./provider";

export const YOOKASSA_API = "https://api.yookassa.ru/v3";

/**
 * Адреса, с которых ЮKassa шлёт уведомления (yookassa.ru/developers/using-api/webhooks,
 * сверено 14.11.2026). Вторая проверка — статус платежа запросом в API.
 */
export const YOOKASSA_NOTIFY_IPS = [
  "185.71.76.0/27",
  "185.71.77.0/27",
  "77.75.153.0/25",
  "77.75.156.11/32",
  "77.75.156.35/32",
  "77.75.154.128/25",
  "2a02:5180::/32",
] as const;

type Fetch = typeof fetch;
type Json = Record<string, unknown>;

const TIMEOUT_MS = 10_000;

export class YooKassaProvider implements PaymentProvider {
  readonly name = "yookassa" as const;

  constructor(
    private readonly fetchImpl: Fetch = fetch,
    private readonly base: string = YOOKASSA_API,
  ) {}

  private async call(
    account: ProviderAccount,
    method: "GET" | "POST",
    path: string,
    body?: Json,
    idempotenceKey?: string,
  ): Promise<Json> {
    if (account.secret === null) throw new ProviderAuthError("нет ключа магазина", null);
    const auth = Buffer.from(`${account.shopId}:${account.secret}`).toString("base64");
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.base}${path}`, {
        method,
        headers: {
          authorization: `Basic ${auth}`,
          "content-type": "application/json",
          ...(idempotenceKey ? { "idempotence-key": idempotenceKey } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      throw new ProviderError(`ЮKassa не ответила: ${String(error)}`);
    }
    const text = await res.text();
    if (res.status === 401 || res.status === 403) {
      throw new ProviderAuthError("ЮKassa не приняла ключ", res.status);
    }
    if (!res.ok) {
      // В ошибку — только код и описание ЮKassa, без ключа и тела запроса.
      let code = "";
      try {
        const j = JSON.parse(text) as Json;
        code = `${String(j.code ?? "")} ${String(j.description ?? "")}`.trim().slice(0, 200);
      } catch {
        code = "";
      }
      throw new ProviderError(`ЮKassa ${res.status} ${code}`.trim(), res.status);
    }
    try {
      return JSON.parse(text) as Json;
    } catch {
      throw new ProviderError("ЮKassa: ответ не JSON", res.status);
    }
  }

  async checkAccount(account: ProviderAccount): Promise<AccountInfo> {
    const me = await this.call(account, "GET", "/me");
    const fiscal = me.fiscalization as Json | undefined;
    return {
      ok: me.status === undefined || me.status === "enabled",
      test: me.test === true,
      receipts: fiscal?.enabled === true || me.fiscalization_enabled === true,
    };
  }

  async create(account: ProviderAccount, input: CreatePaymentInput): Promise<ProviderPayment> {
    const value = valueFromKop(input.amountKop);
    const body: Json = {
      amount: { value, currency: "RUB" },
      capture: true,
      confirmation: { type: "redirect", return_url: input.returnUrl },
      description: input.description.slice(0, 128),
      metadata: input.metadata,
    };
    if (input.receipt !== null) {
      // Чек 54-ФЗ: оплата за товар, переданный раньше в рассрочку, — признак
      // способа расчёта «оплата кредита» (credit_payment) по ФФД; без НДС (D-135).
      body.receipt = {
        customer: { phone: input.receipt.phone.replace(/^\+/, "") },
        items: [
          {
            description: input.receipt.item.slice(0, 128),
            quantity: "1.00",
            amount: { value, currency: "RUB" },
            vat_code: 1,
            payment_mode: "credit_payment",
            payment_subject: "payment",
          },
        ],
      };
    }
    return toPayment(await this.call(account, "POST", "/payments", body, input.idempotenceKey));
  }

  async get(account: ProviderAccount, paymentId: string): Promise<ProviderPayment> {
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(paymentId)) throw new ProviderError("id платежа");
    return toPayment(await this.call(account, "GET", `/payments/${paymentId}`));
  }
}

function toPayment(j: Json): ProviderPayment {
  const amount = (j.amount ?? {}) as Json;
  const confirmation = (j.confirmation ?? {}) as Json;
  const cancel = (j.cancellation_details ?? null) as Json | null;
  if (typeof j.id !== "string" || typeof j.status !== "string") {
    throw new ProviderError("ЮKassa: в ответе нет id или статуса");
  }
  return {
    id: j.id,
    status: j.status,
    paid: j.paid === true,
    amountKop: kopFromValue(amount.value),
    currency: String(amount.currency ?? ""),
    confirmationUrl:
      typeof confirmation.confirmation_url === "string" ? confirmation.confirmation_url : null,
    cancelReason: cancel ? String(cancel.reason ?? "canceled") : null,
    test: j.test === true,
    metadata:
      j.metadata !== null && typeof j.metadata === "object"
        ? Object.fromEntries(Object.entries(j.metadata as Json).map(([k, v]) => [k, String(v)]))
        : null,
  };
}
