// Картинки второй очереди (цикл 11): столбики прогноза, полоса возраста долга,
// сравнение с прошлым периодом, плитка с мини-графиком. Сумма на картинке =
// сумма в цифрах — свойства на случайных данных.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  agingBar,
  barList,
  bars,
  periodChange,
  sparkline,
  sparklinePair,
  statTile,
} from "../src/index";

const kop = fc.integer({ min: 0, max: 50_000_000_00 });

describe("столбики", () => {
  it("высота — доля от самого большого; нулевой период — пустой столбик, не «0 ₽»", () => {
    const b = bars([
      { key: "w1", amountKop: 400_000, count: 2 },
      { key: "w2", amountKop: 0, count: 0 },
      { key: "w3", amountKop: 100_000, count: 1 },
    ]);
    expect(b.bars.map((x) => x.fraction)).toEqual([1, 0, 0.25]);
    expect(b.bars.map((x) => x.empty)).toEqual([false, true, false]);
    expect(b).toMatchObject({ totalKop: 500_000, maxKop: 400_000, empty: false });
  });

  it("все периоды пустые — признак «пусто», без деления на ноль", () => {
    const b = bars([{ key: "w1", amountKop: 0, count: 0 }]);
    expect(b.empty).toBe(true);
    expect(b.bars[0]?.fraction).toBe(0);
    expect(bars([]).empty).toBe(true);
  });

  it("крошечный ненулевой столбик виден (не меньше minFraction), но не пустой", () => {
    const b = bars(
      [
        { key: "a", amountKop: 1_000_000_00, count: 1 },
        { key: "b", amountKop: 100, count: 1 },
      ],
      { minFraction: 0.04 },
    );
    expect(b.bars[1]).toMatchObject({ fraction: 0.04, empty: false });
  });

  it("свойство: сумма столбиков = сумма периодов; доли 0…1; максимум = 1", () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ amountKop: kop, count: fc.nat(500) }), { maxLength: 12 }),
        (rows) => {
          const b = bars(rows.map((r, i) => ({ key: String(i), ...r })));
          expect(b.totalKop).toBe(rows.reduce((s, r) => s + r.amountKop, 0));
          expect(b.bars.reduce((s, x) => s + x.amountKop, 0)).toBe(b.totalKop);
          expect(b.bars.reduce((s, x) => s + x.count, 0)).toBe(
            rows.reduce((s, r) => s + r.count, 0),
          );
          for (const x of b.bars) expect(x.fraction).toBeGreaterThanOrEqual(0);
          for (const x of b.bars) expect(x.fraction).toBeLessThanOrEqual(1);
          if (!b.empty) expect(Math.max(...b.bars.map((x) => x.fraction))).toBe(1);
        },
      ),
    );
  });

  it("полоски «кто сколько принял»: длина — доля от лучшего, порядок сохраняется", () => {
    expect(
      barList([
        { key: "a", amountKop: 300 },
        { key: "b", amountKop: 600 },
      ]).map((r) => r.fraction),
    ).toEqual([0.5, 1]);
  });
});

describe("возраст долга одной полосой", () => {
  const buckets = [
    { fromDays: 1, toDays: 7, amountKop: 0, contracts: 0 },
    { fromDays: 8, toDays: 30, amountKop: 990_000, contracts: 2 },
    { fromDays: 31, toDays: 90, amountKop: 1_500_000, contracts: 1 },
    { fromDays: 91, toDays: null, amountKop: 0, contracts: 0 },
  ];

  it("пустые части не показываются; ступень цвета — по месту группы, а не по номеру в полосе", () => {
    const a = agingBar(buckets);
    expect(a.segments.map((s) => [s.fromDays, s.level])).toEqual([
      [8, 1],
      [31, 2],
    ]);
    expect(a.totalKop).toBe(2_490_000);
    expect(a.segments.reduce((s, x) => s + x.fraction, 0)).toBeCloseTo(1, 10);
  });

  it("просрочки нет — пусто, без частей", () => {
    const a = agingBar(buckets.map((b) => ({ ...b, amountKop: 0, contracts: 0 })));
    expect(a).toMatchObject({ empty: true, segments: [], totalKop: 0 });
  });

  it("свойство: сумма частей = вся просрочка, доли в сумме 1", () => {
    fc.assert(
      fc.property(fc.array(kop, { minLength: 4, maxLength: 4 }), (amounts) => {
        const a = agingBar(buckets.map((b, i) => ({ ...b, amountKop: amounts[i] ?? 0 })));
        const total = amounts.reduce((s, v) => s + v, 0);
        expect(a.totalKop).toBe(total);
        expect(a.segments.reduce((s, x) => s + x.amountKop, 0)).toBe(total);
        if (total > 0) expect(a.segments.reduce((s, x) => s + x.fraction, 0)).toBeCloseTo(1, 9);
      }),
    );
  });
});

describe("сравнение с прошлым периодом", () => {
  it("рост и падение — целая доля от прошлого, округление к ближайшему", () => {
    expect(periodChange(112_000, 100_000)).toEqual({ kind: "up", share: 12 });
    expect(periodChange(66_600, 100_000)).toEqual({ kind: "down", share: 33 });
    expect(periodChange(100_400, 100_000)).toEqual({ kind: "same", share: 0 });
  });

  it("в прошлом периоде ничего — не «+∞», а «new»; оба пустые — «none»", () => {
    expect(periodChange(5, 0)).toEqual({ kind: "new", share: null });
    expect(periodChange(0, 0)).toEqual({ kind: "none", share: null });
    expect(periodChange(0, 300)).toEqual({ kind: "down", share: 100 });
  });

  it("мини-график с прошлым периодом: общая высота, прошлый — своей линией", () => {
    const p = sparklinePair([0, 50, 100], [200, 0, 0], 100, 20);
    expect(p.current.max).toBe(200);
    expect(p.current.points.at(-1)).toEqual([100, 10]);
    expect(p.previous?.points[0]).toEqual([0, 0]);
    expect(sparklinePair([1, 2], [0, 0], 10, 10).previous).toBeNull();
  });

  it("одиночный мини-график по-прежнему мерит по своему максимуму", () => {
    expect(sparkline([0, 10], 10, 10).points).toEqual([
      [0, 10],
      [10, 0],
    ]);
  });
});

describe("плитка с мини-графиком", () => {
  it("число — последний период, изменение — к предыдущему, график — весь ряд", () => {
    const tile = statTile([10, 20, 30, 40, 55], 100, 20);
    expect(tile).toMatchObject({ value: 55, previous: 40, change: { kind: "up", share: 38 } });
    expect(tile.spark.points).toHaveLength(5);
    expect(tile.enoughData).toBe(true);
  });

  it("мало данных (меньше двух периодов с движением) — текст вместо графика из нулей", () => {
    expect(statTile([0, 0, 0, 0], 100, 20).enoughData).toBe(false);
    expect(statTile([0, 0, 0, 7], 100, 20).enoughData).toBe(false);
    expect(statTile([], 100, 20)).toMatchObject({ value: 0, previous: null, enoughData: false });
  });
});

describe("короткая сумма над столбиком", () => {
  const N = " ";
  it("рубли, тысячи, миллионы — с округлением к ближайшему", async () => {
    const { formatRubCompact } = await import("../src/index");
    expect(formatRubCompact(999_049n)).toBe(`9${N}990${N}₽`);
    expect(formatRubCompact(999_950n)).toBe(`10${N}тыс${N}₽`);
    expect(formatRubCompact(12_749_900n)).toBe(`127${N}тыс${N}₽`);
    expect(formatRubCompact(12_750_000n)).toBe(`128${N}тыс${N}₽`);
    expect(formatRubCompact(99_950_000n)).toBe(`1${N}млн${N}₽`);
    expect(formatRubCompact(123_456_789n)).toBe(`1,2${N}млн${N}₽`);
    expect(formatRubCompact(0n)).toBe(`0${N}₽`);
    expect(formatRubCompact(-12_750_000n)).toBe(`−128${N}тыс${N}₽`);
  });
});
