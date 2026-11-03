// Провайдер кода и капча по конфигу: dev — код в лог (не в production, это
// проверяет config.ts), smsru_callcheck — обратный звонок SMS.ru по ключу.
import type { Config } from "../config";
import { type CaptchaVerifier, YandexSmartCaptcha } from "./captcha";
import { DevOtpProvider, type OtpProvider } from "./otp-provider";
import { SmsRuCallCheck } from "./smsru-callcheck";

export function createOtpProvider(
  config: Config,
  log: { warn(obj: object, msg: string): void },
): OtpProvider {
  if (config.OTP_PROVIDER === "smsru_callcheck") {
    if (config.SMSRU_API_ID === undefined) throw new Error("нет SMSRU_API_ID");
    return new SmsRuCallCheck(config.SMSRU_API_ID);
  }
  return new DevOtpProvider(log);
}

/** Без ключа сервера капча выключена. */
export function createCaptcha(config: Config): CaptchaVerifier | null {
  return config.CAPTCHA_SERVER_KEY === undefined
    ? null
    : new YandexSmartCaptcha(config.CAPTCHA_SERVER_KEY);
}
