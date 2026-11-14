// SMS клиенту: чек после оплаты, отмена платежа (04 §6.3) и напоминания о
// платеже (E1.7, D-133, каскад push → SMS). Отправка — после записи в базе
// (notifications, status queued). На dev и демо — журнал API (номера
// выдуманные, D-017). Настоящая отправка — SMS.ru (06 §5), только если явно
// выбрана: SMS_PROVIDER=smsru и ключ SMSRU_API_ID (тот же, что у обратного
// звонка; имя отправителя — SMSRU_SMS_FROM, без него — общее имя SMS.ru). Без
// провайдера в production SMS остаются в очереди и снимаются в конце дня.
import type { Config } from "../config";

export interface SmsResult {
  ok: boolean;
  providerId?: string;
  error?: string;
}

export interface SmsSender {
  readonly name: string;
  send(phone: string, text: string): Promise<SmsResult>;
}

/** Пишет SMS в журнал вместо отправки: только dev и демо. */
export class LogSmsSender implements SmsSender {
  readonly name = "log";
  constructor(private readonly log: { info(obj: object, msg: string): void }) {}
  async send(phone: string, text: string): Promise<SmsResult> {
    this.log.info({ phoneTail: phone.slice(-2), text }, "SMS (журнал вместо отправки)");
    return { ok: true, providerId: `log:${Date.now()}` };
  }
}

/**
 * Разбор ответа sms/send (https://sms.ru/api/send, json=1): общий status и по
 * номеру sms[phone] {status, status_code, sms_id, status_text}.
 */
export function parseSmsRuSend(body: unknown, phoneDigits: string): SmsResult {
  const r = (body ?? {}) as Record<string, unknown>;
  const sms = (r.sms ?? {}) as Record<string, Record<string, unknown> | undefined>;
  // Ключ — номер в виде SMS.ru; одно сообщение — один номер, иначе — первый.
  const one = sms[phoneDigits] ?? Object.values(sms)[0];
  if (r.status === "OK" && one?.status === "OK" && typeof one.sms_id === "string") {
    return { ok: true, providerId: `smsru:${one.sms_id}` };
  }
  const code = one?.status_code ?? r.status_code ?? "?";
  return {
    ok: false,
    error: `SMS.ru ${String(code)} ${String(one?.status_text ?? r.status_text ?? "")}`.trim(),
  };
}

/** SMS.ru: sms/send (POST, json=1). Ключ — из окружения, в журнал не попадает. */
export class SmsRuSender implements SmsSender {
  readonly name = "smsru";
  constructor(
    private readonly apiId: string,
    private readonly from: string | undefined,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(phone: string, text: string): Promise<SmsResult> {
    const to = phone.replace(/\D/g, "");
    const params: Record<string, string> = { api_id: this.apiId, to, msg: text, json: "1" };
    if (this.from) params.from = this.from;
    try {
      const res = await this.fetchImpl("https://sms.ru/sms/send", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(params).toString(),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) return { ok: false, error: `SMS.ru HTTP ${res.status}` };
      return parseSmsRuSend(await res.json(), to);
    } catch (error) {
      return { ok: false, error: `SMS.ru ${error instanceof Error ? error.name : "error"}` };
    }
  }
}

/**
 * Отправитель по конфигу: SMS_PROVIDER=smsru — SMS.ru; иначе dev-провайдер кода
 * вне production — журнал; иначе отправителя нет.
 */
export function createSmsSender(
  config: Pick<
    Config,
    "OTP_PROVIDER" | "NODE_ENV" | "SMS_PROVIDER" | "SMSRU_API_ID" | "SMSRU_SMS_FROM"
  >,
  log: { info(obj: object, msg: string): void },
): SmsSender | null {
  if (config.SMS_PROVIDER === "smsru" && config.SMSRU_API_ID !== undefined) {
    return new SmsRuSender(config.SMSRU_API_ID, config.SMSRU_SMS_FROM);
  }
  return config.OTP_PROVIDER === "dev" && config.NODE_ENV !== "production"
    ? new LogSmsSender(log)
    : null;
}
