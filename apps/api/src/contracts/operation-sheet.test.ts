// Лист операции (E1.9): что стало с ценой — своё для каждой операции (ревью
// цикла 7: после прощения лист писал «перенесены только даты и размер платежей»).
import { findForbiddenWords } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { describe, expect, it } from "vitest";
import { operationNote, operationSheetLines, renderOperationSheet } from "./pdf";

const base = {
  kind: "schedule_pdf" as const,
  number: "А-000031",
  date: "2026-11-05",
  seller: { name: "Электроника Назрань", inn: null, address: null, phone: null },
  buyer: { name: "Котиев Бекхан", phone: null },
  operation: t.operations.title.forgive,
  reason: "По доброй воле магазина",
  verdict: "Долг уменьшился на 1 500 ₽",
  before: "4 платежа",
  after: "4 платежа",
  schedule: [
    { seq: 1, dueDate: "2026-12-05", amountKop: 692_000n, paidKop: 0n, waivedKop: 0n },
    { seq: 4, dueDate: "2027-03-05", amountKop: 692_000n, paidKop: 0n, waivedKop: 150_000n },
  ],
  refundKop: null,
  annulledKop: null,
  guarantors: [],
};

describe("лист операции", () => {
  it("«цена не изменилась» — только у отсрочки; прощение и уменьшение цены называют сумму", () => {
    expect(operationNote("restructure", 0n)).toBe(t.operations.pdf.priceSame);
    for (const op of ["forgive", "return_partial"] as const) {
      const note = operationNote(op, 150_000n) ?? "";
      expect(note).not.toBe(t.operations.pdf.priceSame);
      expect(note).toMatch(/1\s500\s₽/);
    }
    expect(operationNote("return_full", 100n)).toBeNull();
  });

  it("строки листа прощения: без «перенесены только даты», без запрещённых слов", async () => {
    const lines = operationSheetLines({ ...base, note: operationNote("forgive", 150_000n) });
    expect(lines).not.toContain(t.operations.pdf.priceSame);
    expect(findForbiddenWords(lines.join("\n"))).toEqual([]);
    const pdf = await renderOperationSheet({ ...base, note: operationNote("forgive", 150_000n) });
    expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
  });
});
