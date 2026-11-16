// Последняя оплата человека по всем его договорам — одна функция для «Сегодня»
// и «Покупателей» (разбор «Сейфа» 5а–5б).
import { describe, expect, it } from "vitest";
import { lastPaidOf } from "./last-paid";

describe("lastPaidOf", () => {
  it("самый поздний день; суммы договоров этого дня складываются", () => {
    expect(
      lastPaidOf([
        { lastPaidOn: "2026-10-20", lastPaidKop: 300_000 },
        { lastPaidOn: "2026-11-02", lastPaidKop: 150_000 },
        { lastPaidOn: "2026-11-02", lastPaidKop: 50_000 },
        { lastPaidOn: null, lastPaidKop: null },
      ]),
    ).toEqual({ on: "2026-11-02", kop: 200_000 });
  });

  it("не платил ни по одному — null и null", () => {
    expect(lastPaidOf([{ lastPaidOn: null, lastPaidKop: null }])).toEqual({ on: null, kop: null });
    expect(lastPaidOf([])).toEqual({ on: null, kop: null });
  });
});
