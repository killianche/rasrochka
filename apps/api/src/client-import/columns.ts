// Колонки тетради → поля строки (E2.5, D-121). Заголовки узнаём по синонимам
// без учёта регистра, пробелов, знаков и «ё» (normHeader — как у товаров).
// Строка заголовков — первая из 30, где узнаны хотя бы две колонки; каждое
// поле — не больше одной колонки (первая слева).
import type { ClientImportField } from "@rasrochka/contracts";
import { normHeader } from "../catalog-import/columns";
import type { Cell } from "../catalog-import/sheet";

const SYNONYMS: Record<ClientImportField, string[]> = {
  fullName: [
    "фио",
    "клиент",
    "покупатель",
    "фамилияимяотчество",
    "фамилияимя",
    "имяклиента",
    "фиоклиента",
    "фиопокупателя",
    "заемщик",
    "name",
    "fullname",
  ],
  lastName: ["фамилия", "lastname", "surname"],
  firstName: ["имя", "firstname"],
  middleName: ["отчество", "middlename", "patronymic"],
  phone: [
    "телефон",
    "тел",
    "номертелефона",
    "мобильный",
    "сотовый",
    "телефонклиента",
    "phone",
    "mobile",
  ],
  passport: [
    "паспорт",
    "серияиномерпаспорта",
    "паспортсерияиномер",
    "паспортсерияномер",
    "серияномер",
    "паспортныеданные",
    "passport",
  ],
  birthDate: ["датарождения", "др", "родился", "birthdate", "birthday"],
  product: [
    "товар",
    "товары",
    "наименование",
    "названиетовара",
    "наименованиетовара",
    "покупка",
    "чтокупил",
    "product",
    "item",
  ],
  cashPrice: [
    "ценатовара",
    "цена",
    "стоимость",
    "стоимостьтовара",
    "ценабезнаценки",
    "ценаналичными",
    "price",
  ],
  totalPrice: [
    "суммаврассрочку",
    "суммарассрочки",
    "суммадоговора",
    "ценаврассрочку",
    "итого",
    "всего",
    "сумма",
    "общаясумма",
    "total",
  ],
  down: ["взнос", "первыйвзнос", "первоначальныйвзнос", "предоплата", "аванс", "down"],
  termMonths: [
    "срок",
    "срокмес",
    "срокмесяцев",
    "сроквмесяцах",
    "месяцев",
    "колвомесяцев",
    "колвоплатежей",
    "количествоплатежей",
    "мес",
    "term",
  ],
  monthly: [
    "платеж",
    "платежвмесяц",
    "ежемесячныйплатеж",
    "вмесяц",
    "ежемесячно",
    "суммаплатежа",
    "взносвмесяц",
    "monthly",
  ],
  startDate: ["датадоговора", "датапокупки", "дата", "датаоформления", "датапродажи", "date"],
  firstDue: ["первыйплатеж", "датапервогоплатежа", "первыйплатежпо", "началоплатежей"],
  paid: ["оплачено", "внесено", "выплачено", "оплатил", "погашено", "уплачено", "paid"],
  remaining: ["остаток", "долг", "осталось", "остатокдолга", "remaining"],
  lastPaidOn: [
    "последняяоплата",
    "датапоследнейоплаты",
    "датапоследнегоплатежа",
    "последнийплатеж",
  ],
  number: ["№", "№договора", "номердоговора", "договор", "договор№", "n", "no"],
};

/** Начало заголовка → поле, когда точного синонима нет («Телефон клиента», «Остаток долга»). */
const PREFIXES: Array<[string, ClientImportField]> = [
  ["фио", "fullName"],
  ["телефон", "phone"],
  ["паспорт", "passport"],
  ["датарожд", "birthDate"],
  ["датапервого", "firstDue"],
  ["первыйплатеж", "firstDue"],
  ["датапоследн", "lastPaidOn"],
  ["последн", "lastPaidOn"],
  ["суммаврассроч", "totalPrice"],
  ["ценаврассроч", "totalPrice"],
  ["ежемесячн", "monthly"],
  ["платежвмес", "monthly"],
  ["первыйвзнос", "down"],
  ["взнос", "down"],
  ["срок", "termMonths"],
  ["остат", "remaining"],
  ["оплач", "paid"],
  ["№", "number"],
  ["номердоговор", "number"],
  ["датадоговор", "startDate"],
  ["товар", "product"],
  ["ценатовар", "cashPrice"],
];

export function fieldFor(header: string): ClientImportField | null {
  const key = normHeader(header);
  if (key === "") return null;
  for (const [field, words] of Object.entries(SYNONYMS) as Array<[ClientImportField, string[]]>) {
    if (words.includes(key)) return field;
  }
  for (const [prefix, field] of PREFIXES) if (key.startsWith(prefix)) return field;
  return null;
}

export interface ColumnGuess {
  headerIndex: number;
  fields: Array<ClientImportField | null>;
}

/** Найти строку заголовков в первых 30 строках и угадать поля. */
export function guessColumns(rows: Cell[][]): ColumnGuess {
  const limit = Math.min(rows.length, 30);
  for (let r = 0; r < limit; r++) {
    const headers = (rows[r] ?? []).map((cell) => cell.text);
    if (headers.map(fieldFor).filter((f) => f !== null).length >= 2) {
      return { headerIndex: r, fields: assign(headers) };
    }
  }
  const first = rows.findIndex((row) => row.some((cell) => cell.text !== ""));
  const headerIndex = Math.max(0, first);
  return { headerIndex, fields: Array((rows[headerIndex] ?? []).length).fill(null) };
}

function assign(headers: string[]): Array<ClientImportField | null> {
  const taken = new Set<ClientImportField>();
  return headers.map((h) => {
    const field = fieldFor(h);
    if (field === null || taken.has(field)) return null;
    taken.add(field);
    return field;
  });
}

/** Без ФИО (целиком или фамилии и имени) и телефона загрузить нечего — нужен шаг «Колонки». */
export function needsMapping(fields: ReadonlyArray<ClientImportField | null>): boolean {
  const has = (f: ClientImportField) => fields.includes(f);
  return !has("phone") || !(has("fullName") || (has("lastName") && has("firstName")));
}
