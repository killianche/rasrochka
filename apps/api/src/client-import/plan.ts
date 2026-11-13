// План строк тетради (E2.5, D-121): что загрузится и что исправить. Чистые
// функции без базы: разбор ячеек, проверка рассрочки (график и разнесение —
// ядро), дубли внутри файла, ключ повтора строки. Данные своего магазина
// (клиенты с этими телефонами, уже перенесённые строки) — applyKnown.
import { createHash } from "node:crypto";
import type { ClientImportField, ClientImportIssue } from "@rasrochka/contracts";
import { allocate, CoreError, RUB, schedule, split } from "@rasrochka/core";
import { CLIENTS, CONTRACTS, isForbiddenGoods } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import type { Cell } from "../catalog-import/sheet";
import {
  type FullName,
  normName,
  parseDate,
  parseMoney,
  parsePassport,
  parsePhone,
  parseTerm,
  splitFullName,
} from "./values";

const I = t.clientImport.issue;
const F = t.clientImport.field;

export interface PlannedClient extends FullName {
  phone: string;
  birthDate: string | null;
  passport: { series: string; number: string } | null;
}

export interface PlannedContract {
  /** Ключ повтора строки (уникален в магазине). */
  ref: string;
  terms: {
    cashPrice: number;
    downPayment: number;
    markupAmount: number;
    termMonths: number;
    paymentDay: number;
    firstDueDate: string;
    signedOn: string;
    note: string | null;
  };
  items: Array<{ name: string; qty: number; unitPrice: number }>;
  schedule: Array<{ seq: number; due: string; amount: number }>;
  /** Оплачено по графику до переноса (без взноса) — одной суммой. */
  payment: {
    amount: number;
    paidOn: string;
    allocations: Array<{ seq: number; amount: number }>;
  } | null;
}

export interface PlannedRow {
  /** Номер строки как в Excel. */
  row: number;
  cells: string[];
  issues: ClientImportIssue[];
  status: "ready" | "error" | "existing";
  client: PlannedClient | null;
  contract: PlannedContract | null;
}

export interface PlanInput {
  rows: Cell[][];
  headerIndex: number;
  fields: ReadonlyArray<ClientImportField | null>;
  /** Сегодня по Москве, YYYY-MM-DD. */
  today: string;
}

export interface KnownClient {
  lastName: string;
  firstName: string;
  middleName: string | null;
  hasPassport: boolean;
}

/** Своё магазина: клиенты по телефону и ключи уже перенесённых строк. */
export interface Known {
  clients: Map<string, KnownClient>;
  refs: Set<string>;
}

const CONTRACT_FIELDS: ClientImportField[] = [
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
];

const NUMBER_MAX = 40;

const issue = (
  field: ClientImportField | null,
  code: string,
  text: string,
  level: "error" | "warning" = "error",
): ClientImportIssue => ({
  field,
  code,
  level,
  text,
});

/** Та же дата через k месяцев; день — не больше 28 (D-021). */
function addMonths(iso: string, k: number, day: number): string {
  const [y, m] = iso.split("-").map(Number) as [number, number];
  const index = m - 1 + k;
  const year = y + Math.floor(index / 12);
  const month = (((index % 12) + 12) % 12) + 1;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Фамилия и имя совпали (как norm_name() в базе). */
const samePerson = (a: { last: string; first: string }, b: { last: string; first: string }) =>
  normName(a.last) === normName(b.last) && normName(a.first) === normName(b.first);

/** Первый платёж — не раньше 2000 года и не дальше 400 дней вперёд (import_contract). */
const FIRST_DUE_MIN = "2000-01-01";
const FIRST_DUE_AHEAD_DAYS = 400;
const plusDays = (iso: string, n: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 40);

/** Разобрать строки файла по колонкам. */
export function planRows(input: PlanInput): PlannedRow[] {
  const { rows, headerIndex, fields, today } = input;
  const col = new Map<ClientImportField, number>();
  fields.forEach((f, i) => {
    if (f !== null && !col.has(f)) col.set(f, i);
  });
  const out: PlannedRow[] = [];
  const phones = new Map<string, { row: number; last: string; first: string }>();
  const passports = new Map<string, { row: number; phone: string; last: string }>();
  const refs = new Map<string, number>();

  for (let r = headerIndex + 1; r < rows.length; r++) {
    const line = rows[r] ?? [];
    if (!line.some((c) => c.text !== "")) continue;
    const cell = (f: ClientImportField): Cell => {
      const i = col.get(f);
      return (i === undefined ? undefined : line[i]) ?? { text: "", num: null, error: false };
    };
    const has = (f: ClientImportField) => col.has(f) && cell(f).text.trim() !== "";
    const issues: ClientImportIssue[] = [];
    const row = r + 1;
    const take = <T>(
      f: ClientImportField,
      p: { ok: true; value: T } | { ok: false; text: string },
    ): T | undefined => {
      if (p.ok) return p.value;
      issues.push(issue(f, `${f}Bad`, p.text));
      return undefined;
    };

    // ---------------------------------------------------------- клиент
    let name: FullName | undefined;
    if (col.has("fullName")) {
      const p = splitFullName(cell("fullName").text);
      if (p.ok) name = p.value;
      else issues.push(issue("fullName", has("fullName") ? "nameShort" : "nameMissing", p.text));
    } else {
      const [last = "", first = "", middle = ""] = [
        cell("lastName"),
        cell("firstName"),
        cell("middleName"),
      ].map((c) => c.text.replace(/\s+/g, " ").trim());
      const p = splitFullName(`${last} ${first}`);
      if (last === "" || first === "") issues.push(issue("lastName", "nameMissing", I.nameMissing));
      else if (
        !p.ok ||
        last.length > CLIENTS.nameMax ||
        first.length > CLIENTS.nameMax ||
        middle.length > CLIENTS.nameMax
      ) {
        issues.push(issue("lastName", "nameLong", I.nameLong));
      } else name = { last, first, middle: middle || null };
    }
    const phone = take("phone", parsePhone(cell("phone")));
    const passport = take("passport", parsePassport(cell("passport")));
    const birthDate = take("birthDate", parseDate(cell("birthDate")));
    if (birthDate && (birthDate > today || birthDate < "1900-01-01"))
      issues.push(issue("birthDate", "birthBad", I.birthBad));

    // ---------------------------------------------------------- рассрочка
    let contract: PlannedContract | null = null;
    if (CONTRACT_FIELDS.some(has)) {
      contract = planContract(cell, take, issues, today, phone ?? "");
    }

    const client =
      name && phone !== undefined && passport !== undefined && birthDate !== undefined
        ? { ...name, phone, birthDate, passport }
        : null;

    // ---------------------------------------------------------- дубли в файле
    if (client) {
      const seen = phones.get(client.phone);
      // Один номер — один человек: фамилия и имя (у братьев бывает номер отца).
      if (seen && !samePerson(seen, client)) {
        issues.push(issue("phone", "samePhoneOtherName", I.samePhoneOtherName(seen.row)));
      } else if (!seen) phones.set(client.phone, { row, last: client.last, first: client.first });
      if (client.passport) {
        const key = client.passport.series + client.passport.number;
        const other = passports.get(key);
        if (
          other &&
          (other.phone !== client.phone || normName(other.last) !== normName(client.last))
        ) {
          issues.push(issue("passport", "samePassportOther", I.samePassportOther(other.row)));
        } else if (!other) passports.set(key, { row, phone: client.phone, last: client.last });
      }
    }
    if (contract) {
      const first = refs.get(contract.ref);
      if (first !== undefined) issues.push(issue(null, "duplicateRow", I.duplicateRow(first)));
      else refs.set(contract.ref, row);
    }

    const bad = issues.some((i) => i.level === "error");
    out.push({
      row,
      cells: line.map((c) => c.text),
      issues,
      status: bad ? "error" : "ready",
      client: bad ? null : client,
      contract: bad ? null : contract,
    });
  }
  return out;
}

function planContract(
  cell: (f: ClientImportField) => Cell,
  take: <T>(
    f: ClientImportField,
    p: { ok: true; value: T } | { ok: false; text: string },
  ) => T | undefined,
  issues: ClientImportIssue[],
  today: string,
  phone: string,
): PlannedContract | null {
  const product = cell("product").text.replace(/\s+/g, " ").trim();
  const cash = take("cashPrice", parseMoney(cell("cashPrice")));
  const total = take("totalPrice", parseMoney(cell("totalPrice")));
  const down = take("down", parseMoney(cell("down")));
  const term = take("termMonths", parseTerm(cell("termMonths")));
  const monthly = take("monthly", parseMoney(cell("monthly")));
  const start = take("startDate", parseDate(cell("startDate")));
  const firstGiven = take("firstDue", parseDate(cell("firstDue")));
  const paidGiven = take("paid", parseMoney(cell("paid")));
  const remaining = take("remaining", parseMoney(cell("remaining")));
  const lastPaid = take("lastPaidOn", parseDate(cell("lastPaidOn")));
  const number = cell("number").text.trim();

  const missing: string[] = [];
  if (product === "") missing.push(F.product);
  if (total === null) missing.push(F.totalPrice);
  if (term === null) missing.push(F.termMonths);
  if (firstGiven === null && start === null) missing.push(F.firstDue);
  if (missing.length > 0) {
    issues.push(issue(null, "contractIncomplete", I.contractIncomplete(missing.join(", "))));
    return null;
  }
  if (
    [cash, total, down, term, monthly, start, firstGiven, paidGiven, remaining, lastPaid].includes(
      undefined,
    )
  ) {
    return null;
  }
  // Здесь все разобраны (undefined отсеяны выше).
  const totalKop = total as number;
  const cashKop = (cash as number | null) ?? totalKop;
  const downKop = (down as number | null) ?? 0;
  const n = term as number;
  let ok = true;
  const err = (field: ClientImportField | null, code: string, text: string) => {
    issues.push(issue(field, code, text));
    ok = false;
  };
  if (product.length > CONTRACTS.itemNameMax) err("product", "productBad", I.productBad);
  if (isForbiddenGoods(product)) err("product", "forbiddenGoods", I.forbiddenGoods);
  if (number.length > NUMBER_MAX) err("number", "numberLong", I.numberLong);
  if (cashKop <= 0 || totalKop <= 0)
    err("totalPrice", "totalPriceBad", I.moneyBad(cell("totalPrice").text));
  if (cashKop > totalKop) err("cashPrice", "cashTooBig", I.cashTooBig);
  if (downKop >= cashKop) err("down", "downTooBig", I.downTooBig);

  // Первый платёж: из файла или через месяц от даты договора; день ≤ 28.
  const base = (firstGiven as string | null) ?? addMonths(start as string, 1, 1);
  const rawDay = Number(((firstGiven as string | null) ?? (start as string)).slice(8, 10));
  const day = Math.min(rawDay, CONTRACTS.firstDue.dayMax);
  if (rawDay > day) issues.push(issue("firstDue", "dayMoved", I.dayMoved(rawDay), "warning"));
  const firstDue = `${base.slice(0, 8)}${String(day).padStart(2, "0")}`;
  const signedOn = (start as string | null) ?? minDate(addMonths(firstDue, -1, day), today);
  if (signedOn > today) err("startDate", "futureDate", I.futureDate);
  if (signedOn > firstDue) err("startDate", "startAfterFirst", I.startAfterFirst);
  // Как import_contract в базе: строка падает на проверке, а не при записи.
  if (firstDue < FIRST_DUE_MIN || firstDue > plusDays(today, FIRST_DUE_AHEAD_DAYS)) {
    err("firstDue", "firstDueFar", I.firstDueFar);
  }
  if (!ok) return null;

  // График — ядро: «Платёж в месяц» — обычный, последний добирает остаток.
  const rest = totalKop - downKop;
  let rows: ReturnType<typeof schedule>;
  try {
    if (monthly !== null) {
      const regular = BigInt(monthly as number);
      const last = BigInt(rest) - regular * BigInt(n - 1);
      if (regular <= 0n || last <= 0n || last > regular) {
        err("monthly", "monthlyMismatch", I.monthlyMismatch(monthly as number, rest, n));
        return null;
      }
      rows = schedule({ termMonths: n, regular, last, remaining: BigInt(rest) }, firstDue);
    } else {
      const s = split(BigInt(rest), n, RUB);
      rows = schedule(
        { termMonths: n, regular: s.regular, last: s.last, remaining: BigInt(rest) },
        firstDue,
      );
    }
  } catch (error) {
    if (error instanceof CoreError) {
      err("termMonths", "scheduleBad", error.message);
      return null;
    }
    throw error;
  }

  // Оплачено: из файла или по остатку; сверка с остатком.
  const paid =
    (paidGiven as number | null) ?? (remaining !== null ? rest - (remaining as number) : 0);
  if (paidGiven !== null && remaining !== null && rest - (paidGiven as number) !== remaining) {
    err("remaining", "remainingMismatch", I.remainingMismatch(rest - (paidGiven as number)));
  }
  if (paid < 0 || paid > rest) err("paid", "paidTooBig", I.paidTooBig);
  if (lastPaid !== null && (lastPaid as string) > today)
    err("lastPaidOn", "futureDate", I.futureDate);
  if (lastPaid !== null && (lastPaid as string) < signedOn)
    err("lastPaidOn", "lastPaidBefore", I.lastPaidBefore);
  if (!ok) return null;

  let payment: PlannedContract["payment"] = null;
  if (paid > 0) {
    const a = allocate(rows, BigInt(paid), "fifo").allocations;
    const lastSeq = Math.max(...a.map((x) => x.seq));
    const lastDue = rows.find((x) => x.seq === lastSeq)?.due ?? firstDue;
    const paidOn = (lastPaid as string | null) ?? maxDate(minDate(lastDue, today), signedOn);
    payment = {
      amount: paid,
      paidOn,
      allocations: a.map((x) => ({ seq: x.seq, amount: Number(x.amount) })),
    };
  }

  const ref =
    number !== ""
      ? `n:${number.toLowerCase()}|${phone}`
      : `h:${sha([phone, product.toLowerCase(), totalKop, downKop, n, firstDue].join("|"))}`;
  return {
    ref,
    terms: {
      cashPrice: cashKop,
      downPayment: downKop,
      markupAmount: totalKop - cashKop,
      termMonths: n,
      paymentDay: day,
      firstDueDate: firstDue,
      signedOn,
      note: number !== "" ? t.clientImport.numberNote(number) : null,
    },
    items: [{ name: product, qty: 1, unitPrice: cashKop }],
    schedule: rows.map((x) => ({ seq: x.seq, due: x.due, amount: Number(x.amount) })),
    payment,
  };
}

const minDate = (a: string, b: string) => (a < b ? a : b);
const maxDate = (a: string, b: string) => (a > b ? a : b);

/** Данные своего магазина: уже перенесённые строки и клиенты с этими телефонами. */
export function applyKnown(rows: PlannedRow[], known: Known): PlannedRow[] {
  return rows.map((r) => {
    if (r.status !== "ready" || r.client === null) return r;
    const issues = [...r.issues];
    const k = known.clients.get(r.client.phone);
    if (k && !samePerson({ last: k.lastName, first: k.firstName }, r.client)) {
      const name = [k.lastName, k.firstName, k.middleName].filter(Boolean).join(" ");
      issues.push(issue("phone", "clientOtherName", I.clientOtherName(name)));
      return { ...r, issues, status: "error" as const, client: null, contract: null };
    }
    if (k && r.client.passport && !k.hasPassport) {
      issues.push(issue("passport", "passportNotAdded", I.passportNotAdded, "warning"));
    }
    const existing = r.contract ? known.refs.has(r.contract.ref) : k !== undefined;
    if (existing) issues.push(issue(null, "existing", I.existing, "warning"));
    return { ...r, issues, status: existing ? ("existing" as const) : r.status };
  });
}
