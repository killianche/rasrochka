// Настройка сгенерированного клиента: сеть подменена, проверяем, что уходит в
// запросах и как клиент ведёт себя на 401.
import { describe, expect, it } from "vitest";
import { activateContract, configureApiClient, getMe, refreshSession } from "./index";

const ME = {
  user: { id: "4cd6834e-9034-4c65-9f01-133bf987bc73", phone: "+79280000001", displayName: null },
  surface: "client",
  org: null,
  orgs: [],
  needsIdentityLink: true,
  platform: null,
  features: { marketplace: true },
};
const UNAUTHORIZED = { error: { code: "auth.token_expired", message: "Токен устарел" } };

interface Seen {
  url: string;
  authorization: string | null;
}

/** Сервер-подделка: /v1/me пускает только с токеном `good`. */
function fakeServer(options: { delayMs?: number } = {}) {
  const seen: Seen[] = [];
  const impl = (async (input: Request) => {
    seen.push({ url: input.url, authorization: input.headers.get("authorization") });
    if (options.delayMs) await new Promise((r) => setTimeout(r, options.delayMs));
    if (input.url.endsWith("/v1/me")) {
      return input.headers.get("authorization") === "Bearer good"
        ? Response.json(ME)
        : Response.json(UNAUTHORIZED, { status: 401 });
    }
    if (input.url.endsWith("/v1/auth/refresh")) return Response.json(UNAUTHORIZED, { status: 401 });
    return new Response(null, { status: 404 });
  }) as typeof fetch;
  return { impl, seen };
}

describe("configureApiClient", () => {
  it("адрес API и Bearer из колбэка уходят в защищённый запрос", async () => {
    const server = fakeServer();
    configureApiClient({
      baseUrl: "http://api.test",
      getAccessToken: () => "good",
      refreshAccessToken: async () => null,
      fetch: server.impl,
    });
    const { data, response } = await getMe();
    expect(response?.status).toBe(200);
    expect(data?.user.phone).toBe("+79280000001");
    expect(server.seen).toEqual([{ url: "http://api.test/v1/me", authorization: "Bearer good" }]);
  });

  it("401 → одно обновление токена и повтор запроса с новым токеном", async () => {
    const server = fakeServer();
    let token = "stale";
    let refreshes = 0;
    configureApiClient({
      baseUrl: "http://api.test",
      getAccessToken: () => token,
      refreshAccessToken: async () => {
        refreshes += 1;
        token = "good";
        return token;
      },
      fetch: server.impl,
    });
    const { data } = await getMe();
    expect(data?.user.id).toBe(ME.user.id);
    expect(refreshes).toBe(1);
    expect(server.seen.map((s) => s.authorization)).toEqual(["Bearer stale", "Bearer good"]);
  });

  it("повторный 401 не зацикливается: одна попытка, ответ 401 отдаётся как есть", async () => {
    const server = fakeServer();
    let refreshes = 0;
    configureApiClient({
      baseUrl: "http://api.test",
      getAccessToken: () => "stale",
      refreshAccessToken: async () => {
        refreshes += 1;
        return "still-bad";
      },
      fetch: server.impl,
    });
    const { error, response } = await getMe();
    expect(response?.status).toBe(401);
    expect(error).toEqual(UNAUTHORIZED);
    expect(refreshes).toBe(1);
    expect(server.seen).toHaveLength(2);
  });

  it("обновление не удалось (null) — без повтора, приложение отправит на вход", async () => {
    const server = fakeServer();
    configureApiClient({
      baseUrl: "http://api.test",
      getAccessToken: () => "stale",
      refreshAccessToken: async () => null,
      fetch: server.impl,
    });
    const { response } = await getMe();
    expect(response?.status).toBe(401);
    expect(server.seen).toHaveLength(1);
  });

  it("параллельные 401 — одно обновление на всех: старый refresh не предъявляется дважды", async () => {
    const server = fakeServer({ delayMs: 5 });
    let token = "stale";
    let refreshes = 0;
    configureApiClient({
      baseUrl: "http://api.test",
      getAccessToken: () => token,
      refreshAccessToken: async () => {
        refreshes += 1;
        await new Promise((r) => setTimeout(r, 20));
        token = "good";
        return token;
      },
      fetch: server.impl,
    });
    const results = await Promise.all([getMe(), getMe(), getMe()]);
    expect(results.map((r) => r.response?.status)).toEqual([200, 200, 200]);
    expect(refreshes).toBe(1);
  });

  it("запросы входа (/v1/auth/*) на 401 не повторяются", async () => {
    const server = fakeServer();
    let refreshes = 0;
    configureApiClient({
      baseUrl: "http://api.test",
      getAccessToken: () => "stale",
      refreshAccessToken: async () => {
        refreshes += 1;
        return "good";
      },
      fetch: server.impl,
    });
    const { response } = await refreshSession({ body: { refreshToken: "x" } });
    expect(response?.status).toBe(401);
    expect(refreshes).toBe(0);
    expect(server.seen).toHaveLength(1);
  });
});

describe("заголовки запроса (E1.4)", () => {
  it("Idempotency-Key доходит до сервера: проверка запроса в SDK его не отвергает", async () => {
    const seen: (string | null)[] = [];
    configureApiClient({
      baseUrl: "http://api.test",
      getAccessToken: () => "good",
      refreshAccessToken: async () => null,
      fetch: (async (input: Request) => {
        seen.push(input.headers.get("idempotency-key"));
        return Response.json(
          { error: { code: "contract.not_found", message: "нет" } },
          { status: 404 },
        );
      }) as typeof fetch,
    });
    const key = "0190a000-0000-4000-8000-0000000000aa";
    const { error, response } = await activateContract({
      path: { id: "0190a000-0000-4000-8000-0000000000bb" },
      headers: { "idempotency-key": key },
      body: { downPaymentMethod: "cash" },
    });
    // Ответ пришёл от «сервера» (404), а не отказ проверки до отправки.
    expect(response?.status).toBe(404);
    expect(error).toEqual({ error: { code: "contract.not_found", message: "нет" } });
    expect(seen).toEqual([key]);
  });
});

describe("предел ожидания (разбор цикла 13: сервер молчит — не вечная загрузка)", () => {
  it("сервер не ответил за предел — «Сервер недоступен», а не вечное ожидание", async () => {
    // Настоящий fetch держит запрос, пока ждёт сеть; заглушка — нет. Без
    // сильной ссылки сборщик мусора уносит запрос вместе с его сигналом
    // (undici связывает сигналы через WeakRef), и отмена не доходит —
    // тест падал по таймауту через раз.
    const alive: Request[] = [];
    const hang = (async (input: Request) =>
      new Promise<Response>((_, reject) => {
        alive.push(input);
        input.signal.addEventListener("abort", () => reject(input.signal.reason));
      })) as typeof fetch;
    configureApiClient({
      baseUrl: "https://api.test",
      getAccessToken: () => "good",
      refreshAccessToken: async () => null,
      fetch: hang,
      timeoutMs: { read: 30, write: 30 },
    });
    const { unwrap } = await import("./errors");
    const failure = await unwrap(getMe({ throwOnError: false })).catch((e: unknown) => e);
    expect(failure).toMatchObject({ kind: "unavailable" });
  });

  it("отмена снаружи прерывает запрос", async () => {
    const { withTimeout } = await import("./configure");
    let aborted = false;
    const base = (async (input: Request) =>
      new Promise<Response>((_, reject) => {
        input.signal.addEventListener("abort", () => {
          aborted = true;
          reject(new DOMException("aborted", "AbortError"));
        });
      })) as typeof fetch;
    const outer = new AbortController();
    const call = withTimeout(base, 10_000)(new Request("https://x.test", { signal: outer.signal }));
    outer.abort();
    await expect(call).rejects.toBeTruthy();
    expect(aborted).toBe(true);
  });
});
