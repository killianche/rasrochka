// SMS.ru (E1.7, D-133): разбор ответа sms/send и выбор отправителя по окружению.
import { describe, expect, it } from "vitest";
import { createSmsSender, parseSmsRuSend, SmsRuSender } from "./sms";

const log = { info() {} };
const KEY = "0123456789abcdef0123456789";

describe("SMS.ru", () => {
  it("ответ: OK по номеру — id сообщения; ошибка — код и текст", () => {
    expect(
      parseSmsRuSend(
        {
          status: "OK",
          sms: { "79281234567": { status: "OK", status_code: 100, sms_id: "000-1" } },
        },
        "79281234567",
      ),
    ).toEqual({ ok: true, providerId: "smsru:000-1" });
    expect(
      parseSmsRuSend(
        {
          status: "OK",
          sms: { "79281234567": { status: "ERROR", status_code: 207, status_text: "Нельзя" } },
        },
        "79281234567",
      ),
    ).toEqual({ ok: false, error: "SMS.ru 207 Нельзя" });
    expect(parseSmsRuSend(null, "7").ok).toBe(false);
    // Номер в ответе в другом виде — одно сообщение, берём единственный ответ.
    expect(
      parseSmsRuSend(
        { status: "OK", sms: { "79281234567": { status: "OK", sms_id: "2" } } },
        "89281234567",
      ),
    ).toEqual({ ok: true, providerId: "smsru:2" });
  });

  it("запрос: номер цифрами, текст, имя отправителя; ключа в ответе нет", async () => {
    let body = "";
    const fake = (async (_url: string, init: RequestInit) => {
      body = String(init.body);
      return new Response(
        JSON.stringify({ status: "OK", sms: { "79281234567": { status: "OK", sms_id: "9" } } }),
      );
    }) as unknown as typeof fetch;
    const r = await new SmsRuSender(KEY, "Rassrochka", fake).send("+79281234567", "Сегодня платёж");
    expect(r).toEqual({ ok: true, providerId: "smsru:9" });
    const p = new URLSearchParams(body);
    expect(p.get("to")).toBe("79281234567");
    expect(p.get("msg")).toBe("Сегодня платёж");
    expect(p.get("from")).toBe("Rassrochka");
    expect(JSON.stringify(r)).not.toContain(KEY);
  });

  it("отправитель: smsru — только явно; dev — журнал; production без провайдера — нет", () => {
    const base = { SMSRU_API_ID: KEY, SMSRU_SMS_FROM: undefined } as const;
    expect(
      createSmsSender(
        { ...base, OTP_PROVIDER: "smsru_callcheck", NODE_ENV: "production", SMS_PROVIDER: "smsru" },
        log,
      )?.name,
    ).toBe("smsru");
    expect(
      createSmsSender(
        {
          ...base,
          OTP_PROVIDER: "smsru_callcheck",
          NODE_ENV: "production",
          SMS_PROVIDER: undefined,
        },
        log,
      ),
    ).toBeNull();
    expect(
      createSmsSender(
        { ...base, OTP_PROVIDER: "dev", NODE_ENV: "development", SMS_PROVIDER: undefined },
        log,
      )?.name,
    ).toBe("log");
  });
});
