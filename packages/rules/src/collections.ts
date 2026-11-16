// «Кому звонить» и прогноз поступлений (E1.9б, D-084; разбор цикла 7, угол 2,
// и Khyro «С кого начинать»). Порядок очереди, группы возраста долга и глубина
// прогноза — здесь; API сортирует и считает по этим правилам, база — тоже
// (app_rule('collections.…')), экран только показывает. Умолчания без ответа
// владельца, каждое меняется одной строкой:
//
//   «Сначала самые давние»        → COLLECTIONS.priority: "days"
//   «Сначала самые крупные»       → COLLECTIONS.priority: "amount"
//   «Показывать 10 первыми»       → COLLECTIONS.queueSize: 10
//   «Сравнивать с прошлым месяцем» → COLLECTIONS.sparkDays: 30
//   «Группы 1–30, 31–60, 61–90»   → COLLECTIONS.agingBuckets: [30, 60, 90]

export const COLLECTION_PRIORITIES = ["amount_x_days", "days", "amount"] as const;
export type CollectionPriority = (typeof COLLECTION_PRIORITIES)[number];

export const COLLECTIONS = {
  /**
   * Мини-график «Пришло за N дней» на «Сегодня» (цикл 10); пунктиром — прошлые
   * N дней (цикл 11).
   */
  sparkDays: 14,
  /** Порядок «С кого начинать»: сумма просрочки × дни (как у Khyro), дни или сумма. */
  priority: "amount_x_days" as CollectionPriority,
  /**
   * Сколько строк «С кого начинать» видно сразу; остальные — «Показать все · N»
   * на месте, в том же порядке (цикл 11). Прочие очереди — LISTS.previewRows.
   */
  queueSize: 5,
  /** Верхние границы групп возраста долга, дни: 1–7, 8–30, 31–90, больше 90. */
  agingBuckets: [7, 30, 90] as readonly number[],
  /** Прогноз поступлений по графикам: недель вперёд и месяцев вперёд (с текущим). */
  forecastWeeks: 6,
  forecastMonths: 6,
  /** Самый длинный период для списка платежей под столбиком, дней (месяц с запасом). */
  forecastRowsMaxDays: 31,
  /** Столбики прогноза на «Сегодня» — первые N недель; все — на экране «Прогноз». */
  forecastGlanceWeeks: 4,
  /** «Отчёты» (11.11.2026): месяцев поступлений назад (с текущим). */
  reportMonths: 6,
  /** «Платят вовремя»: платежи со сроком за последние N дней. */
  reportOnTimeDays: 90,
  /**
   * Отчёт «Сейфа» (этап 8, FINANCE.md §1.3 «Просрочка по срокам»): люди по дням
   * просрочки — до 2 недель, 15–30 дней, больше месяца. Верхние границы, дни.
   */
  reportOverdueBuckets: [14, 30] as readonly number[],
  /** «Собрали по графику»: сколько людей показать списком, остальные — «и ещё N». */
  reportPeopleShown: 6,
} as const;

/** Вес строки очереди: чем больше, тем раньше звонить. */
export function collectionScore(
  row: { overdueKop: number; overdueDays: number },
  priority: CollectionPriority = COLLECTIONS.priority,
): number {
  switch (priority) {
    case "days":
      return row.overdueDays * 1e12 + row.overdueKop;
    case "amount":
      return row.overdueKop * 1e3 + row.overdueDays;
    case "amount_x_days":
      return row.overdueKop * row.overdueDays;
  }
}

/** Очередь «С кого начинать»: по весу, при равенстве — дольше просрочка, затем номер. */
export function collectionOrder<
  T extends { overdueKop: number; overdueDays: number; number: string },
>(rows: readonly T[], priority: CollectionPriority = COLLECTIONS.priority): T[] {
  return [...rows].sort(
    (a, b) =>
      collectionScore(b, priority) - collectionScore(a, priority) ||
      b.overdueDays - a.overdueDays ||
      a.number.localeCompare(b.number),
  );
}
