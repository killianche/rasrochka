import * as api from "@rasrochka/api-client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { meResponse, SHOP_ID, TOKENS } from "@/test/fixtures";
import { sdkFail, sdkOffline, sdkOk } from "@/test/sdk";
import { accessTokenForRequest, toMe } from "./adapter";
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

  it("нет сети при refresh — сессию не трогаем", async () => {
    session.setAccess(null);
    vi.mocked(api.refreshSession).mockReturnValue(sdkOffline());
    expect(await accessTokenForRequest()).toBeNull();
    expect(session.hasSession()).toBe(true);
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
