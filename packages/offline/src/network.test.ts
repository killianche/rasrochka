import { describe, expect, it } from "vitest";
import { screenNetwork } from "./network";

describe("состояние связи экрана", () => {
  it("нет сети — offline и время самых старых данных экрана, «кто я» не считается", () => {
    expect(
      screenNetwork(false, [
        { dataUpdatedAt: 500, errorKind: null, service: true },
        { dataUpdatedAt: 2000, errorKind: null },
        { dataUpdatedAt: 1000, errorKind: null },
      ]),
    ).toEqual({ mode: "offline", updatedAt: 1000 });
  });
  it("сеть «есть», но запрос не ушёл — тоже offline", () => {
    expect(screenNetwork(true, [{ dataUpdatedAt: 0, errorKind: "offline" }]).mode).toBe("offline");
  });
  it("сервер не отвечает при данных — server; без данных — плашки нет (экран покажет карточку)", () => {
    expect(screenNetwork(true, [{ dataUpdatedAt: 10, errorKind: "unavailable" }]).mode).toBe(
      "server",
    );
    expect(screenNetwork(true, [{ dataUpdatedAt: 0, errorKind: "unavailable" }]).mode).toBe(null);
    expect(screenNetwork(true, [{ dataUpdatedAt: 10, errorKind: "rejected" }]).mode).toBe(null);
  });
  it("данных нет — время null", () => {
    expect(screenNetwork(false, [])).toEqual({ mode: "offline", updatedAt: null });
  });
});
