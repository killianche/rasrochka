import { SESSION } from "@rasrochka/rules";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSession } from "./session";

const tokens = {
  accessToken: "access-1",
  accessExpiresAt: "2026-11-02T12:15:00.000Z",
  refreshToken: "session.secret",
  refreshExpiresAt: "2027-01-31T12:00:00.000Z",
};

describe("предел бездействия и чужой вход (ревью угла 1)", () => {
  it("без работы дольше SESSION.webIdleHours вход забыт, токен — на отзыв", () => {
    const t0 = Date.parse("2026-11-04T09:00:00Z");
    const first = createSession(() => t0);
    first.signIn(tokens);
    const later = createSession(() => t0 + (SESSION.webIdleHours * 3_600_000 + 1));
    expect(later.hasSession()).toBe(false);
    expect(later.takeOrphans()).toEqual(["session.secret"]);
    expect(later.takeOrphans()).toEqual([]);
  });

  it("работали недавно — вход цел", () => {
    const t0 = Date.parse("2026-11-04T09:00:00Z");
    createSession(() => t0).signIn(tokens);
    const soon = createSession(() => t0 + 3_600_000);
    expect(soon.hasSession()).toBe(true);
    expect(soon.takeOrphans()).toEqual([]);
  });

  it("в хранилище вход другого человека — вкладка это видит", () => {
    const s = createSession();
    s.signIn(tokens);
    expect(s.switchedElsewhere()).toBe(false);
    localStorage.setItem("rasrochka.refresh", "session.rotated");
    expect(s.switchedElsewhere()).toBe(false);
    localStorage.setItem("rasrochka.refresh", "another.secret");
    expect(s.switchedElsewhere()).toBe(true);
  });

  it("два входа прошлой версии — лишний на отзыв", () => {
    localStorage.setItem("rasrochka.refresh", "kept.secret");
    sessionStorage.setItem("rasrochka.refresh", "old.secret");
    const s = createSession();
    expect(s.refreshToken()).toBe("kept.secret");
    expect(s.takeOrphans()).toEqual(["old.secret"]);
  });
});

describe("хранение токенов в вебе", () => {
  let session: ReturnType<typeof createSession>;
  beforeEach(() => {
    session = createSession();
  });

  it("access — только в памяти, refresh — общий на все вкладки (localStorage)", () => {
    session.signIn(tokens);
    expect(session.accessToken()).toBe("access-1");
    expect(localStorage.getItem("rasrochka.refresh")).toBe("session.secret");
    expect(sessionStorage.getItem("rasrochka.refresh")).toBeNull();
    expect(JSON.stringify(localStorage)).not.toContain("access-1");
    expect(JSON.stringify(sessionStorage)).not.toContain("access-1");
  });

  it("вход прошлой версии (refresh в sessionStorage) переносится, а не теряется", () => {
    sessionStorage.setItem("rasrochka.refresh", "old.secret");
    const moved = createSession();
    expect(moved.refreshToken()).toBe("old.secret");
    expect(localStorage.getItem("rasrochka.refresh")).toBe("old.secret");
    expect(sessionStorage.getItem("rasrochka.refresh")).toBeNull();
  });

  it("refresh читается из хранилища: другая вкладка сменила его — берём новый", () => {
    session.signIn(tokens);
    localStorage.setItem("rasrochka.refresh", "session.rotated");
    expect(session.refreshToken()).toBe("session.rotated");
  });

  it("магазин у каждой вкладки свой (sessionStorage)", () => {
    session.signIn(tokens);
    session.setOrg("0190a000-0000-7000-8000-000000000001");
    expect(sessionStorage.getItem("rasrochka.org")).toBe("0190a000-0000-7000-8000-000000000001");
    expect(localStorage.getItem("rasrochka.org")).toBeNull();
  });

  it("другая вкладка: тот же вход — access цел; вышли — выходим; вошли за другого — заново", () => {
    const listener = vi.fn();
    session.subscribe(listener);
    session.signIn(tokens);
    listener.mockClear();
    // Событие storage приходит после записи — хранилище уже новое.
    localStorage.setItem("rasrochka.refresh", "session.rotated");
    expect(session.syncFromOtherTab("session.rotated")).toBe("same");
    expect(session.accessToken()).toBe("access-1");
    expect(listener).not.toHaveBeenCalled();
    localStorage.setItem("rasrochka.refresh", "other.secret");
    expect(session.syncFromOtherTab("other.secret")).toBe("switched");
    expect(session.accessToken()).toBeNull();
    localStorage.removeItem("rasrochka.refresh");
    expect(session.syncFromOtherTab(null)).toBe("signedOut");
    expect(session.hasSession()).toBe(false);
    expect(listener).toHaveBeenCalled();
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
