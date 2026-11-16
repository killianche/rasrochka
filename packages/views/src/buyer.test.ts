import { describe, expect, it } from "vitest";
import { type BuyerContractInput, buyerView } from "./buyer";

const TODAY = "2026-11-15";
const k = (rub: number) => rub * 100;

function contract(over: Partial<BuyerContractInput> = {}): BuyerContractInput {
  return {
    id: "c1",
    status: "active",
    goodsName: "Диван угловой «Верона»",
    totalKop: k(48_000),
    remainingKop: k(30_000),
    overdueKop: 0,
    overdueDays: 0,
    monthlyKop: k(6_000),
    dueNowKop: 0,
    todayKop: 0,
    after: { date: "2026-12-05", kop: k(6_000) },
    lastPaidOn: "2026-10-09",
    lastPaidKop: k(6_000),
    onTime: { kept: 1, due: 1 },
    ...over,
  };
}
const closedOk = (id: string, rub: number, goods: string, n: number) =>
  contract({
    id,
    status: "completed",
    goodsName: goods,
    totalKop: k(rub),
    remainingKop: 0,
    monthlyKop: k(1_000),
    after: null,
    lastPaidOn: "2025-05-01",
    lastPaidKop: k(1_000),
    onTime: { kept: n, due: n },
  });
const nbsp = (s: string) => s.replace(/[  ]/g, " ");

describe("карточка покупателя: Беслан из макета (просрочка)", () => {
  const view = buyerView({
    today: TODAY,
    letter: "B",
    history: [
      { dueDate: "2026-10-05", lateDays: 4, settled: true },
      { dueDate: "2026-11-05", lateDays: 10, settled: false },
    ],
    contracts: [
      closedOk("tv", 30_000, "Телевизор Samsung 50″", 6),
      closedOk("mw", 12_000, "Микроволновка LG", 4),
      contract({
        overdueKop: k(6_000),
        overdueDays: 10,
        dueNowKop: k(6_000),
        onTime: { kept: 0, due: 2 },
      }),
    ],
  });

  it("ответ — сначала просрочка, причина с последней оплатой и «вовремя 10 из 12»", () => {
    expect(view.verdict.kind).toBe("late");
    expect(view.verdict.tone).toBe("danger");
    expect(nbsp(view.verdict.title)).toBe("Сначала закрыть просрочку 6 000 ₽");
    expect(nbsp(view.verdict.reason)).toBe(
      "Просрочено 10 дней, последняя оплата 9 окт. — 6 000 ₽. Раньше закрыто 2 договора без опозданий. Всего 10 из 12 платежей вовремя.",
    );
  });

  it("плитки: последняя оплата 37 дн. назад, в месяц по одному договору, «всего должен» нет", () => {
    expect(view.tiles.lastPaid).toEqual({ on: "2026-10-09", kop: k(6_000), daysAgo: 37 });
    expect(view.tiles.onTime).toEqual({ kept: 10, due: 12 });
    expect(view.tiles).toMatchObject({ monthlyKop: k(6_000), monthlyCount: 1, owes: null });
  });

  it("получить сейчас 6 000: часть 3 000, с декабрём 12 000; подсказка — ничего нового", () => {
    expect(view.now).toMatchObject({
      kop: k(6_000),
      overdueKop: k(6_000),
      overdueDays: 10,
      oldestDue: "2026-11-05",
      todayKop: 0,
      graceKop: 0,
      part: k(3_000),
      withNext: { kop: k(12_000), month: 12 },
    });
    expect(view.limit).toEqual({ kind: "late", kop: k(6_000) });
    expect(view.counts).toEqual({ open: 1, closed: 2, pending: 0 });
  });
});

describe("карточка покупателя: спокойные случаи", () => {
  it("закрыт чистый договор, опозданий нет — можно давать; без взноса до 32 000, со взносом вдвое", () => {
    const v = buyerView({
      today: TODAY,
      letter: "A",
      history: [{ dueDate: "2026-11-15", lateDays: 0, settled: true }],
      contracts: [
        closedOk("old", 32_000, "Холодильник", 11),
        contract({ id: "c2", todayKop: 0, after: { date: "2026-12-15", kop: k(12_000) } }),
      ],
    });
    expect(v.verdict.kind).toBe("yes");
    expect(v.now.kop).toBe(0);
    expect(v.now.next).toEqual({ date: "2026-12-15", kop: k(12_000) });
    expect(v.limit).toEqual({
      kind: "hint",
      without: { kop: k(32_000), like: "Холодильник" },
      withoutWhy: "",
      withDown: { kop: k(64_000), like: null },
    });
  });

  it("опоздание среди последних, просрочки нет — со взносом; без закрытого — до самой крупной покупки", () => {
    const v = buyerView({
      today: TODAY,
      letter: "A",
      history: [{ dueDate: "2026-08-21", lateDays: 3, settled: true }],
      contracts: [
        contract({
          goodsName: "Телевизор LG 43″",
          totalKop: k(32_000),
          onTime: { kept: 6, due: 7 },
        }),
      ],
    });
    expect(v.verdict.kind).toBe("withDown");
    expect(nbsp(v.verdict.reason)).toBe(
      "Всего 6 из 7 платежей вовремя. Опоздания — до 3 дней. Сейчас просрочки нет.",
    );
    expect(v.limit).toMatchObject({
      without: null,
      withDown: { kop: k(32_000), like: "Телевизор LG 43″" },
    });
  });

  it("новый покупатель, буква В, два договора, сегодняшний платёж и льготные дни", () => {
    const fresh = buyerView({
      today: TODAY,
      letter: "N",
      history: [],
      contracts: [contract({ onTime: { kept: 0, due: 0 }, lastPaidOn: null, lastPaidKop: null })],
    });
    expect(fresh.verdict.kind).toBe("fresh");
    expect(fresh.tiles.lastPaid).toBeNull();
    expect(fresh.limit).toMatchObject({ kind: "hint", without: null, withDown: null });

    expect(
      buyerView({ today: TODAY, letter: "V", history: [], contracts: [contract()] }).limit,
    ).toEqual({
      kind: "none",
    });

    const two = buyerView({
      today: TODAY,
      letter: "A",
      history: [],
      contracts: [
        contract({ id: "a", dueNowKop: k(5_000), todayKop: k(3_000), remainingKop: k(10_000) }),
        contract({ id: "b", dueNowKop: k(1_000), remainingKop: k(20_000) }),
      ],
    });
    expect(two.tiles.owes).toEqual({ kop: k(30_000), count: 2 });
    expect(two.now).toMatchObject({
      kop: k(6_000),
      todayKop: k(3_000),
      graceKop: k(3_000),
      part: null,
      withNext: null,
    });
    expect(two.now.payers.map((p) => p.id)).toEqual(["a", "b"]);
  });
});

describe("ревью bbaf856", () => {
  it("возвращённый договор с опозданиями — не «новый покупатель»; его платежи — во «вовремя»", () => {
    const v = buyerView({
      today: TODAY,
      letter: "B",
      history: [
        { dueDate: "2026-08-01", lateDays: 5, settled: true },
        { dueDate: "2026-09-01", lateDays: 7, settled: true },
      ],
      contracts: [
        contract({ status: "returned", remainingKop: 0, after: null, onTime: { kept: 0, due: 2 } }),
      ],
    });
    expect(v.verdict.kind).toBe("withDown");
    expect(v.tiles.onTime).toEqual({ kept: 0, due: 2 });
    expect(v.tiles.lastPaid?.on).toBe("2026-10-09");
  });

  it("ответ «со взносом» — подсказка без взноса не советует, даже при чистом закрытом", () => {
    const v = buyerView({
      today: TODAY,
      letter: "B",
      history: [{ dueDate: "2026-11-01", lateDays: 3, settled: true }],
      contracts: [
        closedOk("old", 32_000, "Холодильник", 6),
        contract({ onTime: { kept: 1, due: 2 } }),
      ],
    });
    expect(v.verdict.kind).toBe("withDown");
    expect(v.limit).toMatchObject({ without: null, withDown: { kop: k(64_000) } });
  });
});
