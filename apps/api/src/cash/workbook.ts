// Выгрузка для бухгалтера (цикл 11, Д-8): книга Excel за месяц. Здесь только
// раскладка по листам — суммы дня считает «Касса» (cashDay в routes/payments.ts),
// строки приходят из базы теми же условиями. Деньги — из целых копеек
// (rubDecimal), ячейка-число с форматом «# ##0,00»; даты — числом дня Excel по
// бизнес-дню магазина, без часовых поясов. Паспортов в книге нет.
import { rubDecimal } from "@rasrochka/core";
import { t } from "@rasrochka/texts";
import * as XLSX from "xlsx";

const E = t.cash.export;
const C = E.columns;

export interface CashExportDay {
  day: string;
  acceptedKop: bigint;
  acceptedCount: number;
  reversedKop: bigint;
  reversedCount: number;
}

export interface CashExportPayment {
  day: string;
  time: string;
  contract: string;
  buyer: string;
  amountKop: bigint;
  method: string;
  kind: string;
  receivedBy: string;
  reversed: boolean;
}

export interface CashExportReversal {
  day: string;
  acceptedDay: string;
  contract: string;
  buyer: string;
  amountKop: bigint;
  reason: string;
  by: string;
}

export interface CashExportAdjustment {
  day: string;
  contract: string;
  buyer: string;
  kind: string;
  amountKop: bigint;
  reason: string;
}

export interface CashExportContract {
  signedOn: string;
  number: string;
  buyer: string;
  goods: string;
  priceKop: bigint;
  downKop: bigint;
  markupKop: bigint;
  totalKop: bigint;
  termMonths: number;
  /** «Каждый месяц», «Раз в 2 недели», «Свой график» (D-139). */
  scheduleKind: string;
  remainingKop: bigint;
  status: string;
}

export interface CashExport {
  days: CashExportDay[];
  payments: CashExportPayment[];
  reversals: CashExportReversal[];
  adjustments: CashExportAdjustment[];
  contracts: CashExportContract[];
}

type Cell = XLSX.CellObject;

const MONEY_FORMAT = "#,##0.00";
const DATE_FORMAT = "dd.mm.yyyy";

/** Копейки → ячейка-число: Number точной десятичной строки, без дробной арифметики. */
const money = (kop: bigint): Cell => ({ t: "n", v: Number(rubDecimal(kop)), z: MONEY_FORMAT });

/** «2026-11-05» → номер дня Excel (с 1899-12-30), формат даты. */
function date(day: string): Cell {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return { t: "n", v: Date.UTC(y, m - 1, d) / 86_400_000 + 25_569, z: DATE_FORMAT };
}

const text = (v: string): Cell => ({ t: "s", v });
const int = (v: number): Cell => ({ t: "n", v });
const sum = <T>(rows: T[], f: (r: T) => bigint) => rows.reduce((s, r) => s + f(r), 0n);

function sheet(head: string[], rows: Cell[][], widths: number[]): XLSX.WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet([head.map(text), ...rows]);
  ws["!cols"] = widths.map((wch) => ({ wch }));
  // Фильтр по шапке: бухгалтер сразу отбирает строки по способу, договору, дню.
  ws["!autofilter"] = {
    ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 0, c: head.length - 1 } }),
  };
  return ws;
}

export function cashExportWorkbook(data: CashExport): Buffer {
  const wb = XLSX.utils.book_new();
  const add = (name: string, ws: XLSX.WorkSheet) => XLSX.utils.book_append_sheet(wb, ws, name);

  add(
    E.sheets.days,
    sheet(
      [C.day, C.acceptedKop, C.acceptedCount, C.reversedKop, C.reversedCount, C.netKop],
      [
        ...data.days.map((d) => [
          date(d.day),
          money(d.acceptedKop),
          int(d.acceptedCount),
          money(d.reversedKop),
          int(d.reversedCount),
          money(d.acceptedKop - d.reversedKop),
        ]),
        [
          text(E.totalRow),
          money(sum(data.days, (d) => d.acceptedKop)),
          int(data.days.reduce((s, d) => s + d.acceptedCount, 0)),
          money(sum(data.days, (d) => d.reversedKop)),
          int(data.days.reduce((s, d) => s + d.reversedCount, 0)),
          money(sum(data.days, (d) => d.acceptedKop - d.reversedKop)),
        ],
      ],
      [12, 14, 10, 14, 11, 14],
    ),
  );
  add(
    E.sheets.payments,
    sheet(
      [
        C.paidOn,
        C.time,
        C.contract,
        C.buyer,
        C.amountKop,
        C.method,
        C.kind,
        C.receivedBy,
        C.status,
      ],
      [
        ...data.payments.map((p) => [
          date(p.day),
          text(p.time),
          text(p.contract),
          text(p.buyer),
          money(p.amountKop),
          text(p.method),
          text(p.kind),
          text(p.receivedBy),
          text(p.reversed ? E.paymentReversed : E.paymentOk),
        ]),
        [
          text(E.totalRow),
          text(""),
          text(""),
          text(""),
          money(sum(data.payments, (p) => p.amountKop)),
        ],
      ],
      [12, 7, 11, 28, 13, 26, 16, 20, 13],
    ),
  );
  add(
    E.sheets.reversals,
    sheet(
      [C.reversedOn, C.paidOn, C.contract, C.buyer, C.amountKop, C.reason, C.reversedBy],
      [
        ...data.reversals.map((r) => [
          date(r.day),
          date(r.acceptedDay),
          text(r.contract),
          text(r.buyer),
          money(r.amountKop),
          text(r.reason),
          text(r.by),
        ]),
        [
          text(E.totalRow),
          text(""),
          text(""),
          text(""),
          money(sum(data.reversals, (r) => r.amountKop)),
        ],
      ],
      [12, 12, 11, 28, 13, 36, 20],
    ),
  );
  add(
    E.sheets.adjustments,
    sheet(
      [C.adjustedOn, C.contract, C.buyer, C.adjustment, C.amountKop, C.reason],
      [
        ...data.adjustments.map((a) => [
          date(a.day),
          text(a.contract),
          text(a.buyer),
          text(a.kind),
          money(a.amountKop),
          text(a.reason),
        ]),
        [
          text(E.totalRow),
          text(""),
          text(""),
          text(""),
          money(sum(data.adjustments, (a) => a.amountKop)),
        ],
      ],
      [12, 11, 28, 30, 13, 36],
    ),
  );
  add(
    E.sheets.contracts,
    sheet(
      [
        C.signedOn,
        C.contract,
        C.buyer,
        C.goods,
        C.priceKop,
        C.downKop,
        C.markupKop,
        C.totalKop,
        C.termMonths,
        C.scheduleKind,
        C.remainingKop,
        C.contractStatus,
      ],
      data.contracts.map((c) => [
        date(c.signedOn),
        text(c.number),
        text(c.buyer),
        text(c.goods),
        money(c.priceKop),
        money(c.downKop),
        money(c.markupKop),
        money(c.totalKop),
        int(c.termMonths),
        text(c.scheduleKind),
        money(c.remainingKop),
        text(c.status),
      ]),
      [12, 11, 28, 34, 13, 13, 14, 14, 9, 16, 14, 14],
    ),
  );
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx", compression: true }) as Buffer;
}
