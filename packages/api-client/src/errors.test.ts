import { describe, expect, it } from "vitest";
import { ApiFailure, failureFromResponse, failureFromThrown, parseRetryAfter } from "./errors";

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

describe("parseRetryAfter", () => {
  const now = Date.parse("2026-11-02T12:00:00Z");

  it("секунды", () => {
    expect(parseRetryAfter("42", now)).toBe(42);
  });

  it("дата HTTP — секунды до неё, не меньше 1", () => {
    expect(parseRetryAfter("Mon, 02 Nov 2026 12:01:30 GMT", now)).toBe(90);
    expect(parseRetryAfter("Mon, 02 Nov 2026 11:00:00 GMT", now)).toBe(1);
  });

  it("нет заголовка или мусор — null", () => {
    expect(parseRetryAfter(null, now)).toBeNull();
    expect(parseRetryAfter("скоро", now)).toBeNull();
  });
});

describe("failureFromResponse — ответ API в понятную ошибку", () => {
  it("429 с Retry-After — лимит и секунды до повтора", async () => {
    const response = json(
      429,
      { error: { code: "auth.rate_limited", message: "Слишком часто. Попробуйте через 42 с" } },
      { "retry-after": "42" },
    );
    const failure = failureFromResponse(response, await response.clone().json());
    expect(failure).toBeInstanceOf(ApiFailure);
    expect(failure.kind).toBe("rate_limited");
    expect(failure.retryAfterSec).toBe(42);
    expect(failure.code).toBe("auth.rate_limited");
  });

  it("400 с кодом и сообщением сервера — отказ с текстом для человека", () => {
    const response = json(400, {});
    const failure = failureFromResponse(response, {
      error: { code: "auth.code_invalid", message: "Неверный код", details: { attemptsLeft: 2 } },
    });
    expect(failure.kind).toBe("rejected");
    expect(failure.code).toBe("auth.code_invalid");
    expect(failure.message).toBe("Неверный код");
    expect(failure.details).toEqual({ attemptsLeft: 2 });
  });

  it("401 — нужен вход", () => {
    const failure = failureFromResponse(json(401, {}), {
      error: { code: "auth.token_expired", message: "Токен устарел" },
    });
    expect(failure.kind).toBe("unauthorized");
  });

  it("5xx и ответ прокси без тела — сервер недоступен", () => {
    expect(failureFromResponse(new Response("", { status: 502 }), "").kind).toBe("unavailable");
    expect(failureFromResponse(json(503, {}), {}).kind).toBe("unavailable");
  });
});

describe("failureFromThrown — fetch не дошёл до сервера", () => {
  it("TypeError из fetch — нет сети", () => {
    expect(failureFromThrown(new TypeError("Failed to fetch")).kind).toBe("offline");
  });

  it("ApiFailure проходит как есть", () => {
    const original = new ApiFailure({ kind: "unauthorized", message: "Войдите заново" });
    expect(failureFromThrown(original)).toBe(original);
  });
});
