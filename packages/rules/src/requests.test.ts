// Переходы статуса заявки (D-124): в «Новую» вернуть нельзя (база держит
// status_at пустым только у новой), «Оформили» — последний, каждый переход —
// в известный статус.
import { describe, expect, it } from "vitest";
import { REQUEST_STATUS_NEXT, REQUEST_STATUSES, requestStatusAllowed } from "./requests";

describe("REQUEST_STATUS_NEXT", () => {
  it("переходы — только в известные статусы и никогда не в «Новую»", () => {
    for (const from of REQUEST_STATUSES) {
      for (const to of REQUEST_STATUS_NEXT[from]) {
        expect(REQUEST_STATUSES).toContain(to);
        expect(to).not.toBe("new");
      }
    }
  });

  it("«Оформили» — последний; повтор того же — можно", () => {
    expect(REQUEST_STATUS_NEXT.converted).toEqual([]);
    for (const s of REQUEST_STATUSES) expect(requestStatusAllowed(s, s)).toBe(true);
    expect(requestStatusAllowed("converted", "declined")).toBe(false);
    expect(requestStatusAllowed("declined", "contacted")).toBe(true);
  });
});
