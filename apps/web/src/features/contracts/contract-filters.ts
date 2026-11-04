// Фильтры списка договоров (E1.5) — в адресе страницы: ссылкой можно
// поделиться, «Назад» возвращает к тому же списку.
//   /contracts?q=Аушев&status=active&overdue=1&seller=<id>&from=2026-11-01&to=2026-11-30
import { CONTRACT_STATUSES } from "@rasrochka/rules";
import type { ContractFilters, ContractStatusFilter } from "@/api/adapter";

export interface ContractsSearch {
  q?: string;
  status?: ContractStatusFilter;
  overdue?: "1";
  seller?: string;
  from?: string;
  to?: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateContractsSearch(raw: Record<string, unknown>): ContractsSearch {
  const out: ContractsSearch = {};
  if (typeof raw.q === "string" && raw.q.trim() !== "") out.q = raw.q.slice(0, 100);
  const status = CONTRACT_STATUSES.find((s) => s === raw.status);
  if (status) out.status = status;
  if (raw.overdue === "1" || raw.overdue === 1) out.overdue = "1";
  if (typeof raw.seller === "string" && UUID.test(raw.seller)) out.seller = raw.seller;
  if (typeof raw.from === "string" && DATE.test(raw.from)) out.from = raw.from;
  if (typeof raw.to === "string" && DATE.test(raw.to)) out.to = raw.to;
  return out;
}

export function filtersOf(search: ContractsSearch): ContractFilters {
  return {
    q: search.q,
    status: search.status ?? null,
    overdue: search.overdue === "1",
    seller: search.seller,
    from: search.from,
    to: search.to,
  };
}

/** Есть ли фильтр, кроме поиска (для «Сбросить» и раскрытых фильтров на телефоне). */
export const hasFilters = (s: ContractsSearch) =>
  Boolean(s.status || s.overdue || s.seller || s.from || s.to);
