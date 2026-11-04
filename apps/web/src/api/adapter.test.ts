import * as api from "@rasrochka/api-client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { meResponse, SHOP_ID, TOKENS } from "@/test/fixtures";
import { sdkFail, sdkOffline, sdkOk } from "@/test/sdk";
import { accessTokenForRequest, signOut, toMe } from "./adapter";
import { session } from "./session";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const NEW_TOKENS = { ...TOKENS, accessToken: "access-new", refreshToken: "session-1.rotated" };

describe("access для запроса", () => {
  beforeEach(() => {
    session.signIn(TOKENS);
  });

  it("access в памяти есть — refresh не нужен", async () => {
    expect(await accessTokenForRequest()).toBe("access-1");
    expect(api.refreshSession).not.toHaveBeenCalled();
  });

  it("после перезагрузки вкладки access нет — сначала refresh с выбранным магазином, без лишнего 401", async () => {
    session.setAccess(null);
    session.setOrg(SHOP_ID);
    vi.mocked(api.refreshSession).mockReturnValue(sdkOk(NEW_TOKENS));

    expect(await accessTokenForRequest()).toBe("access-new");
    expect(api.refreshSession).toHaveBeenCalledWith(
      expect.objectContaining({ body: { refreshToken: TOKENS.refreshToken, orgId: SHOP_ID } }),
    );
    expect(session.refreshToken()).toBe("session-1.rotated");
  });

  it("refresh отклонён — выходим", async () => {
    session.setAccess(null);
    vi.mocked(api.refreshSession).mockReturnValue(
      sdkFail(401, "auth.session_revoked", "Сессия завершена — войдите заново"),
    );
    expect(await accessTokenForRequest()).toBeNull();
    expect(session.hasSession()).toBe(false);
  });

  it("нет сети при refresh — сессию не трогаем, запрос — «нет связи», а не без входа", async () => {
    session.setAccess(null);
    vi.mocked(api.refreshSession).mockReturnValue(sdkOffline());
    await expect(accessTokenForRequest()).rejects.toMatchObject({ kind: "offline" });
    expect(session.hasSession()).toBe(true);
  });

  it("запрос оборван (страницу обновляют) или сервер занят — сессия цела", async () => {
    session.setAccess(null);
    vi.mocked(api.refreshSession).mockRejectedValueOnce(
      new DOMException("The user aborted a request.", "AbortError"),
    );
    await expect(accessTokenForRequest()).rejects.toBeInstanceOf(Error);
    vi.mocked(api.refreshSession).mockReturnValueOnce(
      sdkFail(429, "request.rate_limited", "Слишком много запросов"),
    );
    await expect(accessTokenForRequest()).rejects.toMatchObject({ kind: "rate_limited" });
    expect(session.hasSession()).toBe(true);
  });

  it("человек заблокирован — выходим", async () => {
    session.setAccess(null);
    vi.mocked(api.refreshSession).mockReturnValue(
      sdkFail(403, "auth.account_blocked", "Аккаунт заблокирован"),
    );
    expect(await accessTokenForRequest()).toBeNull();
    expect(session.hasSession()).toBe(false);
  });
});

// Разбор 2026-11-04-payments-and-session, угол 1 (D-078): одно обновление
// сессии на все вкладки — замок браузера, внутри свежий refresh из хранилища.
describe("обновление сессии и другие вкладки", () => {
  beforeEach(() => {
    session.signIn(TOKENS);
    session.setAccess(null);
  });

  it("обновление — под замком rasrochka.refresh", async () => {
    const request = vi.fn((_name: string, run: () => Promise<unknown>) => run());
    vi.stubGlobal("navigator", { ...navigator, locks: { request } });
    vi.mocked(api.refreshSession).mockReturnValue(sdkOk(NEW_TOKENS));
    expect(await accessTokenForRequest()).toBe("access-new");
    expect(request).toHaveBeenCalledWith("rasrochka.refresh", expect.any(Function));
    vi.unstubAllGlobals();
  });

  it("пока ждали замок, другая вкладка сменила refresh — обмениваем новый, не старый", async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((r) => {
      release = r;
    });
    // Замок занят «другой вкладкой»: она меняет refresh и отпускает замок.
    const request = vi.fn(async (_name: string, run: () => Promise<unknown>) => {
      await held;
      return run();
    });
    vi.stubGlobal("navigator", { ...navigator, locks: { request } });
    vi.mocked(api.refreshSession).mockReturnValue(sdkOk(NEW_TOKENS));
    const pending = accessTokenForRequest();
    localStorage.setItem("rasrochka.refresh", "session-1.from-other-tab");
    release();
    expect(await pending).toBe("access-new");
    expect(api.refreshSession).toHaveBeenCalledTimes(1);
    expect(api.refreshSession).toHaveBeenCalledWith(
      expect.objectContaining({ body: { refreshToken: "session-1.from-other-tab" } }),
    );
    vi.unstubAllGlobals();
  });

  it("отказ, а токен тем временем сменила другая вкладка — пробуем свежий, не выходим", async () => {
    vi.mocked(api.refreshSession)
      .mockImplementationOnce(() => {
        localStorage.setItem("rasrochka.refresh", "session-1.from-other-tab");
        return sdkFail(401, "auth.refresh_reused", "Сессия завершена — войдите заново");
      })
      .mockReturnValue(sdkOk(NEW_TOKENS));
    expect(await accessTokenForRequest()).toBe("access-new");
    expect(api.refreshSession).toHaveBeenLastCalledWith(
      expect.objectContaining({ body: { refreshToken: "session-1.from-other-tab" } }),
    );
    expect(session.hasSession()).toBe(true);
  });

  it("«Выйти», пока шло обновление, — новый токен отзывается, обратно не впускает", async () => {
    let answer: (v: unknown) => void = () => {};
    vi.mocked(api.refreshSession).mockReturnValueOnce(
      new Promise((r) => {
        answer = r;
      }) as never,
    );
    vi.mocked(api.logout).mockReturnValue(sdkOk(null) as never);
    const pending = accessTokenForRequest().catch(() => null);
    const out = signOut();
    answer({ data: NEW_TOKENS, response: new Response(null, { status: 200 }) });
    await pending;
    await out;
    expect(session.hasSession()).toBe(false);
    expect(api.logout).toHaveBeenCalledWith(
      expect.objectContaining({ body: { refreshToken: NEW_TOKENS.refreshToken } }),
    );
  });

  it("одновременные запросы в одной вкладке — одно обновление", async () => {
    vi.mocked(api.refreshSession).mockReturnValue(sdkOk(NEW_TOKENS));
    const [a, b, c] = await Promise.all([
      accessTokenForRequest(),
      accessTokenForRequest(),
      accessTokenForRequest(),
    ]);
    expect([a, b, c]).toEqual(["access-new", "access-new", "access-new"]);
    expect(api.refreshSession).toHaveBeenCalledTimes(1);
  });
});

describe("профиль из /v1/me", () => {
  it("выбранный магазин — с названием из списка", () => {
    const me = toMe(meResponse({ role: "owner" }) as never);
    expect(me.activeOrg).toEqual({ orgId: SHOP_ID, name: "Электроника Назрань", role: "owner" });
    expect(me.platformRole).toBeNull();
    expect(me.totpRequired).toBe(false);
  });

  it("роль платформы действует только после второго шага", () => {
    const waiting = toMe(
      meResponse({ role: null, platformRole: "moderator", secondStep: "required" }) as never,
    );
    expect(waiting.platformRole).toBeNull();
    expect(waiting.totpRequired).toBe(true);
    const done = toMe(meResponse({ role: null, platformRole: "moderator" }) as never);
    expect(done.platformRole).toBe("moderator");
    expect(done.totpRequired).toBe(false);
    const none = toMe(
      meResponse({ role: null, platformRole: "moderator", secondStep: "not_enrolled" }) as never,
    );
    expect(none).toMatchObject({ platformRole: null, totpRequired: false, totpNotEnrolled: true });
  });

  it("незнакомая роль платформы не даёт доступа к админке", () => {
    expect(toMe(meResponse({ platformRole: "god" }) as never).platformRole).toBeNull();
  });
});
