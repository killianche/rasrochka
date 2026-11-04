import { describe, expect, it } from "vitest";
import {
  draftFromDto,
  formatCoef,
  formatPer100,
  GENERAL,
  PRESET,
  parseCoef,
  parsePer100,
  parseRubles,
  previewOptions,
  serverErrors,
  toBody,
  validateDraft,
} from "./tariff-form";

describe("числа в словах магазина", () => {
  it("«₽ с каждых 100 ₽» ↔ базисные пункты", () => {
    expect(parsePer100("18")).toBe(1800);
    expect(parsePer100("18,01")).toBe(1801);
    expect(parsePer100(" 18.5 ")).toBe(1850);
    expect(parsePer100("18,015")).toBeNull();
    expect(parsePer100("восемь")).toBeNull();
    expect(formatPer100(1800)).toBe("18");
    expect(formatPer100(1801)).toBe("18,01");
    expect(formatPer100(1850)).toBe("18,5");
  });

  it("коэффициент ×1,18 ↔ базисные пункты; меньше 1 — не наценка", () => {
    expect(parseCoef("1,18")).toBe(1800);
    expect(parseCoef("1,1801")).toBe(1801);
    expect(parseCoef("0,9")).toBeNull();
    expect(formatCoef(1801)).toBe("1,1801");
    expect(formatCoef(1800)).toBe("1,18");
    expect(formatCoef(0)).toBe("1");
  });

  it("рубли с пробелами → копейки", () => {
    expect(parseRubles("45 990")).toBe(4_599_000);
    expect(parseRubles("45 990")).toBe(4_599_000);
    expect(parseRubles("45 990,50")).toBeNull();
    expect(parseRubles("")).toBeNull();
  });
});

describe("готовые «Основные условия»", () => {
  it("сразу верны и дают полное тело для API", () => {
    const { body, errors } = validateDraft(PRESET);
    expect(errors).toEqual({});
    expect(body).toEqual({
      name: "Основные условия",
      description: null,
      terms: [3, 6, 10, 12],
      markup: { mode: "table", table: { "3": 1000, "6": 1800, "10": 2600, "12": 3000 } },
      markupBase: "financed",
      minMarkupKop: 0,
      priceMinKop: 100_000,
      priceMaxKop: 100_000_000,
      downMinBp: 2000,
      downMaxBp: 8000,
      allowZeroDown: false,
      paymentRoundKop: 5000,
      equalPayments: false,
      graceDays: 3,
      allocationOrder: "fifo",
      guarantorsRequired: 0,
      isActive: true,
      appliesTo: "all",
    });
  });

  it("пример: 45 990 ₽, взнос 10 000 — на 6 мес 7 100 × 5 + 6 968 (эталон 04 §4.5)", () => {
    const options = previewOptions(PRESET, { priceKop: 4_599_000n, downKop: 1_000_000n });
    const six = options?.find((o) => o.termMonths === 6);
    expect(six?.ok && [six.quote.regular, six.quote.last, six.quote.markup]).toEqual([
      710_000n,
      696_800n,
      647_800n,
    ]);
  });
});

describe("ошибки у полей", () => {
  it("пустая наценка срока и пустое название — у своих полей", () => {
    const { body, errors } = validateDraft({
      ...PRESET,
      name: " ",
      table: { ...PRESET.table, 6: "" },
    });
    expect(body).toBeNull();
    expect(errors).toEqual({
      "markup.6": "Укажите наценку",
      name: "Назовите условия — клиент увидит это название",
    });
  });

  it("правила тарифа — от ядра, с понятным текстом", () => {
    const { errors } = validateDraft({ ...PRESET, downMin: "90", downMax: "80" });
    expect(errors.downMin).toMatch(/Первый взнос/);
    expect(validateDraft({ ...PRESET, terms: [] }).errors.terms).toBe("Добавьте хотя бы один срок");
  });

  it("ошибки правил (tariff.invalid) — текстом ядра у своих полей", () => {
    expect(
      serverErrors(
        [
          { field: "body.priceMaxKop", message: "Цена «до» — не меньше цены «от»" },
          { field: "body.markup", message: "Укажите наценку для срока: 12 мес." },
          { field: "body.downMinBp", message: "Первый взнос" },
        ],
        "tariff.invalid",
      ),
    ).toEqual({
      priceMax: "Цена «до» — не меньше цены «от»",
      markup: "Укажите наценку для срока: 12 мес.",
      downMin: "Первый взнос",
    });
    expect(serverErrors(undefined)).toEqual({});
  });

  it("отказ формы (zod, по-английски) — свой понятный текст; чужое поле — общей ошибкой", () => {
    expect(
      serverErrors(
        [
          { field: "body.name", message: "Invalid input" },
          { field: "body.markup.table.3", message: "Too big" },
          { field: "body.graceDays", message: "Too big" },
        ],
        "request.invalid",
      ),
    ).toEqual({
      name: "Название — до 60 букв и цифр, без служебных символов",
      markup: "Проверьте наценку",
      [GENERAL]: "Не удалось сохранить условия. Проверьте их и повторите",
    });
  });

  it("коэффициент меньше 1 и невидимые символы в названии", () => {
    const coef = validateDraft({
      ...PRESET,
      tableInput: "coef",
      table: { ...PRESET.table, 3: "0,9" },
    });
    expect(coef.errors["markup.3"]).toBe("Коэффициент — не меньше 1, например 1,18");
    // Мягкий перенос из Word (U+00AD) не виден — тихо убираем, а не ругаемся.
    expect(toBody({ ...PRESET, name: "Основ\u00adные" }).body?.name).toBe("Основные");
  });
});

describe("черновик ↔ ответ API", () => {
  const dto = {
    ...(toBody(PRESET).body as NonNullable<ReturnType<typeof toBody>["body"]>),
    id: "0190a000-0000-7000-8000-0000000000d1",
    sort: 1,
    productCount: 0,
    updatedAt: "2026-11-03T10:00:00.000Z",
  };

  it("каждая форма наценки переживает круг без потерь", () => {
    const markups = [
      { mode: "table" as const, table: { "3": 1801, "6": 2400 } },
      { mode: "per_month" as const, perMonthBp: 350 },
      { mode: "linear" as const, baseBp: 900, perMonthBp: 300 },
      {
        mode: "price_ranges" as const,
        ranges: [
          { fromKop: 100_000, toKop: 2_000_000, amountsKop: { "3": 200_000, "6": 300_000 } },
          {
            fromKop: 2_000_100,
            toKop: 100_000_000,
            amountsKop: { "3": 300_000, "6": 500_000 },
          },
        ],
      },
    ];
    for (const markup of markups) {
      const back = toBody(draftFromDto({ ...dto, terms: [3, 6], markup })).body;
      expect(back?.markup).toEqual(markup);
    }
  });
});
