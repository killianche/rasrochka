// Состояние мастера договора (E1.4, D-075). До черновика выбор живёт в адресе
// страницы (переживает перезагрузку и ссылку из калькулятора или карточки
// клиента), после — на сервере: черновик — источник истины. Цену и график
// для итога внизу считает то же ядро, что сервер, — итог не разойдётся.
import {
  CoreError,
  type InstallmentRow,
  type Quote,
  quoteTariff,
  schedule,
  tariffFromKop,
} from "@rasrochka/core";
import {
  CONTRACT_CLAUSES,
  CONTRACTS,
  type ContractClause,
  isForbiddenGoods,
} from "@rasrochka/rules";
import type { ContractCard, ContractDraftBody, TariffDto } from "@/api/adapter";

export const STEPS = [
  "client",
  "goods",
  "terms",
  "guarantors",
  "review",
  "confirm",
  "down",
  "done",
] as const;
export type Step = (typeof STEPS)[number];

export interface Item {
  productId: string | null;
  name: string;
  serial: string | null;
  qty: number;
  unitPriceKop: number;
}

export interface WizardState {
  personId: string | null;
  items: Item[];
  tariffId: string | null;
  termMonths: number | null;
  /** null — наименьший взнос по условиям. */
  downKop: number | null;
  firstDueDate: string;
  clauses: ContractClause[];
}

/** Параметры адреса /contracts/new. */
export interface WizardSearch {
  client?: string;
  items?: string;
  tariff?: string;
  term?: number;
  down?: number;
  due?: string;
  clauses?: string;
  draft?: string;
  step?: Step;
  method?: "call" | "paper";
}

const str = (v: unknown) =>
  typeof v === "string" && v.length > 0 && v.length <= 4000 ? v : undefined;
const int = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : Number.NaN;
  return Number.isSafeInteger(n) && n >= 0 ? n : undefined;
};

/** Адрес — ввод человека: всё лишнее отбрасывается, а не роняет экран. */
export function validateWizardSearch(raw: Record<string, unknown>): WizardSearch {
  const step = STEPS.find((s) => s === raw.step);
  const method = raw.method === "call" || raw.method === "paper" ? raw.method : undefined;
  const out: WizardSearch = {};
  const set = <K extends keyof WizardSearch>(key: K, value: WizardSearch[K] | undefined) => {
    if (value !== undefined) out[key] = value;
  };
  set("client", str(raw.client));
  // Роутер может сам разобрать JSON в адресе — принимаем и строку, и массив.
  set("items", Array.isArray(raw.items) ? str(JSON.stringify(raw.items)) : str(raw.items));
  set("tariff", str(raw.tariff));
  set("term", int(raw.term));
  set("down", int(raw.down));
  set("due", str(raw.due));
  set("clauses", str(raw.clauses));
  set("draft", str(raw.draft));
  set("step", step);
  set("method", method);
  return out;
}

/** Товары в адресе — кратко: [{p,n,q,u,s}]. */
export function encodeItems(items: Item[]): string | undefined {
  if (items.length === 0) return undefined;
  return JSON.stringify(
    items.map((i) => ({
      ...(i.productId ? { p: i.productId } : {}),
      n: i.name,
      q: i.qty,
      u: i.unitPriceKop,
      ...(i.serial ? { s: i.serial } : {}),
    })),
  );
}

export function decodeItems(text: string | undefined): Item[] {
  if (!text) return [];
  try {
    const raw = JSON.parse(text) as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, CONTRACTS.itemsMax).flatMap((x: Record<string, unknown>) =>
      typeof x?.n === "string" && Number.isSafeInteger(x.u) && Number.isSafeInteger(x.q)
        ? [
            {
              productId: typeof x.p === "string" ? x.p : null,
              name: x.n.slice(0, CONTRACTS.itemNameMax),
              serial: typeof x.s === "string" ? x.s.slice(0, CONTRACTS.serialMax) : null,
              qty: Math.min(Math.max(Number(x.q), 1), 99),
              unitPriceKop: Number(x.u),
            },
          ]
        : [],
    );
  } catch {
    return [];
  }
}

/** Сегодня по Москве, YYYY-MM-DD. */
export const mskToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Moscow" }).format(new Date());

/** Первый платёж по умолчанию — через месяц, число ≤ 28 (D-021). */
export function defaultFirstDue(today = mskToday()): string {
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const month = m === 12 ? 1 : m + 1;
  const year = m === 12 ? y + 1 : y;
  return `${year}-${String(month).padStart(2, "0")}-${String(Math.min(d, 28)).padStart(2, "0")}`;
}

/** Дата первого платежа годится: не раньше сегодня и число 1–28. */
export function dueValid(due: string, today = mskToday()): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(due);
  return m !== null && Number(m[3]) >= 1 && Number(m[3]) <= 28 && due >= today;
}

export function stateFromSearch(search: WizardSearch): WizardState {
  const clauses = (search.clauses ?? "")
    .split(",")
    .filter((c): c is ContractClause => (CONTRACT_CLAUSES as readonly string[]).includes(c));
  return {
    personId: search.client ?? null,
    items: decodeItems(search.items),
    tariffId: search.tariff ?? null,
    termMonths: search.term ?? null,
    downKop: search.down ?? null,
    firstDueDate: search.due ?? defaultFirstDue(),
    clauses,
  };
}

export function stateFromCard(card: ContractCard): WizardState {
  return {
    personId: card.client.id,
    items: card.items.map((i) => ({
      productId: i.productId,
      name: i.name,
      serial: i.serial,
      qty: i.qty,
      unitPriceKop: i.unitPriceKop,
    })),
    tariffId: card.tariffId,
    termMonths: card.termMonths,
    downKop: card.downKop,
    firstDueDate: card.firstDueDate,
    clauses: card.clauses,
  };
}

export function searchFromState(s: WizardState): WizardSearch {
  const out: WizardSearch = {};
  if (s.personId) out.client = s.personId;
  const items = encodeItems(s.items);
  if (items) out.items = items;
  if (s.tariffId) out.tariff = s.tariffId;
  if (s.termMonths !== null) out.term = s.termMonths;
  if (s.downKop !== null) out.down = s.downKop;
  out.due = s.firstDueDate;
  if (s.clauses.length > 0) out.clauses = s.clauses.join(",");
  return out;
}

export const itemsTotalKop = (items: Item[]) =>
  items.reduce((sum, i) => sum + i.unitPriceKop * i.qty, 0);

export const forbiddenItem = (items: Item[]) => items.find((i) => isForbiddenGoods(i.name)) ?? null;

export interface LiveQuote {
  quote: Quote;
  rows: InstallmentRow[];
}

/** Итог и график ядром — тем же расчётом, что на сервере (contracts/pricing.ts). */
export function liveQuote(
  tariff: TariffDto | undefined,
  s: WizardState,
): { ok: true; value: LiveQuote } | { ok: false; message: string } | null {
  const price = itemsTotalKop(s.items);
  if (!tariff || s.termMonths === null || price <= 0) return null;
  try {
    const quote = quoteTariff(tariffFromKop(tariff), {
      price: BigInt(price),
      termMonths: s.termMonths,
      ...(s.downKop === null ? {} : { down: BigInt(s.downKop) }),
    });
    return {
      ok: true,
      value: { quote, rows: dueValid(s.firstDueDate) ? schedule(quote, s.firstDueDate) : [] },
    };
  } catch (error) {
    if (error instanceof CoreError) return { ok: false, message: error.message };
    throw error;
  }
}

/** Тело черновика для API: взнос — как посчитало ядро (наименьший, если не выбран). */
export function draftBody(
  s: WizardState,
  quote: Quote,
  overrideReason: string | null,
): ContractDraftBody {
  return {
    personId: s.personId as string,
    tariffId: s.tariffId as string,
    items: s.items.map((i) => ({
      productId: i.productId,
      name: i.name,
      serial: i.serial,
      qty: i.qty,
      unitPriceKop: i.unitPriceKop,
    })),
    termMonths: quote.termMonths,
    downKop: Number(quote.down),
    firstDueDate: s.firstDueDate,
    clauses: s.clauses,
    ...(overrideReason ? { overrideReason } : {}),
  };
}

/** На каком шаге продолжать черновик или договор на подписи. */
export function resumeStep(card: ContractCard): Step {
  if (card.status === "active" || card.status === "completed") return "done";
  if (card.status === "awaiting_signature") {
    return card.confirmedByClient || card.confirmationMethod === "paper" ? "down" : "confirm";
  }
  return "review";
}
