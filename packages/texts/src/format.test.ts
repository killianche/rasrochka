import { describe, expect, it } from "vitest";
import {
  count,
  formatDate,
  formatDateNear,
  formatDateTime,
  formatDayMonth,
  formatPhoneE164,
  formatPhoneTyped,
  formatTime,
  formatWeekdayDay,
  list,
  plural,
} from "./format";

describe("склонение", () => {
  it("совпадает с Intl.PluralRules('ru') на 0…2000", () => {
    const rules = new Intl.PluralRules("ru");
    const pick = { one: "one", few: "few", many: "many" } as Record<string, string>;
    for (let n = 0; n <= 2000; n++) {
      expect(plural(n, "one", "few", "many")).toBe(pick[rules.select(n)]);
    }
  });
  it("числа с разрядами и bigint", () => {
    expect(count(10000, "строка", "строки", "строк")).toBe("10 000 строк");
    expect(plural(21n, "рубль", "рубля", "рублей")).toBe("рубль");
  });
});

it("список и телефон", () => {
  expect(list(["владельцу", "продавцу"])).toBe("владельцу и продавцу");
  expect(list(["а", "б", "в"])).toBe("а, б и в");
  expect(formatPhoneE164("+79281112233")).toBe("+7 (928) 111-22-33");
});

it("дата без времени — тот же календарный день в любом поясе", () => {
  expect(formatDate("1990-05-01")).toBe("1 мая 1990 г.");
});

describe("даты — по бизнес-поясу, не по поясу компьютера (цикл 6, К-2)", () => {
  it("момент 21:08 UTC — 5 ноября 00:08 по бизнес-поясу", () => {
    expect(formatDateTime("2026-11-04T21:08:00Z")).toBe("5 ноября в 00:08");
    expect(formatTime("2026-11-04T21:08:00Z")).toBe("00:08");
    expect(formatDate("2026-11-04T21:08:00Z")).toBe("5 ноября 2026 г.");
    expect(formatDayMonth(new Date("2026-11-04T20:30:00Z"))).toBe("4 ноября");
  });

  it("календарный день — тот же в любом поясе", () => {
    expect(formatDate("2028-02-29")).toBe("29 февраля 2028 г.");
    expect(formatDayMonth("2026-12-31")).toBe("31 декабря");
    expect(formatDateNear("2026-11-29", "2026")).toBe("29\u00a0ноября");
    expect(formatDateNear("2027-01-27", "2026")).toBe("27\u00a0января 2027\u00a0г.");
    expect(formatWeekdayDay("2026-11-02")).toBe("понедельник, 2 ноября");
  });
});

describe("номер, как его ввели", () => {
  it("любые записи → «+7 (999) 060-11-22»; непонятное — как есть", () => {
    for (const raw of ["9990601122", "89990601122", "+7 999 060-11-22", "7(999)0601122"]) {
      expect(formatPhoneTyped(raw)).toBe("+7 (999) 060-11-22");
    }
    expect(formatPhoneTyped("12345")).toBe("12345");
  });
});
