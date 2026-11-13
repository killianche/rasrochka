// Герой договора «Осталось» — один расчёт на договор покупателя, приложение
// магазина и кабинет: «Оплачено … из …», лента месяцев, «Следующий платёж»
// с «в месяц …», красная плашка «Просрочено N дней · с …».
import { formatRub } from "@rasrochka/core";
import { describe, expect, it } from "vitest";
import { contractHero } from "./contract-hero";

const n = (s: string | null | undefined) => (s ?? "").replace(/[  ]/g, " ");
const rub = (kop: number) => n(formatRub(BigInt(kop)));

const row = (
  seq: number,
  dueDate: string,
  amountKop: number,
  paidKop = 0,
  status = "upcoming",
  waivedKop = 0,
) => ({ seq, dueDate, amountKop, paidKop, waivedKop, status });

const schedule = [
  row(1, "2026-10-05", 2_000_000, 2_000_000, "paid"),
  row(2, "2026-11-05", 2_000_000, 0, "overdue"),
  row(3, "2026-12-05", 2_000_000, 500_000, "due"),
  row(4, "2027-01-05", 1_500_000, 0, "upcoming", 100_000),
];
const down = { paidOn: "2026-09-05", amountKop: 1_000_000 };
const base = { status: "active", schedule, overdueKop: 2_000_000, down };

describe("contractHero", () => {
  it("«Оплачено» — со взносом, «из» — взнос и график без списанного", () => {
    const h = contractHero(base, { today: "2026-11-20", audience: "store" });
    expect(h.paidKop).toBe(1_000_000 + 2_500_000);
    expect(h.dueKop).toBe(1_000_000 + 7_500_000 - 100_000);
    expect(h.scheduleKop).toBe(7_500_000);
    expect(n(h.paidLine)).toBe(`Оплачено ${rub(3_500_000)} из ${rub(8_400_000)}`);
    expect(n(h.paidOf)).toBe(`из ${rub(8_400_000)}`);
  });

  it("итоги от сервера (покупатель) важнее сумм графика", () => {
    const h = contractHero(
      { ...base, totals: { paidKop: 100, totalKop: 1_000, waivedKop: 10 } },
      { today: "2026-11-20", audience: "buyer" },
    );
    expect(h.paidKop).toBe(1_000_100);
    expect(h.dueKop).toBe(1_000_990);
  });

  it("следующий — первая незакрытая не просроченная строка; «в месяц» — если сумма другая", () => {
    const h = contractHero(base, { today: "2026-11-20", audience: "store" });
    expect(h.next).toMatchObject({
      dueDate: "2026-12-05",
      position: 3,
      count: 4,
      openKop: 1_500_000,
    });
    expect(n(h.next?.date)).toBe("5 декабря");
    expect(n(h.next?.when)).toBe("5 декабря");
    expect(n(h.next?.amount)).toBe(rub(1_500_000));
    expect(n(h.next?.note)).toBe(`в месяц ${rub(2_000_000)}`);
    expect(n(h.ribbonLabel)).toBe(`${n(h.paidLine)}, Следующий платёж 5 декабря`);
    expect(h.ribbon).toHaveLength(5);
  });

  it("остаток строки — от сервера, если пришёл (openKop)", () => {
    const rows = schedule.map((r) => ({ ...r, openKop: 42 }));
    const h = contractHero({ ...base, schedule: rows }, { today: "2026-11-20", audience: "store" });
    expect(h.next?.openKop).toBe(42);
  });

  it("сумма как в месяц — без пометки; срок сегодня — покупателю «Сегодня», магазину — датой", () => {
    const rows = [row(1, "2026-11-20", 2_000_000), row(2, "2026-12-20", 2_000_000)];
    const input = { ...base, schedule: rows, overdueKop: 0 };
    const buyer = contractHero(input, { today: "2026-11-20", audience: "buyer" });
    expect(buyer.next?.note).toBeNull();
    expect(buyer.next?.when).toBe("Сегодня");
    expect(n(buyer.ribbonLabel)).toMatch(/Следующий платёж 20 ноября$/);
    expect(n(contractHero(input, { today: "2026-11-20", audience: "store" }).next?.when)).toBe(
      "20 ноября",
    );
  });

  it("просрочка — с самой ранней просроченной строки, только у действующего", () => {
    const h = contractHero(base, { today: "2026-11-20", audience: "store" });
    expect(h.overdue).toMatchObject({ dueDate: "2026-11-05", days: 15, kop: 2_000_000 });
    expect(n(h.overdue?.title)).toBe("Просрочено 15 дней");
    expect(n(h.overdue?.since)).toBe("с 5 ноября");
    expect(n(h.overdue?.amount)).toBe(rub(2_000_000));
    expect(
      contractHero({ ...base, status: "completed" }, { today: "2026-11-20", audience: "store" })
        .overdue,
    ).toBeNull();
    expect(
      contractHero({ ...base, overdueKop: 0 }, { today: "2026-11-20", audience: "store" }).overdue,
    ).toBeNull();
  });

  it("всё закрыто — следующего нет, подпись ленты — только «Оплачено»", () => {
    const rows = [row(1, "2026-10-05", 2_000_000, 2_000_000, "paid")];
    const h = contractHero(
      { status: "completed", schedule: rows, overdueKop: 0, down: null },
      { today: "2026-11-20", audience: "buyer" },
    );
    expect(h.next).toBeNull();
    expect(h.ribbonLabel).toBe(h.paidLine);
  });
});
