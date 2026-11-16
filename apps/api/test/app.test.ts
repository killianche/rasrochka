// HTTP-каркас: health, формат ошибок (docs/12-api.md §1), OpenAPI, контекст
// запроса для RLS, адрес клиента за прокси и логи без персональных данных.
import { Writable } from "node:stream";
import { count, sql } from "drizzle-orm";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { type App, buildApp } from "../src/app";
import type { Config } from "../src/config";
import { createPool } from "../src/db/pool";
import { contracts } from "../src/db/schema";
import { ApiError } from "../src/http/errors";
import { createLogger } from "../src/logger";
import { testConfig } from "./support/config";
import { createTestDatabase, type TestDatabase } from "./support/database";
import { ids, seedBase } from "./support/fixtures";

let t: TestDatabase;
let config: Config;

beforeAll(async () => {
  t = await createTestDatabase();
  await seedBase(t.adminDb);
  config = testConfig(t.appUrl);
});

afterAll(async () => {
  await t.drop();
});

/** Приложение с собственными маршрутами теста; закрывается после теста. */
async function withApp(
  fn: (app: App) => Promise<void>,
  options: { pool?: pg.Pool; logs?: string[]; routes?: (app: App) => void } = {},
): Promise<void> {
  const logger =
    options.logs === undefined
      ? undefined
      : createLogger(
          { LOG_LEVEL: "info" },
          new Writable({
            write(chunk, _enc, done) {
              options.logs?.push(String(chunk));
              done();
            },
          }),
        );
  const app = buildApp({ config, pool: options.pool ?? t.appPool, logger });
  options.routes?.(app);
  await app.ready();
  try {
    await fn(app);
  } finally {
    await app.close();
  }
}

describe("GET /v1/health", () => {
  it("база доступна — 200 { status: ok, db: ok }", async () => {
    await withApp(async (app) => {
      const res = await app.inject({ method: "GET", url: "/v1/health" });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ status: "ok", db: "ok" });
    });
  });

  it("база недоступна — 503 { status: degraded, db: down }", async () => {
    // Порт 1 закрыт: соединение отвергается сразу.
    const deadPool = createPool("postgres://app_api:synthetic@127.0.0.1:1/rasrochka");
    try {
      await withApp(
        async (app) => {
          const res = await app.inject({ method: "GET", url: "/v1/health" });
          expect(res.statusCode).toBe(503);
          expect(res.json()).toEqual({ status: "degraded", db: "down" });
        },
        { pool: deadPool },
      );
    } finally {
      await deadPool.end();
    }
  });
});

describe("ошибки в формате { error: { code, message, details? } }", () => {
  const echoRoute = (app: App) => {
    app
      .withTypeProvider<ZodTypeProvider>()
      .post(
        "/test/echo",
        { schema: { body: z.object({ amountKop: z.number().int().positive() }) } },
        async (request) => ({ amountKop: request.body.amountKop }),
      );
  };

  it("неизвестный маршрут — 404 route.not_found", async () => {
    await withApp(async (app) => {
      const res = await app.inject({ method: "GET", url: "/v1/no-such-route" });
      expect(res.statusCode).toBe(404);
      expect(res.json()).toEqual({
        error: { code: "route.not_found", message: expect.any(String) },
      });
    });
  });

  it("неверные данные запроса — 400 request.invalid с полями в details", async () => {
    await withApp(
      async (app) => {
        const res = await app.inject({
          method: "POST",
          url: "/test/echo",
          payload: { amountKop: -100 },
        });
        expect(res.statusCode).toBe(400);
        const body = res.json();
        expect(body.error.code).toBe("request.invalid");
        expect(body.error.message).toEqual(expect.any(String));
        expect(body.error.details).toEqual([
          { field: "body.amountKop", message: expect.any(String) },
        ]);
      },
      { routes: echoRoute },
    );
  });

  it("верные данные проходят валидацию", async () => {
    await withApp(
      async (app) => {
        const res = await app.inject({
          method: "POST",
          url: "/test/echo",
          payload: { amountKop: 710000 },
        });
        expect(res.statusCode).toBe(200);
        expect(res.json()).toEqual({ amountKop: 710000 });
      },
      { routes: echoRoute },
    );
  });

  it("битый JSON — 400 request.invalid", async () => {
    await withApp(
      async (app) => {
        const res = await app.inject({
          method: "POST",
          url: "/test/echo",
          headers: { "content-type": "application/json" },
          payload: '{"amountKop": ',
        });
        expect(res.statusCode).toBe(400);
        expect(res.json().error.code).toBe("request.invalid");
      },
      { routes: echoRoute },
    );
  });

  it("неподдерживаемый формат тела — 415 request.unsupported_media_type", async () => {
    await withApp(
      async (app) => {
        const res = await app.inject({
          method: "POST",
          url: "/test/echo",
          // text/plain Fastify разбирает сам (и zod отвергнет строку), а XML — нет.
          headers: { "content-type": "application/xml" },
          payload: "<amountKop>1</amountKop>",
        });
        expect(res.statusCode).toBe(415);
        expect(res.json().error.code).toBe("request.unsupported_media_type");
      },
      { routes: echoRoute },
    );
  });

  it("ошибка в коде — 500 internal без стека и текста исключения", async () => {
    await withApp(
      async (app) => {
        const res = await app.inject({ method: "GET", url: "/test/boom" });
        expect(res.statusCode).toBe(500);
        expect(res.json()).toEqual({
          error: { code: "internal", message: "Внутренняя ошибка сервера" },
        });
        expect(res.body).not.toContain("секрет");
        expect(res.body).not.toContain("app.test.ts");
      },
      {
        routes: (app) =>
          app.get("/test/boom", async () => {
            throw new Error("секрет: postgres://app_api:pass@db");
          }),
      },
    );
  });

  it("ApiError отдаётся своим кодом, статусом и details", async () => {
    await withApp(
      async (app) => {
        const res = await app.inject({ method: "POST", url: "/test/pay" });
        expect(res.statusCode).toBe(409);
        expect(res.json()).toEqual({
          error: {
            code: "payment.exceeds_remaining",
            message: "Сумма больше остатка",
            details: { remainingKop: 696800 },
          },
        });
      },
      {
        routes: (app) =>
          app.post("/test/pay", async () => {
            throw new ApiError(409, "payment.exceeds_remaining", "Сумма больше остатка", {
              remainingKop: 696800,
            });
          }),
      },
    );
  });
});

describe("логи без персональных данных", () => {
  it("ошибка базы пишется в лог кодом и запросом, без значений параметров", async () => {
    const logs: string[] = [];
    await withApp(
      async (app) => {
        const res = await app.inject({ method: "GET", url: "/test/db-fail" });
        expect(res.statusCode).toBe(500);
      },
      {
        logs,
        routes: (app) =>
          app.get("/test/db-fail", async () => {
            // Телефон в параметре: текст ошибки PostgreSQL и Drizzle повторяет его.
            await t.appDb.execute(sql`select ${"+79280000001"}::uuid`);
          }),
      },
    );
    const text = logs.join("");
    expect(text).toContain("22P02");
    expect(text).toContain("select $1::uuid");
    expect(text).not.toContain("79280000001");
  });

  it("строка запроса (?phone=…) не попадает в лог", async () => {
    const logs: string[] = [];
    await withApp(
      async (app) => {
        await app.inject({ method: "GET", url: "/v1/health?phone=%2B79280000001" });
      },
      { logs },
    );
    const text = logs.join("");
    expect(text).toContain("/v1/health");
    expect(text).not.toContain("79280000001");
  });
});

describe("ревью E0.4: ошибки и логи", () => {
  it("ошибка базы в цепочке cause обычной ошибки — в логе код, но не значение параметра", async () => {
    const logs: string[] = [];
    await withApp(
      async (app) => {
        expect((await app.inject({ method: "GET", url: "/test/wrapped" })).statusCode).toBe(500);
      },
      {
        logs,
        routes: (app) =>
          app.get("/test/wrapped", async () => {
            try {
              await t.appPool.query("select $1::uuid", ["+79280000001"]);
            } catch (cause) {
              throw new Error("не удалось найти покупателя", { cause });
            }
          }),
      },
    );
    const text = logs.join("");
    expect(text).toContain("не удалось найти покупателя");
    expect(text).toContain("22P02");
    expect(text).not.toContain("79280000001");
  });

  it.each([
    ["null", null],
    ["строка", "секрет 79280000001"],
    ["объект", { phone: "+79280000001" }],
  ])(
    "брошено не Error (%s) — 500 internal в нашем формате, в логе без содержимого",
    async (_name, thrown) => {
      const logs: string[] = [];
      await withApp(
        async (app) => {
          const res = await app.inject({ method: "GET", url: "/test/throw-raw" });
          expect(res.statusCode).toBe(500);
          expect(res.json()).toEqual({
            error: { code: "internal", message: "Внутренняя ошибка сервера" },
          });
        },
        {
          logs,
          routes: (app) =>
            app.get("/test/throw-raw", async () => {
              throw thrown;
            }),
        },
      );
      expect(logs.join("")).not.toContain("79280000001");
    },
  );
});

describe("OpenAPI", () => {
  it("GET /v1/openapi.json — OpenAPI 3.1 с маршрутом /v1/health", async () => {
    await withApp(async (app) => {
      const res = await app.inject({ method: "GET", url: "/v1/openapi.json" });
      expect(res.statusCode).toBe(200);
      const doc = res.json();
      expect(doc.openapi).toMatch(/^3\.1\./);
      const health = doc.paths["/v1/health"]?.get;
      expect(health?.operationId).toBe("getHealth");
      expect(Object.keys(health?.responses ?? {}).sort()).toEqual(["200", "503"]);
      expect(doc.paths["/v1/openapi.json"]).toBeUndefined();
    });
  });
});

describe("контекст запроса для RLS (сюда подключится вход E0.5)", () => {
  const countRoute = (app: App) => {
    // Так вход будет класть контекст из токена; здесь — из заголовка теста.
    app.addHook("onRequest", async (request) => {
      const org = request.headers["x-test-org"];
      if (typeof org === "string") {
        request.rlsContext = { userId: ids.ownerA, orgId: org, surface: "business" };
      }
    });
    app.get("/test/contracts", async (request) =>
      request.withRls(async (tx) => {
        const [row] = await tx.select({ n: count() }).from(contracts);
        return { contracts: row?.n };
      }),
    );
  };

  it("без входа маршрут с базой отвечает 401 auth.required", async () => {
    await withApp(
      async (app) => {
        const res = await app.inject({ method: "GET", url: "/test/contracts" });
        expect(res.statusCode).toBe(401);
        expect(res.json().error.code).toBe("auth.required");
      },
      { routes: countRoute },
    );
  });

  it("контекст, положенный входом, ограничивает выборку своим магазином", async () => {
    await withApp(
      async (app) => {
        const a = await app.inject({
          method: "GET",
          url: "/test/contracts",
          headers: { "x-test-org": ids.orgA },
        });
        const b = await app.inject({
          method: "GET",
          url: "/test/contracts",
          headers: { "x-test-org": ids.orgB },
        });
        expect(a.json()).toEqual({ contracts: 2 });
        expect(b.json()).toEqual({ contracts: 0 });
      },
      { routes: countRoute },
    );
  });
});

describe("адрес покупателя за прокси", () => {
  const ipRoute = (app: App) => app.get("/test/ip", async (request) => ({ ip: request.ip }));

  it("X-Forwarded-For от локального прокси (Caddy) даёт адрес покупателя", async () => {
    await withApp(
      async (app) => {
        const res = await app.inject({
          method: "GET",
          url: "/test/ip",
          remoteAddress: "127.0.0.1",
          headers: { "x-forwarded-for": "6.6.6.6, 203.0.113.7" },
        });
        // Левее — то, что прислал сам клиент; верим только последнему звену.
        expect(res.json()).toEqual({ ip: "203.0.113.7" });
      },
      { routes: ipRoute },
    );
  });

  it("X-Forwarded-For от чужого адреса игнорируется", async () => {
    await withApp(
      async (app) => {
        const res = await app.inject({
          method: "GET",
          url: "/test/ip",
          remoteAddress: "198.51.100.9",
          headers: { "x-forwarded-for": "203.0.113.7" },
        });
        expect(res.json()).toEqual({ ip: "198.51.100.9" });
      },
      { routes: ipRoute },
    );
  });
});
