// Общая логика сессии (веб и приложения): одно обновление за раз, выход —
// только по отказу сервера, «Выйти» во время обновления не впускает обратно.
import { describe, expect, it, vi } from "vitest";
import { createSessionController, type SessionFailure, type TokenStore } from "./session";

function memoryStore(refresh: string | null = "r1"): TokenStore & { refresh: string | null } {
  let access: string | null = null;
  const s = {
    refresh,
    accessToken: () => access,
    setAccess: (t: string | null) => {
      access = t;
    },
    refreshToken: () => s.refresh,
    hasSession: () => s.refresh !== null,
    signIn: (t: { accessToken: string; refreshToken: string }) => {
      access = t.accessToken;
      s.refresh = t.refreshToken;
    },
    signOut: () => {
      access = null;
      s.refresh = null;
    },
  };
  return s;
}

const failure = (status: number | null, code: string | null = null): SessionFailure =>
  Object.assign(new Error("x"), { status, code });

describe("контроллер сессии", () => {
  it("одно обновление на всех: параллельные запросы — один обмен", async () => {
    const store = memoryStore();
    const exchange = vi.fn(async () => ({ accessToken: "a2", refreshToken: "r2" }));
    const c = createSessionController({
      store,
      exchange,
      revoke: vi.fn(),
      failureOf: (e) => e as never,
    });
    const [x, y] = await Promise.all([c.accessTokenForRequest(), c.accessTokenForRequest()]);
    expect([x, y]).toEqual(["a2", "a2"]);
    expect(exchange).toHaveBeenCalledTimes(1);
    expect(store.refresh).toBe("r2");
  });

  it("нет сети — сессия цела, запрос получает ошибку связи, а не выход", async () => {
    const store = memoryStore();
    const offline = failure(null, null);
    const c = createSessionController({
      store,
      exchange: async () => {
        throw offline;
      },
      revoke: vi.fn(),
      failureOf: (e) => e as SessionFailure,
    });
    await expect(c.accessTokenForRequest()).rejects.toBe(offline);
    expect(store.refresh).toBe("r1");
  });

  it("сервер отказал (401, заблокирован) — выход", async () => {
    for (const f of [failure(401), failure(403, "auth.account_blocked")]) {
      const store = memoryStore();
      const c = createSessionController({
        store,
        exchange: async () => {
          throw f;
        },
        revoke: vi.fn(),
        failureOf: (e) => e as SessionFailure,
      });
      expect(await c.refreshAccess()).toBeNull();
      expect(store.refresh).toBeNull();
    }
  });

  it("другая вкладка сменила refresh, пока шёл запрос, — один повтор со свежим", async () => {
    const store = memoryStore("old");
    const exchange = vi.fn(async (token: string) => {
      if (token === "old") {
        store.refresh = "fresh";
        throw failure(401);
      }
      return { accessToken: "a", refreshToken: "next" };
    });
    const c = createSessionController({
      store,
      exchange,
      revoke: vi.fn(),
      failureOf: (e) => e as never,
    });
    expect(await c.refreshAccess()).toBe("a");
    expect(exchange.mock.calls.map((x) => x[0])).toEqual(["old", "fresh"]);
  });

  it("«Выйти» во время обновления: новый токен отзывается, обратно не впускает", async () => {
    const store = memoryStore();
    let release: () => void = () => undefined;
    const exchange = vi.fn(
      () =>
        new Promise<{ accessToken: string; refreshToken: string }>((resolve) => {
          release = () => resolve({ accessToken: "a2", refreshToken: "r2" });
        }),
    );
    const revoke = vi.fn(async () => undefined);
    const c = createSessionController({ store, exchange, revoke, failureOf: (e) => e as never });
    const pending = c.refreshAccess();
    const out = c.signOut();
    release();
    expect(await pending).toBeNull();
    await out;
    expect(store.refresh).toBeNull();
    expect(revoke).toHaveBeenCalledWith("r2");
  });
});
