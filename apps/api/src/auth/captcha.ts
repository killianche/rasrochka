// Капча на запрос кода (docs/10 §7: Yandex SmartCaptcha). Включается ключом
// сервера CAPTCHA_SERVER_KEY; без ключа выключена. Пока это минимальная
// проверка токена; политика «в приложении — после 2-й попытки» — позже.

export interface CaptchaVerifier {
  verify(token: string, ip: string): Promise<boolean>;
}

const VALIDATE_URL = "https://smartcaptcha.yandexcloud.net/validate";

export class YandexSmartCaptcha implements CaptchaVerifier {
  constructor(
    private readonly serverKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  /** Сбой сервиса считается непройденной проверкой: вход закрыт, а не открыт ботам. */
  async verify(token: string, ip: string): Promise<boolean> {
    try {
      const res = await this.fetchImpl(VALIDATE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ secret: this.serverKey, token, ip }).toString(),
        signal: AbortSignal.timeout(5_000),
      });
      if (!res.ok) return false;
      const body = (await res.json()) as { status?: unknown };
      return body.status === "ok";
    } catch {
      return false;
    }
  }
}
