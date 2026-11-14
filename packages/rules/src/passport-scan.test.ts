import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  mergePassportScans,
  PASSPORT_SCAN,
  type PassportScan,
  parsePassportText,
} from "./passport-scan";

// Разбор текста распознавания (D-136). Строгость важнее полноты: лучше пустое
// поле, чем неверное, которое продавец не заметит.

const TODAY = "2026-11-14";
const parse = (text: string) => parsePassportText(text, TODAY);

/** То, что tesseract.js (rus best_int) выдал на синтетическом образце 14.11.2026. */
const SAMPLE_OCR = `РОССИЙСКАЯ ФЕДЕРАЦИЯ
Паспорт выдан
ОТДЕЛОМ УФМС РОССИИ ПО РЕСПУБЛИКЕ
ИНГУШЕТИЯ В Г. НАЗРАНЬ ых
Дата выдачи 21.05.2011 Код подразделения 060-002 |
-
Личная подпись
>
[+]
№
А]
©
-
Фамиляя КАРТОЕВ
имя АДАМ
Отчество МАГОМЕДОВИЧ №
Пол МУЖ. Дата рождения 07.04.1991 о
Место рождения >
С. ЭКАЖЕВО НАЗРАНОВСКОГО Р-НА <
РЕСП. ИНГУШЕТИЯ >
ОБРАЗЕЦ - СИНТЕТИКА - НЕ ДОКУМЕНТ`;

/** Тот же образец, повёрнутый на −90°: читается только номер на кромке. */
const SAMPLE_ROTATED = `26 11 482731 26 11 482731
Ы |= [е/// 75 са`;

const SAMPLE_FIELDS: PassportScan = {
  lastName: "Картоев",
  firstName: "Адам",
  middleName: "Магомедович",
  birthDate: "1991-04-07",
  series: "2611",
  number: "482731",
  issuedBy: "ОТДЕЛОМ УФМС РОССИИ ПО РЕСПУБЛИКЕ ИНГУШЕТИЯ В Г. НАЗРАНЬ",
  issuedAt: "2011-05-21",
  divisionCode: "060-002",
};

describe("parsePassportText: примеры", () => {
  it("образец: всё, кроме номера на кромке", () => {
    const { series, number, ...rest } = SAMPLE_FIELDS;
    expect(parse(SAMPLE_OCR)).toEqual(rest);
  });

  it("повёрнутый проход: серия и номер", () => {
    expect(parse(SAMPLE_ROTATED)).toEqual({ series: "2611", number: "482731" });
  });

  it("слияние проходов даёт все девять полей", () => {
    expect(mergePassportScans([parse(SAMPLE_OCR), parse(SAMPLE_ROTATED)])).toEqual(SAMPLE_FIELDS);
  });

  it("значение на следующей строке после ярлыка", () => {
    const text = "Фамилия\nДОЛГИЕВА\nИмя\nМАРЕТ\nОтчество\nИСАЕВНА\nДата рождения\n02.11.1985";
    expect(parse(text)).toEqual({
      lastName: "Долгиева",
      firstName: "Марет",
      middleName: "Исаевна",
      birthDate: "1985-11-02",
    });
  });

  it("латиница-двойник в значении → кириллица, двойная фамилия", () => {
    expect(parse("Фамилия AБДУЛ-KEPИMOB\nИмя TИMУP")).toEqual({
      lastName: "Абдул-Керимов",
      firstName: "Тимур",
    });
  });

  it("цифры-двойники в номере и дате: О→0, З→3, I→1, б→6", () => {
    expect(parse("26 I1 48Z7З1")).toEqual({});
    expect(parse("26 I1 48О7З1")).toEqual({ series: "2611", number: "480731" });
    expect(parse("Дата выдачи 2I.О5.2О1I")).toEqual({ issuedAt: "2011-05-21" });
    expect(parse("Код подразделения 0б0-002")).toEqual({ divisionCode: "060-002" });
  });

  it("разделители даты: точка, запятая, пробел; № между серией и номером", () => {
    expect(parse("Дата рождения 07,04,1991")).toEqual({ birthDate: "1991-04-07" });
    expect(parse("Дата рождения 07 04 1991")).toEqual({ birthDate: "1991-04-07" });
    expect(parse("2611 № 482731")).toEqual({ series: "2611", number: "482731" });
  });

  it("код подразделения без дефиса — только рядом с ярлыком", () => {
    expect(parse("Код подразделения 060002")).toEqual({ divisionCode: "060-002" });
    expect(parse("Что-то 060002")).toEqual({});
  });

  it("даты без ярлыков: две — старшая рождение, младшая выдача", () => {
    expect(parse("07.04.1991\n21.05.2011")).toEqual({
      birthDate: "1991-04-07",
      issuedAt: "2011-05-21",
    });
    // Одна дата без ярлыка — непонятно чья, не заполняем.
    expect(parse("07.04.1991")).toEqual({});
  });

  it("без ярлыков ФИО — по отчеству и двум строкам над ним", () => {
    expect(parse("КАРТОЕВ\nАДАМ\nМАГОМЕДОВИЧ")).toEqual({
      lastName: "Картоев",
      firstName: "Адам",
      middleName: "Магомедович",
    });
  });

  it("строго: невозможные даты, будущее, выдача раньше 14 лет", () => {
    expect(parse("Дата рождения 31.02.1991")).toEqual({});
    expect(parse("Дата рождения 07.04.2030")).toEqual({});
    expect(parse("Дата рождения 07.04.2020")).toEqual({}); // моложе 14
    expect(parse("Дата выдачи 21.05.1995")).toEqual({}); // до паспортов образца 1997
    // Выдан в 10 лет — одна из дат прочитана неверно, какая — неизвестно: обе пустые.
    expect(parse("Дата рождения 07.04.2000\nДата выдачи 21.05.2010")).toEqual({});
  });

  it("строго: серия с невозможным годом бланка, код с регионом 00", () => {
    expect(parse("26 50 482731")).toEqual({});
    expect(parse("Код подразделения 000-123")).toEqual({});
  });

  it("строго: два разных номера в тексте — не выбираем", () => {
    expect(parse("26 11 482731\n26 11 482737")).toEqual({});
    expect(parse("Дата выдачи 21.05.2011\nДата выдачи 22.05.2011")).toEqual({});
  });

  it("строго: имя с цифрами или строчными — не имя", () => {
    expect(parse("Фамилия КАРТ0ЕВ\nИмя адам")).toEqual({});
  });

  it("кем выдан: до даты, без строчного мусора", () => {
    const text = "Паспорт выдан МВД ПО\nРЕСПУБЛИКЕ ИНГУШЕТИЯ ых\n21.05.2011";
    expect(parse(text).issuedBy).toBe("МВД ПО РЕСПУБЛИКЕ ИНГУШЕТИЯ");
  });

  // Регрессии ревью 14.11.2026: каждое — неверное значение в поле до правки.
  it("ярлыки столбиком, значения ниже: строка ниже — не значение ярлыка", () => {
    expect(parse("Фамилия\nИмя\nОтчество\nИВАНОВ\nИВАН\nИВАНОВИЧ")).toEqual({
      lastName: "Иванов",
      firstName: "Иван",
      middleName: "Иванович",
    });
  });

  it("та же дата без ярлыка — не вторая дата", () => {
    expect(parse("Дата выдачи 01.02.2005\n01.02.2005")).toEqual({ issuedAt: "2005-02-01" });
  });

  it("фамилия и имя — одно слово: шумный хвост не берём, второе имя — спор", () => {
    expect(parse("Фамилия ИВАНОВ ЕЕ")).toEqual({ lastName: "Иванов" });
    expect(parse("Фамилия ИВАНОВ ПЕТРОВ")).toEqual({});
    expect(parse("Отчество АЛИ ОГЛЫ")).toEqual({ middleName: "Али Оглы" });
  });

  it("кем выдан: без номера с кромки и обрывков", () => {
    const text =
      "Паспорт выдан\nМВД ПО РЕСПУБЛИКЕ\nИНГУШЕТИЯ\nЛ 1\n26 11 052019\nДата выдачи 21.05.2011";
    expect(parse(text).issuedBy).toBe("МВД ПО РЕСПУБЛИКЕ ИНГУШЕТИЯ");
  });

  it("обрывок ярлыка «ия» (от «Фамилия») — не ярлык «Имя»", () => {
    expect(parse("ия КАРТОЕВ\nАДАМ\nто МАГОМЕДОВИЧ")).toEqual({});
  });

  it("кем выдан: число в хвосте — только после «№»", () => {
    expect(parse("Паспорт выдан\nОТДЕЛОМ УФМС ПО Г. НАЗРАНЬ 25\n").issuedBy).toBe(
      "ОТДЕЛОМ УФМС ПО Г. НАЗРАНЬ",
    );
    expect(parse("Паспорт выдан\nОТДЕЛЕНИЕМ УФМС № 2\n").issuedBy).toBe("ОТДЕЛЕНИЕМ УФМС № 2");
  });

  it("номер из одних нулей — не номер", () => {
    expect(parse("26 11 000000")).toEqual({});
  });

  it("пустой текст и мусор — пусто", () => {
    expect(parse("")).toEqual({});
    expect(parse("|||\n©\n[+]\n№")).toEqual({});
  });
});

describe("mergePassportScans", () => {
  it("разногласие между проходами — поле пустое", () => {
    expect(
      mergePassportScans([
        { series: "2611", number: "482731", lastName: "Картоев" },
        { series: "2611", number: "482737" },
      ]),
    ).toEqual({ lastName: "Картоев" });
  });
});

// ---------------------------------------------------------------- свойства

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const NAME = /^[А-ЯЁ][а-яё]+(?:[- ][А-ЯЁ][а-яё]+)*$/;

/** Каждое отданное поле проходит строгую проверку — что бы ни пришло на вход. */
function expectStrict(scan: PassportScan) {
  for (const key of ["lastName", "firstName", "middleName"] as const) {
    if (scan[key] !== undefined) expect(scan[key]).toMatch(NAME);
  }
  if (scan.series !== undefined) expect(scan.series).toMatch(/^\d{4}$/);
  if (scan.number !== undefined) expect(scan.number).toMatch(/^\d{6}$/);
  if (scan.divisionCode !== undefined) expect(scan.divisionCode).toMatch(/^\d{3}-\d{3}$/);
  for (const key of ["birthDate", "issuedAt"] as const) {
    const value = scan[key];
    if (value === undefined) continue;
    expect(value).toMatch(ISO);
    expect(value <= TODAY).toBe(true);
  }
  if (scan.issuedAt !== undefined) expect(scan.issuedAt >= PASSPORT_SCAN.firstIssue).toBe(true);
  if (scan.issuedBy !== undefined) {
    expect(scan.issuedBy.length).toBeLessThanOrEqual(PASSPORT_SCAN.issuedByMax);
    expect(scan.issuedBy).toMatch(/[А-ЯЁ]/);
  }
}

const OCR_CHARS = [
  ..."АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеийклмнопрстуя",
  ..."ABCEHKMOPTXYaceopx0123456789",
  ..." .,-–—/|№©[]<>«»:;",
  "\n",
];
const ocrNoise = fc
  .array(fc.constantFrom(...OCR_CHARS), { maxLength: 400 })
  .map((chars) => chars.join(""));

describe("parsePassportText: свойства", () => {
  it("любой текст: не падает, всё отданное — строго проверено", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string({ maxLength: 300 }), ocrNoise), (text) => {
        expectStrict(parse(text));
      }),
      { numRuns: 500 },
    );
  });

  it("мусор вокруг образца не ломает и не подменяет поля", () => {
    fc.assert(
      fc.property(ocrNoise, ocrNoise, (before, after) => {
        const scan = parse(`${before}\n${SAMPLE_OCR}\n${after}`);
        expectStrict(scan);
        for (const [key, value] of Object.entries(scan)) {
          const truth = SAMPLE_FIELDS[key as keyof PassportScan];
          // Мусор может добавить спор (поле пустое) — но не другое значение.
          if (truth !== undefined) expect(value).toBe(truth);
        }
      }),
      { numRuns: 300 },
    );
  });

  // Синтетический паспорт → «как бы распознанный» текст с шумом → разбор.
  const UPPER = "АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЭЮЯ";
  const word = (min: number, max: number) =>
    fc.array(fc.constantFrom(...UPPER), { minLength: min, maxLength: max }).map((a) => a.join(""));
  const pad = (n: number) => String(n).padStart(2, "0");
  const date = (from: number, to: number) =>
    fc
      .record({
        y: fc.integer({ min: from, max: to }),
        m: fc.integer({ min: 1, max: 12 }),
        d: fc.integer({ min: 1, max: 28 }),
      })
      .map(({ y, m, d }) => `${y}-${pad(m)}-${pad(d)}`);
  const passport = fc
    .record({
      last: word(2, 14),
      first: word(2, 10),
      father: word(2, 8),
      female: fc.boolean(),
      birth: date(1930, 2008),
      region: fc.integer({ min: 1, max: 99 }),
      number: fc.integer({ min: 1, max: 999_999 }),
      code: fc.tuple(fc.integer({ min: 1, max: 99 }), fc.integer({ min: 0, max: 9999 })),
      issuer: fc.array(word(2, 12), { minLength: 2, maxLength: 7 }),
      issueDelay: fc.integer({ min: 14, max: 40 }),
    })
    .map((p) => {
      const birthYear = Number(p.birth.slice(0, 4));
      const issueYear = Math.min(2025, Math.max(1998, birthYear + p.issueDelay));
      const issuedAt = `${issueYear}${p.birth.slice(4)}`;
      const blank = issueYear % 100;
      const code = `${String(p.code[0]).padStart(2, "0")}${String(p.code[1]).padStart(4, "0")}`;
      return {
        lastName: p.last,
        firstName: p.first,
        middleName: `${p.father}${p.female ? "ОВНА" : "ОВИЧ"}`,
        birthDate: p.birth,
        series: `${pad(p.region)}${pad(blank)}`,
        number: String(p.number).padStart(6, "0"),
        divisionCode: `${code.slice(0, 3)}-${code.slice(3)}`,
        issuedBy: p.issuer.join(" "),
        issuedAt,
      };
    })
    .filter((p) => p.issuedAt >= `${Number(p.birthDate.slice(0, 4)) + 14}${p.birthDate.slice(4)}`);

  const LATIN: Record<string, string> = {
    А: "A",
    В: "B",
    Е: "E",
    К: "K",
    М: "M",
    Н: "H",
    О: "O",
    Р: "P",
    С: "C",
    Т: "T",
    Х: "X",
    У: "Y",
  };
  const typo = (label: string, at: number) =>
    at < 0 ? label : `${label.slice(0, at % label.length)}я${label.slice((at % label.length) + 1)}`;
  const ru = (iso: string, sep: string) =>
    `${iso.slice(8, 10)}${sep}${iso.slice(5, 7)}${sep}${iso.slice(0, 4)}`;
  const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

  it("синтетический паспорт с шумом: отданное поле равно настоящему", () => {
    fc.assert(
      fc.property(
        passport,
        fc.record({
          latin: fc.boolean(),
          labelTypo: fc.integer({ min: -3, max: 7 }),
          sep: fc.constantFrom(".", ",", " ", ". "),
          junk: fc.constantFrom("", " №", " |", " о", " >", " ых"),
          serialSpaces: fc.boolean(),
          rotatedOnly: fc.boolean(),
        }),
        (p, n) => {
          const v = (s: string) => (n.latin ? [...s].map((c) => LATIN[c] ?? c).join("") : s);
          const serial = n.serialSpaces
            ? `${p.series.slice(0, 2)} ${p.series.slice(2)} ${p.number}`
            : `${p.series} ${p.number}`;
          const main = [
            "РОССИЙСКАЯ ФЕДЕРАЦИЯ",
            "Паспорт выдан",
            v(p.issuedBy) + n.junk,
            `Дата выдачи ${ru(p.issuedAt, n.sep)} Код подразделения ${p.divisionCode}${n.junk}`,
            "Личная подпись",
            `${typo("Фамилия", n.labelTypo)} ${v(p.lastName)}${n.junk}`,
            `Имя ${v(p.firstName)}`,
            `${typo("Отчество", n.labelTypo)} ${v(p.middleName)}${n.junk}`,
            `Пол МУЖ. Дата рождения ${ru(p.birthDate, n.sep)}${n.junk}`,
            n.rotatedOnly ? "" : serial,
          ].join("\n");
          const scans = [parse(main), parse(`${serial} ${serial}`)];
          const merged = mergePassportScans(scans);
          expectStrict(merged);
          const truth: PassportScan = {
            ...p,
            lastName: title(p.lastName),
            firstName: title(p.firstName),
            middleName: title(p.middleName),
          };
          for (const [key, value] of Object.entries(merged)) {
            expect(value).toBe(truth[key as keyof PassportScan]);
          }
          // Без мусора и опечаток в ярлыках — заполнено всё.
          if (n.labelTypo < 0 && n.junk === "") expect(merged).toEqual(truth);
        },
      ),
      { numRuns: 400 },
    );
  });
});
