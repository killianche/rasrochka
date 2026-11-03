import { describe, expect, it } from "vitest";
import { YandexSmartCaptcha } from "./captcha";

function fakeFetch(respond: () => Response | Promise<Response>) {
  const calls: { url: string; body: URLSearchParams }[] = [];
  const impl = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), body: new URLSearchParams(String(init?.body ?? "")) });
    return respond();
  }) as typeof fetch;
  return { impl, calls };
}

describe("Yandex SmartCaptcha (сеть подменена)", () => {
  it("status ok — проверка пройдена; ключ, токен и IP уходят в запросе", async () => {
    const http = fakeFetch(() => Response.json({ status: "ok", message: "" }));
    const captcha = new YandexSmartCaptcha("synthetic-server-key", http.impl);
    expect(await captcha.verify("captcha-token", "203.0.113.7")).toBe(true);
    expect(http.calls[0]?.url).toBe("https://smartcaptcha.yandexcloud.net/validate");
    expect(Object.fromEntries(http.calls[0]?.body ?? [])).toEqual({
      secret: "synthetic-server-key",
      token: "captcha-token",
      ip: "203.0.113.7",
    });
  });

  it("status failed — не пройдена", async () => {
    const captcha = new YandexSmartCaptcha(
      "synthetic-server-key",
      fakeFetch(() => Response.json({ status: "failed", message: "Token invalid" })).impl,
    );
    expect(await captcha.verify("bad", "203.0.113.7")).toBe(false);
  });

  it("сбой сервиса — не пройдена (вход закрыт, а не открыт для ботов)", async () => {
    const down = new YandexSmartCaptcha(
      "synthetic-server-key",
      fakeFetch(() => new Response("", { status: 503 })).impl,
    );
    expect(await down.verify("t", "203.0.113.7")).toBe(false);
    const broken = new YandexSmartCaptcha(
      "synthetic-server-key",
      fakeFetch(() => Promise.reject(new Error("timeout"))).impl,
    );
    expect(await broken.verify("t", "203.0.113.7")).toBe(false);
  });
});
