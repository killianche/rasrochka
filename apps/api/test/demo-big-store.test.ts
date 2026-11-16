// План «Большого магазина» (демо, цикл 7): сброс заводит клиентов через API —
// значит, в пределах дневного лимита магазина; 150 договоров, 20 просрочек
// нужной давности. Падал до исправления: 120 клиентов при лимите 100 — сброс
// останавливался на «Лимит на сегодня исчерпан», магазин оставался пустым.
import { businessToday, CLIENTS } from "@rasrochka/rules";
import { describe, expect, it } from "vitest";
import { BIG_CONTRACTS, BIG_OVERDUE_AGES, bigClients, bigPlan } from "../scripts/demo-big-store";
import { TARIFF } from "./support/contract-flow";

describe("демо «Большой магазин»", () => {
  it("покупателей не больше дневного лимита магазина, номера разные", () => {
    const clients = bigClients();
    expect(clients.length).toBeLessThanOrEqual(CLIENTS.createPerOrgDay.active);
    expect(new Set(clients.map((c) => c.phone)).size).toBe(clients.length);
  });

  it("150 договоров на этих покупателей, 20 просрочек", () => {
    const clients = bigClients();
    const plan = bigPlan(
      businessToday(),
      TARIFF,
      [1_500_000n, 4_599_000n, 8_990_000n],
      clients.length,
    );
    expect(plan).toHaveLength(BIG_CONTRACTS);
    expect(plan.filter((c) => c.kind === "overdue")).toHaveLength(BIG_OVERDUE_AGES.length);
    expect(Math.max(...plan.map((c) => c.client))).toBeLessThan(clients.length);
  });
});
