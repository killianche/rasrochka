// Образец файла переноса из тетради (E2.5, D-121): лист «Клиенты» — только
// заголовки (образец без правок ничего не загрузит), лист «Как заполнить» —
// правила и пример строки.
import type { ClientImportField } from "@rasrochka/contracts";
import { t } from "@rasrochka/texts";
import * as XLSX from "xlsx";

const T = t.clientImport;

/** Колонки образца — в этом порядке (ФИО одной колонкой). */
export const TEMPLATE_FIELDS = [
  "fullName",
  "phone",
  "passport",
  "birthDate",
  "product",
  "cashPrice",
  "totalPrice",
  "down",
  "termMonths",
  "monthly",
  "startDate",
  "firstDue",
  "paid",
  "remaining",
  "lastPaidOn",
  "number",
] as const satisfies readonly ClientImportField[];

const REQUIRED = new Set<ClientImportField>(["fullName", "phone"]);
const FOR_INSTALLMENT = new Set<ClientImportField>([
  "product",
  "totalPrice",
  "termMonths",
  "firstDue",
]);

export function templateWorkbook(): Buffer {
  const book = XLSX.utils.book_new();
  const main = XLSX.utils.aoa_to_sheet([TEMPLATE_FIELDS.map((f) => T.field[f])]);
  main["!cols"] = TEMPLATE_FIELDS.map((f) => ({
    wch: f === "fullName" || f === "product" ? 30 : 16,
  }));
  // Паспорт и телефон — текстом: Excel не съест ведущие нули и не сделает «8,93E+10».
  for (const c of [1, 2]) {
    for (let r = 1; r < 1000; r++)
      main[XLSX.utils.encode_cell({ r, c })] = { t: "s", v: "", z: "@" };
  }
  main["!ref"] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: 999, c: TEMPLATE_FIELDS.length - 1 },
  });
  XLSX.utils.book_append_sheet(book, main, T.template.sheet);

  const need = (f: ClientImportField) =>
    REQUIRED.has(f)
      ? T.template.required
      : FOR_INSTALLMENT.has(f)
        ? T.template.ifInstallment
        : T.template.optional;
  const howTo = XLSX.utils.aoa_to_sheet([
    ...T.template.howTo.map((line) => [line]),
    [""],
    ...TEMPLATE_FIELDS.map((f) => [T.field[f], need(f), T.template.example[f]]),
  ]);
  howTo["!cols"] = [{ wch: 22 }, { wch: 16 }, { wch: 30 }];
  XLSX.utils.book_append_sheet(book, howTo, T.template.howToSheet);
  return XLSX.write(book, { type: "buffer", bookType: "xlsx", compression: true }) as Buffer;
}
