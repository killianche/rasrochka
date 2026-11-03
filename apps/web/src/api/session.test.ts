import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSession } from "./session";

const tokens = {
  accessToken: "access-1",
  accessExpiresAt: "2026-11-02T12:15:00.000Z",
  refreshToken: "session.secret",
  refreshExpiresAt: "2027-01-31T12:00:00.000Z",
};

describe("хранение токенов в вебе", () => {
  let session: ReturnType<typeof createSession>;
  beforeEach(() => {
    session = createSession();
  });

  it("access — только в памяти, refresh — в sessionStorage", () => {
    session.signIn(tokens);
    expect(session.accessToken()).toBe("access-1");
    expect(sessionStorage.getItem("rasrochka.refresh")).toBe("session.secret");
    expect(localStorage.length).toBe(0);
    expect(JSON.stringify(sessionStorage)).not.toContain("access-1");
  });

  it("после перезагрузки вкладки access нет, но вход можно восстановить по refresh", () => {
    session.signIn(tokens);
    const reloaded = createSession();
    expect(reloaded.accessToken()).toBeNull();
    expect(reloaded.refreshToken()).toBe("session.secret");
    expect(reloaded.hasSession()).toBe(true);
  });

  it("выбранный магазин переживает перезагрузку вкладки — его просят у refresh", () => {
    session.signIn(tokens);
    session.setOrg("0190a000-0000-7000-8000-000000000001");
    expect(createSession().orgId()).toBe("0190a000-0000-7000-8000-000000000001");
  });

  it("выход стирает всё и сообщает подписчикам", () => {
    const listener = vi.fn();
    session.subscribe(listener);
    session.signIn(tokens);
    session.setOrg("0190a000-0000-7000-8000-000000000001");
    session.signOut();
    expect(session.accessToken()).toBeNull();
    expect(session.refreshToken()).toBeNull();
    expect(session.orgId()).toBeNull();
    expect(session.hasSession()).toBe(false);
    expect(listener).toHaveBeenCalled();
  });

  it("новый access после смены магазина не трогает refresh", () => {
    session.signIn(tokens);
    session.setAccess("access-2");
    expect(session.accessToken()).toBe("access-2");
    expect(session.refreshToken()).toBe("session.secret");
  });
});
