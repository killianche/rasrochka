// Пример тетради магазина для демо (E2.5, D-121): синтетические люди (номера
// +7 928 777-01-xx, паспорта 0000 2001xx), даты — от «сегодня», чтобы рассрочки
// шли, а не кончились. Две строки с ошибками — чтобы было видно «Что исправить».
// Пишет: scripts/client-import-sample.ts (deploy/demo/samples) и demo-seed.ts.
import { t } from "@rasrochka/texts";
import * as XLSX from "xlsx";
import { TEMPLATE_FIELDS } from "./template";

/** «дд.мм.гггг» через k месяцев от `today` (YYYY-MM-DD), день `day`. */
function shift(today: string, k: number, day: number): string {
  const [y, m] = today.split("-").map(Number) as [number, number];
  const index = m - 1 + k;
  const year = y + Math.floor(index / 12);
  const month = (((index % 12) + 12) % 12) + 1;
  return `${String(day).padStart(2, "0")}.${String(month).padStart(2, "0")}.${year}`;
}

type Row = Partial<Record<(typeof TEMPLATE_FIELDS)[number], string>>;

export function sampleRows(today: string): string[][] {
  const rows: Row[] = [
    {
      fullName: "Хамхоев Адам Русланович",
      phone: "8 928 777-01-01",
      passport: "0000 200101",
      birthDate: "12.04.1988",
      product: "Холодильник Атлант ХМ-4625",
      cashPrice: "36 000",
      totalPrice: "42 000",
      down: "6 000",
      termMonths: "6",
      startDate: shift(today, -3, 10),
      firstDue: shift(today, -2, 10),
      paid: "12 000",
      number: "17",
    },
    {
      fullName: "Мальсагова Лейла Ибрагимовна",
      phone: "+7 (928) 777-01-02",
      passport: "0000 200102",
      birthDate: "03.09.1993",
      product: "Диван угловой «Милан»",
      cashPrice: "54 000",
      totalPrice: "63 000",
      down: "9 000",
      termMonths: "9",
      monthly: "6 000",
      startDate: shift(today, -4, 5),
      firstDue: shift(today, -3, 5),
      remaining: "36 000",
      number: "18",
    },
    {
      fullName: "Цороев Ибрагим",
      phone: "89287770103",
      product: "Шкаф-купе двухдверный",
      totalPrice: "28 000",
      termMonths: "4",
      firstDue: shift(today, -5, 20),
      paid: "28 000",
      number: "9",
    },
    { fullName: "Барахоева Хава Магомедовна", phone: "8 928 777-01-04" },
    {
      fullName: "Евкуров Ахмед",
      phone: "8 928 777-01-05",
      product: "Кровать двуспальная",
      cashPrice: "30 000",
      totalPrice: "36 000",
      termMonths: "6",
      startDate: shift(today, -1, 28),
      number: "21",
    },
    {
      fullName: "Гагиев Муса",
      phone: "8 928 777-01",
      product: "Стол обеденный",
      totalPrice: "15 000",
      termMonths: "3",
      firstDue: shift(today, 0, 1),
    },
    {
      fullName: "Аушев Ислам",
      phone: "8 928 777-01-07",
      product: "Комод",
      totalPrice: "20 000",
      down: "25 000",
      termMonths: "4",
      firstDue: shift(today, -1, 15),
    },
  ];
  return [
    TEMPLATE_FIELDS.map((f) => t.clientImport.field[f]),
    ...rows.map((r) => TEMPLATE_FIELDS.map((f) => r[f] ?? "")),
  ];
}

export function sampleBook(today: string): Buffer {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    book,
    XLSX.utils.aoa_to_sheet(sampleRows(today)),
    t.clientImport.template.sheet,
  );
  return XLSX.write(book, { type: "buffer", bookType: "xlsx", compression: true }) as Buffer;
}
