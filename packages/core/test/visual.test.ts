// Картинки (цикл 10): точки графика, полоса оплаты, мини-график — чистые
// функции. Деньги на картинке и в цифрах совпадают со сверкой цикла 9
// (Р-14…Р-16): «оплачено» — только деньгами, без прощённого; отменённый договор
// не «должен»; оплачено + списано + осталось = сумма графика.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  DOT_TONE,
  dayProgress,
  downPaid,
  monthlyKop,
  nextDueRow,
  paymentDots,
  paymentProgress,
  paymentRibbon,
  type ScheduleRowInput,
  sparkline,
} from "../src/index";

const row = (over: Partial<ScheduleRowInput>): ScheduleRowInput => ({
  seq: 1,
  dueDate: "2026-10-05",
  amountKop: 600_000,
  paidKop: 0,
  waivedKop: 0,
  status: "upcoming",
  lateDays: null,
  moved: false,
  ...over,
});

describe("точки графика", () => {
  it("оплачен вовремя ✓, с опозданием, частично, просрочен, сейчас, впереди, прощён, перенесён", () => {
    const dots = paymentDots(
      [
        row({ seq: 1, status: "paid", paidKop: 600_000, lateDays: 0 }),
        row({ seq: 2, status: "paid", paidKop: 600_000, lateDays: 5 }),
        row({ seq: 3, status: "overdue", paidKop: 300_000, lateDays: 12 }),
        row({ seq: 4, status: "due" }),
        row({ seq: 5, status: "upcoming", paidKop: 100_000 }),
        row({ seq: 6, status: "upcoming", moved: true }),
        row({ seq: 7, status: "paid", waivedKop: 600_000 }),
      ],
      "active",
    );
    expect(dots.map((d) => d.kind)).toEqual([
      "paid",
      "paidLate",
      "overdue",
      "today",
      "partial",
      "upcoming",
      "forgiven",
    ]);
    expect(dots[5]?.moved).toBe(true);
    expect(dots.map((d) => d.tone)).toEqual([
      "good",
      "warning",
      "danger",
      "pending",
      "warning",
      "neutral",
      "neutral",
    ]);
  });

  it("тона точек — те же, что у букв: вовремя = А, с опозданием = Б, просрочен = В", () => {
    expect(DOT_TONE.paid).toBe("good");
    expect(DOT_TONE.paidLate).toBe("warning");
    expect(DOT_TONE.overdue).toBe("danger");
  });

  it("отменённый и возвращённый: неоплаченное — «отменён», оплаченное остаётся ✓", () => {
    const rows = [
      row({ seq: 1, status: "paid", paidKop: 600_000, lateDays: 0 }),
      row({ seq: 2, status: "overdue", lateDays: 9 }),
      row({ seq: 3 }),
    ];
    for (const state of ["cancelled", "returned"] as const) {
      expect(paymentDots(rows, state).map((d) => d.kind)).toEqual([
        "paid",
        "cancelled",
        "cancelled",
      ]);
    }
  });

  it("у каждой точки — подпись для диктора с датой, суммой и статусом", () => {
    const [d] = paymentDots([row({ status: "overdue", lateDays: 3 })], "active");
    expect(d?.label.replace(/\u00a0/g, " ")).toBe("5 октября 2026 г. — 6 000 ₽, просрочен");
  });
});

describe("полоса оплаты", () => {
  it("«Оплачено 1 из 3 платежей · 10 000 из 22 000 ₽», доля — деньгами", () => {
    const p = paymentProgress(
      [
        row({ seq: 1, amountKop: 600_000, paidKop: 600_000, status: "paid" }),
        row({ seq: 2, amountKop: 800_000, paidKop: 400_000, status: "overdue" }),
        row({ seq: 3, amountKop: 800_000 }),
      ],
      "active",
    );
    expect(p).toMatchObject({ settledCount: 1, count: 3, paidKop: 1_000_000, dueKop: 2_200_000 });
    expect(p.fraction).toBeCloseTo(1_000_000 / 2_200_000, 6);
    expect(p.countText).toBe("Оплачено 1 из 3 платежей");
    expect(p.moneyText.replace(/\u00a0/g, " ")).toBe("10 000 ₽ из 22 000 ₽");
  });

  it("прощённое не входит в «оплачено» (Р-14), но и платить его не нужно", () => {
    const p = paymentProgress(
      [
        row({ seq: 1, paidKop: 600_000, status: "paid" }),
        row({ seq: 2, waivedKop: 600_000, status: "paid" }),
      ],
      "completed",
    );
    expect(p.paidKop).toBe(600_000);
    expect(p.dueKop).toBe(600_000);
    expect(p.fraction).toBe(1);
    expect(p.countText).toBe("Оплачено полностью");
  });

  it("отменённый договор не «должен» (Р-15): полоса — подпись отмены, без «осталось»", () => {
    const p = paymentProgress([row({ status: "overdue", lateDays: 5 })], "cancelled");
    expect(p.countText).toBe("Договор отменён — платить не нужно");
    expect(p.dueKop).toBe(p.paidKop);
  });

  it("свойство: оплачено + списано + осталось = сумма графика; доля от 0 до 1", () => {
    const rowArb = fc
      .record({
        amountKop: fc.integer({ min: 1, max: 10_000_000 }),
        paidShare: fc.double({ min: 0, max: 1, noNaN: true }),
        waivedShare: fc.double({ min: 0, max: 1, noNaN: true }),
      })
      .map(({ amountKop, paidShare, waivedShare }) => {
        const paidKop = Math.floor(amountKop * paidShare);
        const waivedKop = Math.floor((amountKop - paidKop) * waivedShare);
        return row({
          amountKop,
          paidKop,
          waivedKop,
          status: paidKop + waivedKop >= amountKop ? "paid" : "upcoming",
        });
      });
    fc.assert(
      fc.property(fc.array(rowArb, { minLength: 1, maxLength: 24 }), (rows) => {
        const p = paymentProgress(rows, "active");
        const total = rows.reduce((s, r) => s + r.amountKop, 0);
        const waived = rows.reduce((s, r) => s + r.waivedKop, 0);
        const open = rows.reduce((s, r) => s + (r.amountKop - r.paidKop - r.waivedKop), 0);
        expect(p.paidKop + waived + open).toBe(total);
        expect(p.dueKop).toBe(total - waived);
        expect(p.fraction).toBeGreaterThanOrEqual(0);
        expect(p.fraction).toBeLessThanOrEqual(1);
      }),
    );
  });
});

describe("«Сегодня» и мини-график", () => {
  it("пришло из ждали: доля и подписи; ничего не ждали — не 0 из 0", () => {
    expect(dayProgress(300_000, 1_200_000)).toMatchObject({ fraction: 0.25, state: "partial" });
    expect(dayProgress(1_500_000, 1_200_000)).toMatchObject({ fraction: 1, state: "all" });
    expect(dayProgress(0, 0)).toMatchObject({ state: "none" });
  });

  it("мини-график: точки в рамке, высота по максимуму; пустой ряд — признак «пусто»", () => {
    const s = sparkline([0, 100, 50, 100], 100, 20);
    expect(s.points[0]).toEqual([0, 20]);
    expect(s.points[1]).toEqual([100 / 3, 0]);
    expect(s.empty).toBe(false);
    expect(s.total).toBe(250);
    expect(s.max).toBe(100);
    expect(sparkline([0, 0, 0], 100, 20).empty).toBe(true);
  });
});

describe("подпись ленты для диктора", () => {
  it("«Платежей 3: оплачено 1, просрочено 1, впереди 1»; одна точка в мини-графике — без деления на 0", async () => {
    const { dotsSummary } = await import("../src/index");
    const dots = paymentDots(
      [
        row({ seq: 1, status: "paid", paidKop: 600_000, lateDays: 0 }),
        row({ seq: 2, status: "overdue", lateDays: 4 }),
        row({ seq: 3 }),
      ],
      "active",
    );
    expect(dotsSummary(dots)).toBe("Платежей 3: оплачено 1, просрочено 1, впереди 1");
    // Оплачен, а дни опоздания база не знает (старые данные) — «оплачен», не «с опозданием».
    expect(
      paymentDots([row({ status: "paid", paidKop: 600_000, lateDays: null })], "active")[0]?.kind,
    ).toBe("paid");
    expect(sparkline([5], 100, 20).points).toEqual([[0, 0]]);
    expect(dayProgress(100, 0)).toMatchObject({ fraction: 1, state: "none" });
    expect(paymentProgress([], "active").fraction).toBe(1);
    expect(paymentProgress([row({ status: "overdue" })], "returned").countText).toBe(
      "Возврат — график закрыт",
    );
  });
});

describe("история платежей клиента", () => {
  it("вовремя, с опозданием, просрочен — и подпись для диктора", async () => {
    const { historyDots } = await import("../src/index");
    const h = historyDots([
      { dueDate: "2026-08-05", lateDays: 0, settled: true },
      { dueDate: "2026-09-05", lateDays: 4, settled: true },
      { dueDate: "2026-10-05", lateDays: 20, settled: false },
    ]);
    expect(h.dots.map((d) => d.tone)).toEqual(["good", "warning", "danger"]);
    expect(h.label).toBe("Вовремя 1, с опозданием 1, просрочено 1");
    expect(historyDots([]).label).toBe("Наступивших платежей ещё не было");
  });
});

describe("downPaid — принятый первый взнос (D-103)", () => {
  const p = (status: string, kind: string, paidOn: string, amountKop: number) => ({
    status,
    kind,
    paidOn,
    amountKop,
  });
  it("сумма подтверждённых взносов и самый ранний день; отменённые и обычные не считаются", () => {
    expect(
      downPaid([
        p("confirmed", "down_payment", "2026-11-12", 500_000),
        p("confirmed", "down_payment", "2026-11-10", 249_900),
        p("reversed", "down_payment", "2026-11-09", 100_000),
        p("confirmed", "regular", "2026-11-08", 1_260_000),
      ]),
    ).toEqual({ paidOn: "2026-11-10", amountKop: 749_900 });
  });
  it("взноса не было — null", () => {
    expect(downPaid([p("confirmed", "regular", "2026-11-08", 1_260_000)])).toBeNull();
  });
});

describe("платёж в месяц (12.11.2026)", () => {
  it("в месяц — сумма, что чаще в графике; при равенстве — раньшая; пусто — null", () => {
    expect(
      monthlyKop([{ amountKop: 1_260_000 }, { amountKop: 1_260_000 }, { amountKop: 1_259_000 }]),
    ).toBe(1_260_000);
    expect(monthlyKop([{ amountKop: 700 }, { amountKop: 690 }])).toBe(700);
    expect(monthlyKop([])).toBeNull();
  });
});

describe("лента месяцев героя (12.11.2026)", () => {
  const r = (
    dueDate: string,
    paidKop = 0,
    waivedKop = 0,
    amountKop = 1000,
    status = "upcoming",
  ) => ({
    dueDate,
    amountKop,
    paidKop,
    waivedKop,
    status,
  });

  it("взнос, оплачен, просрочен, следующий, частично, впереди — с подписями месяцев", () => {
    const parts = paymentRibbon(
      [
        r("2026-10-05", 1000),
        r("2026-11-05", 400, 0, 1000, "overdue"),
        r("2026-12-05", 0, 250),
        r("2027-01-05", 500),
        r("2027-02-05"),
        r("2027-03-05", 0, 0, 0),
      ],
      { paidOn: "2026-09-20", amountKop: 3000 },
    );
    expect(parts.map((p) => p.kind)).toEqual([
      "down",
      "paid",
      "overdue",
      "next",
      "partial",
      "future",
      "paid",
    ]);
    expect(parts.map((p) => p.label)).toEqual([
      "взнос",
      "окт.",
      "нояб.",
      "дек.",
      "янв.",
      "февр.",
      "март",
    ]);
    expect(parts[2]?.fraction).toBe(0.4);
    expect(parts[3]?.fraction).toBe(0.25);
  });

  it("без взноса; частей больше восьми — подписи у следующего и последнего", () => {
    const rows = Array.from({ length: 10 }, (_, i) =>
      r(`2027-${String(i + 1).padStart(2, "0")}-10`, i < 2 ? 1000 : 0),
    );
    const parts = paymentRibbon(rows, { paidOn: "2026-12-01", amountKop: 0 });
    expect(parts).toHaveLength(10);
    expect(parts.filter((p) => p.label !== null).map((p) => p.label)).toEqual(["март", "окт."]);
    expect(paymentRibbon(rows, null)[2]?.kind).toBe("next");
  });

  it("льготные дни: срок прошёл, база ещё не считает просрочкой — строка следующая, не красная", () => {
    const rows = [r("2026-11-05", 0, 0, 1000, "due"), r("2026-12-05")];
    expect(paymentRibbon(rows, null).map((p) => p.kind)).toEqual(["next", "future"]);
    expect(nextDueRow(rows)?.dueDate).toBe("2026-11-05");
    expect(nextDueRow([r("2026-11-05", 1000)])).toBeNull();
  });
});
