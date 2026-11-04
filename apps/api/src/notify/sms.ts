// SMS клиенту: чек после оплаты, отмена платежа (04 §6.3). Отправка — после
// записи в базе (notifications, status queued); итог — payment_receipt_sent.
// На dev и демо — журнал API (номера выдуманные, D-017); рабочего провайдера
// SMS ещё нет — в production чек остаётся в очереди (UNKNOWN до выбора, 06 §4).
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

/** Отправитель по конфигу: dev-провайдер кода — журнал; иначе отправителя нет. */
export function createSmsSender(
  config: Pick<Config, "OTP_PROVIDER" | "NODE_ENV">,
  log: { info(obj: object, msg: string): void },
): SmsSender | null {
  return config.OTP_PROVIDER === "dev" && config.NODE_ENV !== "production"
    ? new LogSmsSender(log)
    : null;
}
