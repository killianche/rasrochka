import { describe, expect, it } from "vitest";
import { parseAdd, parseStatus, SmsRuCallCheck } from "./smsru-callcheck";

describe("разбор ответов SMS.ru (из xtrud)", () => {
  it("callcheck/add: успех только с check_id и номером", () => {
    expect(
      parseAdd({
        status: "OK",
        status_code: 100,
        check_id: "201737-542",
        call_phone: "78005008275",
        call_phone_pretty: "+7 (800) 500-8275",
      }),
    ).toEqual({
      ok: true,
      checkId: "201737-542",
      callPhone: "78005008275",
      callPhonePretty: "+7 (800) 500-8275",
    });
    expect(
      parseAdd({ status: "OK", status_code: 100, check_id: "1", call_number: 78005008275 }),
    ).toMatchObject({ ok: true, callPhone: "78005008275", callPhonePretty: "+78005008275" });
    expect(parseAdd({ status: "OK", status_code: 100 })).toMatchObject({
      ok: false,
      reason: "provider_error",
    });
    expect(parseAdd({ status: "ERROR", status_code: 202 })).toMatchObject({
      reason: "invalid_number",
    });
    expect(parseAdd({ status: "ERROR", status_code: 201 })).toMatchObject({
      reason: "provider_limit",
    });
    expect(parseAdd(null)).toMatchObject({ reason: "provider_error" });
  });

  it("callcheck/status: подтверждено только явным 401", () => {
    expect(parseStatus({ status: "OK", check_status: "401" })).toBe("confirmed");
    expect(parseStatus({ status: "OK", check_status: 401 })).toBe("confirmed");
    expect(parseStatus({ status: "OK", check_status: "400" })).toBe("waiting");
    expect(parseStatus({ status: "OK", check_status: "402" })).toBe("expired");
    expect(parseStatus({ status: "ERROR", check_status: "401" })).toBe("provider_error");
    expect(parseStatus({})).toBe("provider_error");
  });
});

/** Подставной fetch: запоминает запросы и отвечает заданным телом. */
function fakeFetch(respond: () => Response | Promise<Response>) {
  const calls: { url: string; body: URLSearchParams }[] = [];
  const impl = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), body: new URLSearchParams(String(init?.body ?? "")) });
    return respond();
  }) as typeof fetch;
  return { impl, calls };
}

describe("SmsRuCallCheck: HTTP к SMS.ru (сеть подменена)", () => {
  it("start: номер цифрами, IP человека, ключ и json=1", async () => {
    const http = fakeFetch(() =>
      Response.json({
        status: "OK",
        status_code: 100,
        check_id: "77",
        call_phone: "+78007779999",
        call_phone_pretty: "8-800-777-9999",
      }),
    );
    const provider = new SmsRuCallCheck("synthetic-api-id-000000000", http.impl);
    expect(await provider.start("+79280000001", "203.0.113.7")).toEqual({
      ok: true,
      checkId: "77",
      callPhone: "78007779999",
      callPhonePretty: "8-800-777-9999",
    });
    expect(http.calls).toHaveLength(1);
    expect(http.calls[0]?.url).toBe("https://sms.ru/callcheck/add");
    expect(Object.fromEntries(http.calls[0]?.body ?? [])).toEqual({
      api_id: "synthetic-api-id-000000000",
      json: "1",
      phone: "79280000001",
      ip: "203.0.113.7",
    });
  });

  it("status: спрашивает по check_id", async () => {
    const http = fakeFetch(() => Response.json({ status: "OK", check_status: "401" }));
    const provider = new SmsRuCallCheck("synthetic-api-id-000000000", http.impl);
    expect(await provider.status("77")).toBe("confirmed");
    expect(http.calls[0]?.url).toBe("https://sms.ru/callcheck/status");
    expect(http.calls[0]?.body.get("check_id")).toBe("77");
  });

  it("ответ 500 или обрыв сети — provider_error, а не исключение", async () => {
    const down = new SmsRuCallCheck(
      "synthetic-api-id-000000000",
      fakeFetch(() => new Response("oops", { status: 500 })).impl,
    );
    expect(await down.start("+79280000001", null)).toMatchObject({ reason: "provider_error" });
    const broken = new SmsRuCallCheck(
      "synthetic-api-id-000000000",
      fakeFetch(() => Promise.reject(new Error("ECONNRESET"))).impl,
    );
    expect(await broken.status("77")).toBe("provider_error");
  });
});
