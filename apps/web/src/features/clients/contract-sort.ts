// Порядок «списком» в «Покупателях» (владелец 16.11.2026, D-156; порядки — разбор
// хозяина за прилавком): те же договоры, что в стопках, одной лентой. Деньги
// сравниваются целыми копейками; сумма × дни — как «С кого начинать» (D-084).

export type ContractSort = "due" | "late" | "remaining" | "soon" | "name";

/** Порядки в меню — сверху вниз. */
export const CONTRACT_SORTS: readonly ContractSort[] = ["due", "late", "remaining", "soon", "name"];

export interface SortableContract {
  id: string;
  status: string;
  client: { lastName: string; firstName: string };
  overdueKop: number;
  overdueDays: number;
  remainingKop: number;
  nextDueDate: string | null;
  paymentsLeft: number;
}

type Cmp = (a: SortableContract, b: SortableContract) => number;

const byName: Cmp = (a, b) =>
  `${a.client.lastName} ${a.client.firstName}`.localeCompare(
    `${b.client.lastName} ${b.client.firstName}`,
    "ru",
  );
/** Действующие раньше закрытых и ждущих подписи. */
const activeFirst: Cmp = (a, b) => Number(b.status === "active") - Number(a.status === "active");
const lateFirst: Cmp = (a, b) => Number(b.overdueKop > 0) - Number(a.overdueKop > 0);
/** Вес долга: сумма × дни (D-084). Копейки × дни укладываются в Number без потерь. */
const weight = (c: SortableContract) => c.overdueKop * Math.max(1, c.overdueDays);
const byNextDue: Cmp = (a, b) =>
  a.nextDueDate === b.nextDueDate
    ? 0
    : a.nextDueDate === null
      ? 1
      : b.nextDueDate === null
        ? -1
        : a.nextDueDate < b.nextDueDate
          ? -1
          : 1;

const chain =
  (...cmps: Cmp[]): Cmp =>
  (a, b) => {
    for (const cmp of cmps) {
      const r = cmp(a, b);
      if (r !== 0) return r;
    }
    return 0;
  };

const ORDER: Record<ContractSort, Cmp> = {
  due: chain(activeFirst, lateFirst, (a, b) => weight(b) - weight(a), byNextDue, byName),
  late: chain(
    activeFirst,
    lateFirst,
    (a, b) => b.overdueDays - a.overdueDays,
    (a, b) => b.overdueKop - a.overdueKop,
    byNextDue,
    byName,
  ),
  remaining: chain(activeFirst, (a, b) => b.remainingKop - a.remainingKop, byName),
  soon: chain(activeFirst, (a, b) => a.paymentsLeft - b.paymentsLeft, byNextDue, byName),
  name: byName,
};

export function sortContracts<T extends SortableContract>(
  items: readonly T[],
  sort: ContractSort,
): T[] {
  return [...items].sort(ORDER[sort]);
}
