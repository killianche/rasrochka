// Порядок «списком» в «Покупателях» (D-156): вместо страниц «Все рассрочки списком»
// и «Все покупатели списком» — те же договоры стопок, отсортированные на месте.
import { describe, expect, it } from "vitest";
import { type SortableContract, sortContracts } from "./contract-sort";

const c = (id: string, patch: Partial<SortableContract> = {}): SortableContract => ({
  id,
  status: "active",
  client: { lastName: id, firstName: "" },
  overdueKop: 0,
  overdueDays: 0,
  remainingKop: 0,
  nextDueDate: null,
  paymentsLeft: 5,
  ...patch,
});
const ids = (list: readonly SortableContract[]) => list.map((x) => x.id);

describe("sortContracts", () => {
  const rows = [
    c("Борисов", { nextDueDate: "2026-12-01", remainingKop: 900, paymentsLeft: 1 }),
    c("Алиев", { overdueKop: 100, overdueDays: 40, nextDueDate: "2026-10-01", remainingKop: 100 }),
    c("Гаев", { overdueKop: 5_000, overdueDays: 5, nextDueDate: "2026-11-10", remainingKop: 500 }),
    c("Вагапов", { nextDueDate: "2026-11-20", remainingKop: 50, paymentsLeft: 3 }),
    c("Дзейтов", { status: "completed", paymentsLeft: 0 }),
  ];

  it("по сроку: сначала должники по сумме × дни (D-084), потом ближайший платёж, закрытые в конце", () => {
    expect(ids(sortContracts(rows, "due"))).toEqual([
      "Гаев",
      "Алиев",
      "Вагапов",
      "Борисов",
      "Дзейтов",
    ]);
  });

  it("дольше просрочка: по дням, потом остальные по сроку", () => {
    expect(ids(sortContracts(rows, "late")).slice(0, 2)).toEqual(["Алиев", "Гаев"]);
  });

  it("больше остаток: по остатку, по убыванию", () => {
    expect(ids(sortContracts(rows, "remaining")).slice(0, 4)).toEqual([
      "Борисов",
      "Гаев",
      "Алиев",
      "Вагапов",
    ]);
  });

  it("скоро закроют: меньше всего платежей осталось; закрытые — в конце", () => {
    expect(ids(sortContracts(rows, "soon")).slice(0, 2)).toEqual(["Борисов", "Вагапов"]);
    expect(ids(sortContracts(rows, "soon")).at(-1)).toBe("Дзейтов");
  });

  it("по имени: по алфавиту, по-русски", () => {
    expect(ids(sortContracts(rows, "name"))).toEqual([
      "Алиев",
      "Борисов",
      "Вагапов",
      "Гаев",
      "Дзейтов",
    ]);
  });

  it("не меняет исходный массив", () => {
    const copy = [...rows];
    sortContracts(rows, "name");
    expect(rows).toEqual(copy);
  });
});
