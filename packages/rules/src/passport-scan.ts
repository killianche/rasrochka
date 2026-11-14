// Распознавание паспорта камерой (фаза 4 п. 2, D-136): разбор текста, который
// выдал OCR на устройстве, в поля формы клиента. Чистые функции — общие для
// кабинета и будущего приложения магазина.
//
// Главное — строгость: поле заполняется, только если значение проходит
// проверку (серия, номер, настоящие даты, код подразделения, кириллица в ФИО)
// и не спорит с другим прочтением. Лучше пустое поле, чем неверное, которое
// продавец не заметит. Продавец всё равно сверяет поля с паспортом.

export const PASSPORT_SCAN = {
  /** Паспорт с 14 лет. */
  minAgeAtIssue: 14,
  /** Старше — скорее ошибка распознавания. */
  maxAge: 120,
  /** Паспорта нынешнего образца выдают с 01.10.1997. */
  firstIssue: "1997-10-01",
  /** Последние две цифры серии — год изготовления бланка: с 97-го. */
  firstBlankYear: 97,
  /** «Кем выдан» — как у сервера (packages/contracts passportSchema). */
  issuedByMax: 200,
  /** Строк «Кем выдан» после ярлыка — не больше. */
  issuedByLines: 4,
  /** Длинная сторона кадра для распознавания, пикселей (кабинет). */
  frameMaxSide: 2000,
} as const;

/** Поля, которые умеет заполнить скан; ключи — как в форме клиента. */
export interface PassportScan {
  lastName?: string;
  firstName?: string;
  middleName?: string;
  /** ГГГГ-ММ-ДД */
  birthDate?: string;
  /** 4 цифры */
  series?: string;
  /** 6 цифр */
  number?: string;
  issuedBy?: string;
  /** ГГГГ-ММ-ДД */
  issuedAt?: string;
  /** «060-002» */
  divisionCode?: string;
}

export type PassportScanField = keyof PassportScan;

export const PASSPORT_SCAN_FIELDS: readonly PassportScanField[] = [
  "lastName",
  "firstName",
  "middleName",
  "birthDate",
  "series",
  "number",
  "issuedBy",
  "issuedAt",
  "divisionCode",
];

// ------------------------------------------------------------ буквы и цифры

/** Латиница, похожая на кириллицу (распознавание путает их в заглавных). */
const LATIN_UPPER: Record<string, string> = {
  A: "А",
  B: "В",
  C: "С",
  E: "Е",
  H: "Н",
  K: "К",
  M: "М",
  O: "О",
  P: "Р",
  T: "Т",
  X: "Х",
  Y: "У",
};
const LATIN_LOWER: Record<string, string> = {
  a: "а",
  c: "с",
  e: "е",
  o: "о",
  p: "р",
  x: "х",
  y: "у",
  k: "к",
  m: "м",
};
/** Буквы, которые в числе почти всегда цифры. */
const DIGIT_LOOKALIKE: Record<string, string> = {
  О: "0",
  O: "0",
  о: "0",
  o: "0",
  З: "3",
  з: "3",
  I: "1",
  l: "1",
  "|": "1",
  "!": "1",
  і: "1",
  І: "1",
  б: "6",
  S: "5",
  s: "5",
  B: "8",
  В: "8",
};

const toCyrillicUpper = (s: string) => s.replace(/[A-Z]/g, (c) => LATIN_UPPER[c] ?? c);
const DASHES = /[‐‑‒–—―_~]/g;

/**
 * Слово, в котором цифр не меньше половины, — число: буквы-двойники → цифры
 * («2I.О5.2О1I» → «21.05.2011»). Слова из букв не трогаем.
 */
function digitize(token: string): string {
  const digits = token.replace(/\D/g, "").length;
  const alnum = token.replace(/[^\p{L}\p{N}|!]/gu, "").length;
  if (digits === 0 || digits * 2 < alnum) return token;
  return token.replace(/[^\d]/g, (c) => DIGIT_LOOKALIKE[c] ?? c);
}

const digitLine = (line: string) => line.replace(DASHES, "-").split(" ").map(digitize).join(" ");

function levenshtein(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        (prev[j] ?? 0) + 1,
        (row[j - 1] ?? 0) + 1,
        (prev[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = row;
  }
  return prev[b.length] ?? 0;
}

// ------------------------------------------------------------------ ярлыки

const LABELS = {
  lastName: ["фамилия", 2],
  firstName: ["имя", 1],
  middleName: ["отчество", 2],
  birth: ["рождения", 2],
  issue: ["выдачи", 1],
  issuer: ["выдан", 1],
  division: ["подразделения", 3],
  date: ["дата", 1],
  code: ["код", 0],
  signature: ["подпись", 2],
  sex: ["пол", 0],
  place: ["место", 1],
} as const satisfies Record<string, readonly [string, number]>;
type Label = keyof typeof LABELS;

/**
 * Слово — ярлык? Ярлыки в паспорте набраны строчными («Фамилия»), значения —
 * заглавными: слово без строчных букв ярлыком не считаем.
 */
function labelDistance(word: string, label: Label): number {
  if (!/[a-zа-яё]/.test(word)) return Number.POSITIVE_INFINITY;
  const letters = word
    .toLowerCase()
    .replace(/[a-z]/g, (c) => LATIN_LOWER[c] ?? c)
    .replace(/[^а-яё]/g, "");
  const [text, max] = LABELS[label];
  // Короткий ярлык («Имя») — только той же длины: обрывок «ия» от «Фамилия»
  // иначе стал бы ярлыком имени.
  const lengthSlack = text.length <= 4 ? 0 : max;
  if (Math.abs(letters.length - text.length) > lengthSlack) return Number.POSITIVE_INFINITY;
  const d = levenshtein(letters, text);
  return d <= max ? d : Number.POSITIVE_INFINITY;
}

const isLabel = (word: string, label: Label) =>
  labelDistance(word, label) !== Number.POSITIVE_INFINITY;

/** Есть ли в строке ярлык (отдельным словом). */
const hasLabel = (words: readonly string[], label: Label) => words.some((w) => isLabel(w, label));

/** «Паспорт выдан» — но не «выдачи» (ближе к нему). */
const isIssuerLabel = (word: string) =>
  isLabel(word, "issuer") && labelDistance(word, "issuer") < labelDistance(word, "issue");

// ------------------------------------------------------------------- даты

const pad2 = (n: number) => String(n).padStart(2, "0");

function isoDate(d: number, m: number, y: number): string | null {
  const at = new Date(Date.UTC(y, m - 1, d));
  if (at.getUTCFullYear() !== y || at.getUTCMonth() !== m - 1 || at.getUTCDate() !== d) return null;
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

/** Дата плюс годы — строкой, для сравнения строк ГГГГ-ММ-ДД. */
const plusYears = (iso: string, years: number) =>
  `${Number(iso.slice(0, 4)) + years}${iso.slice(4)}`;

function localToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

const DATE = /(?<![\d.])(\d{2}) ?[.,/ -] ?(\d{2}) ?[.,/ -] ?(\d{4})(?!\d)/g;
const hasDate = (text: string) => new RegExp(DATE.source).test(text);

// ---------------------------------------------------------------- значения

const NAME_TOKEN = /^[А-ЯЁ]{2,}(?:-[А-ЯЁ]{2,})*$/;
const PATRONYMIC = /(ВИЧ|ВНА|ИЧНА|ОГЛЫ|КЫЗЫ|УЛЫ|ГЫЗЫ)$/;

const titleCase = (value: string) =>
  value
    .toLowerCase()
    .replace(/(^|[- ])([а-яё])/g, (_, sep: string, ch: string) => sep + ch.toUpperCase());

/**
 * ФИО из слов строки: мусор без заглавных в начале пропускаем, дальше — подряд
 * слова из заглавной кириллицы (латиница-двойник → кириллица). Первое
 * «почти имя» с цифрой или строчной — конец, и если имени ещё нет — имени нет.
 */
function nameValue(words: readonly string[], max = 1): string | null {
  const parts: string[] = [];
  let full = false;
  for (const raw of words) {
    const word = toCyrillicUpper(raw).replace(/^[^А-ЯЁA-Za-zа-яё0-9]+|[^А-ЯЁA-Za-zа-яё0-9]+$/g, "");
    if (word === "") {
      if (parts.length > 0) break;
      continue;
    }
    const hasUpper = /[А-ЯЁ]/.test(word);
    if (parts.length === 0 && !hasUpper) continue;
    if (!NAME_TOKEN.test(word)) break;
    // Ещё одно слово-имя сверх предела: «ИВАНОВ ПЕТРОВ» — непонятно, какое
    // верное, поля нет; короткий хвост («ЕЕ») — шум, его не берём.
    if (full) {
      if (word.length >= 3) return null;
      break;
    }
    parts.push(word);
    full = parts.length === max;
  }
  if (parts.length === 0) return null;
  const value = parts.join(" ");
  return value.length <= 60 ? value : null;
}

/** Слово «Кем выдан»: заглавные, цифры, «№», точка, дефис, кавычки. */
const ISSUER_TOKEN = /^[«"(]?[А-ЯЁ0-9№][А-ЯЁ0-9№.,\-"»()]*$/;

function issuerWords(words: readonly string[]): string[] {
  return words.map(toCyrillicUpper).filter((w) => ISSUER_TOKEN.test(w));
}

// ------------------------------------------------------------- сам разбор

interface Line {
  text: string;
  words: string[];
}

/** Одно значение на поле: несколько разных прочтений — спор, поле пустое. */
function only(values: readonly string[]): string | undefined {
  const distinct = new Set(values);
  return distinct.size === 1 ? [...distinct][0] : undefined;
}

/** Ярлык имени в начале строки (одно слово или разорванное на два) → слова значения. */
function labelled(line: Line, label: Label): string[] | null {
  const start = /\p{L}/u.test(line.words[0] ?? "") ? 0 : 1; // «| Фамилия …»
  const w0 = line.words[start] ?? "";
  const w1 = line.words[start + 1] ?? "";
  if (isLabel(w0, label)) return line.words.slice(start + 1);
  if (w1 !== "" && /[a-zа-яё]/.test(w0) && isLabel(w0 + w1, label))
    return line.words.slice(start + 2);
  return null;
}

const NAME_LABELS = ["lastName", "firstName", "middleName"] as const;
/** Слов в значении: фамилия и имя — одно (с дефисом), отчество — до двух («… ОГЛЫ»). */
const NAME_WORDS = { lastName: 1, firstName: 1, middleName: 2 } as const;

/** Строка — только ярлык имени, без значения (ярлыки распознались столбиком). */
function labelOnly(line: Line | undefined): boolean {
  if (line === undefined) return false;
  return NAME_LABELS.some((field) => {
    const rest = labelled(line, field);
    return rest !== null && !rest.some((w) => /[А-ЯЁA-Z]/.test(w));
  });
}

function startsWithAnyLabel(line: Line): boolean {
  return (Object.keys(LABELS) as Label[]).some((l) => labelled(line, l) !== null);
}

function parseNames(lines: readonly Line[]): Pick<PassportScan, (typeof NAME_LABELS)[number]> {
  const found: Record<(typeof NAME_LABELS)[number], string[]> = {
    lastName: [],
    firstName: [],
    middleName: [],
  };
  lines.forEach((line, i) => {
    for (const field of NAME_LABELS) {
      const rest = labelled(line, field);
      if (rest === null) continue;
      let value = nameValue(rest, NAME_WORDS[field]);
      // Значение строкой ниже, если на строке ярлыка заглавных нет совсем. Но
      // не когда ярлыки идут столбиком («Фамилия / Имя / Отчество», значения
      // ниже) — тогда строка ниже принадлежит другому ярлыку.
      if (value === null && !rest.some((w) => /[А-ЯЁA-Z]/.test(w))) {
        const prev = lines.slice(0, i).findLast((l) => l.words.length > 0);
        const next = lines.slice(i + 1).find((l) => l.words.length > 0);
        if (next && !startsWithAnyLabel(next) && !labelOnly(prev)) {
          value = nameValue(next.words, NAME_WORDS[field]);
        }
      }
      if (value !== null) found[field].push(value);
    }
  });
  const names: Record<string, string | undefined> = {
    lastName: only(found.lastName),
    firstName: only(found.firstName),
    middleName: only(found.middleName),
  };

  // Ярлыки не прочитались: строка с отчеством и две строки имени над ней.
  if (names.lastName === undefined || names.firstName === undefined) {
    // Строка «только имя»: 1–2 слова, все — заглавная кириллица.
    const bare = lines.map((l) =>
      l.words.length > 0 &&
      l.words.length <= 2 &&
      !startsWithAnyLabel(l) &&
      l.words.every((w) => nameValue([w]) !== null)
        ? nameValue(l.words, 2)
        : null,
    );
    const filled = lines.flatMap((l, j) => (l.words.length > 0 ? [j] : []));
    const triples: string[] = [];
    bare.forEach((value, i) => {
      if (value === null || !PATRONYMIC.test(value)) return;
      const above = filled.filter((j) => j < i);
      const first = bare[above.at(-1) ?? -1];
      const last = bare[above.at(-2) ?? -1];
      if (
        first &&
        last &&
        !first.includes(" ") &&
        !last.includes(" ") &&
        !PATRONYMIC.test(first) &&
        !PATRONYMIC.test(last)
      ) {
        triples.push(`${last}|${first}|${value}`);
      }
    });
    const triple = only(triples)?.split("|");
    if (triple) {
      const [last = "", first = "", middle = ""] = triple;
      const triple3 = { lastName: last, firstName: first, middleName: middle };
      const agrees = NAME_LABELS.every((k) => names[k] === undefined || names[k] === triple3[k]);
      for (const k of NAME_LABELS) {
        // Согласны — дополняем; спорят — спорное поле пустое (лучше пусто, чем неверно).
        if (agrees) names[k] = triple3[k];
        else if (names[k] !== undefined && names[k] !== triple3[k]) names[k] = undefined;
      }
    }
  }

  const out: PassportScan = {};
  for (const field of NAME_LABELS) {
    const v = names[field];
    if (v !== undefined) out[field] = titleCase(v);
  }
  return out;
}

function parseDates(
  lines: readonly Line[],
  today: string,
): Pick<PassportScan, "birthDate" | "issuedAt"> {
  const birth: string[] = [];
  const issue: string[] = [];
  const bare: string[] = [];
  lines.forEach((line, i) => {
    // Серия и номер «26 11 052019» — не дата «11.05.2019».
    const text = digitLine(line.text).replace(SERIAL, (m) => " ".repeat(m.length));
    for (const match of text.matchAll(DATE)) {
      const iso = isoDate(Number(match[1]), Number(match[2]), Number(match[3]));
      if (iso === null) continue;
      // Ярлык — ближайший слева в строке или строкой выше, если там только ярлык.
      const before = text.slice(0, match.index).split(" ").filter(Boolean);
      let kind: "birth" | "issue" | null = null;
      for (let k = before.length - 1; k >= 0 && kind === null; k--) {
        const w = before[k] ?? "";
        if (isLabel(w, "birth")) kind = "birth";
        else if (isLabel(w, "issue")) kind = "issue";
      }
      if (kind === null && before.length === 0) {
        const prev = lines.slice(0, i).findLast((l) => l.words.length > 0);
        if (prev && !hasDate(digitLine(prev.text))) {
          if (hasLabel(prev.words, "birth")) kind = "birth";
          else if (hasLabel(prev.words, "issue")) kind = "issue";
        }
      }
      (kind === "birth" ? birth : kind === "issue" ? issue : bare).push(iso);
    }
  });

  // Без ярлыков: две даты — старшая рождение, младшая выдача; одна — к
  // недостающей, если вторая с ярлыком.
  // Дата, уже найденная с ярлыком, — та же дата ещё раз, а не вторая.
  const loose = [...new Set(bare)].filter((d) => !birth.includes(d) && !issue.includes(d)).sort();
  if (birth.length === 0 && issue.length === 0 && loose.length === 2) {
    birth.push(loose[0] ?? "");
    issue.push(loose[1] ?? "");
  } else if (loose.length === 1 && (birth.length === 0) !== (issue.length === 0)) {
    (birth.length === 0 ? birth : issue).push(loose[0] ?? "");
  }

  const out: Pick<PassportScan, "birthDate" | "issuedAt"> = {};
  const b = only(birth);
  if (
    b !== undefined &&
    b <= plusYears(today, -PASSPORT_SCAN.minAgeAtIssue) &&
    b >= plusYears(today, -PASSPORT_SCAN.maxAge)
  ) {
    out.birthDate = b;
  }
  const s = only(issue);
  if (s !== undefined && s >= PASSPORT_SCAN.firstIssue && s <= today) out.issuedAt = s;
  // Выдан раньше 14 лет — одна из дат прочитана неверно, какая — неизвестно: обе пустые.
  if (
    out.birthDate !== undefined &&
    out.issuedAt !== undefined &&
    out.issuedAt < plusYears(out.birthDate, PASSPORT_SCAN.minAgeAtIssue)
  ) {
    return {};
  }
  return out;
}

function seriesOk(series: string, today: string): boolean {
  if (series.slice(0, 2) === "00") return false;
  const blank = Number(series.slice(2));
  const nowYear = Number(today.slice(2, 4));
  return blank >= PASSPORT_SCAN.firstBlankYear || blank <= nowYear + 1;
}

const SERIAL = /(?<![\d-])(\d{2}) ?(\d{2}) ?(?:№ ?)?(\d{6})(?![\d-])/g;
const CODE = /(?<![\d.-])(\d{3}) ?- ?(\d{3})(?![\d.-])/g;
const CODE_BARE = /(?<![\d.-])(\d{6})(?![\d.-])/g;

function parseSerial(
  lines: readonly Line[],
  today: string,
): Pick<PassportScan, "series" | "number"> {
  const found: string[] = [];
  for (const line of lines) {
    for (const m of digitLine(line.text).matchAll(SERIAL)) found.push(`${m[1]}${m[2]}|${m[3]}`);
  }
  const value = only(found);
  if (value === undefined) return {};
  const [series = "", number = ""] = value.split("|");
  return seriesOk(series, today) && number !== "000000" ? { series, number } : {};
}

function parseDivision(lines: readonly Line[]): Pick<PassportScan, "divisionCode"> {
  const found: string[] = [];
  for (const line of lines) {
    const text = digitLine(line.text);
    for (const m of text.matchAll(CODE)) found.push(`${m[1]}-${m[2]}`);
    // Без дефиса — только рядом с ярлыком «Код подразделения».
    if (hasLabel(line.words, "division")) {
      for (const m of text.matchAll(CODE_BARE))
        found.push(`${m[1]?.slice(0, 3)}-${m[1]?.slice(3)}`);
    }
  }
  const code = only(found);
  return code !== undefined && code.slice(0, 2) !== "00" ? { divisionCode: code } : {};
}

/** Строка — конец «Кем выдан»: дата, ярлык даты, кода или подписи. */
function endsIssuer(line: Line): boolean {
  return (
    hasDate(digitLine(line.text)) ||
    (["issue", "division", "date", "code", "signature", ...NAME_LABELS] as const).some((l) =>
      hasLabel(line.words, l),
    )
  );
}

function parseIssuer(lines: readonly Line[]): Pick<PassportScan, "issuedBy"> {
  const found: string[] = [];
  lines.forEach((line, i) => {
    const at = line.words.findIndex(isIssuerLabel);
    if (at < 0) return;
    const words = issuerWords(line.words.slice(at + 1));
    let taken = 0;
    for (const next of lines.slice(i + 1)) {
      if (next.words.length === 0) continue;
      if (endsIssuer(next) || taken >= PASSPORT_SCAN.issuedByLines) break;
      // Номер с кромки («26 11 052019») и обрывки без слова из трёх букв
      // («Л 1») — не «Кем выдан».
      const add = issuerWords(digitLine(next.text).replace(SERIAL, " ").split(" ").filter(Boolean));
      if (add.some((w) => /[А-ЯЁ]{3,}/.test(w))) {
        words.push(...add);
        taken++;
      }
    }
    // Хвост без букв и цифр («№», «-») — мусор кромки.
    // Хвост-число без «№» перед ним («… НАЗРАНЬ 25») — обрывок соседнего поля.
    while (
      words.length > 0 &&
      (!/[А-ЯЁ0-9]/.test(words.at(-1) ?? "") ||
        (/^\d+$/.test(words.at(-1) ?? "") && words.at(-2) !== "№"))
    ) {
      words.pop();
    }
    while (words.length > 0 && !/[А-ЯЁ0-9]/.test(words[0] ?? "")) words.shift();
    const value = words.join(" ");
    const lettered = words.filter((w) => /[А-ЯЁ]{2,}/.test(w)).length;
    if (lettered >= 2 && value.length >= 6 && value.length <= PASSPORT_SCAN.issuedByMax) {
      found.push(value);
    }
  });
  const value = only(found);
  return value === undefined ? {} : { issuedBy: value };
}

/**
 * Текст распознавания (одного кадра или одного поворота) → поля, которые
 * прошли строгую проверку. `today` — ГГГГ-ММ-ДД (для тестов), по умолчанию —
 * сегодня по часам устройства.
 */
export function parsePassportText(text: string, today: string = localToday()): PassportScan {
  const lines: Line[] = text
    .replace(/\r/g, "")
    .split("\n")
    .map((raw) => {
      const t = raw.replace(/[\t ]/g, " ").replace(/ {2,}/g, " ").trim();
      return { text: t, words: t === "" ? [] : t.split(" ") };
    });
  return {
    ...parseNames(lines),
    ...parseDates(lines, today),
    ...parseSerial(lines, today),
    ...parseIssuer(lines),
    ...parseDivision(lines),
  };
}

/** Несколько проходов (кадр как есть и повёрнутый): поле — если все, кто его прочёл, согласны. */
export function mergePassportScans(scans: readonly PassportScan[]): PassportScan {
  const out: PassportScan = {};
  for (const field of PASSPORT_SCAN_FIELDS) {
    if (field === "series" || field === "number") continue;
    const value = only(scans.flatMap((s) => (s[field] === undefined ? [] : [s[field]])));
    if (value !== undefined) out[field] = value;
  }
  // Серия и номер — одно целое: спорит хоть одна часть — нет обеих.
  const serial = only(
    scans.flatMap((s) => (s.series && s.number ? [`${s.series}|${s.number}`] : [])),
  );
  if (serial !== undefined) {
    const [series = "", number = ""] = serial.split("|");
    out.series = series;
    out.number = number;
  }
  return out;
}
