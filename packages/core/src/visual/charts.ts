// «Сегодня» и мини-графики (цикл 10): доля «пришло из ждём», точки мини-графика.
// Чистые функции — рисуют веб и приложения.

export interface DayProgress {
  /** 0…1: пришло из ждали сегодня. */
  fraction: number;
  /** none — сегодня никто не должен; partial — пришло не всё; all — всё пришло. */
  state: "none" | "partial" | "all";
}

export function dayProgress(receivedKop: number, expectedKop: number): DayProgress {
  if (expectedKop <= 0) return { fraction: receivedKop > 0 ? 1 : 0, state: "none" };
  const fraction = Math.min(1, Math.max(0, receivedKop / expectedKop));
  return { fraction, state: fraction >= 1 ? "all" : "partial" };
}

export interface Sparkline {
  /** [x, y] в рамке width × height; y = 0 — верх (максимум). */
  points: [number, number][];
  /** Ломаная для SVG `d`. */
  path: string;
  max: number;
  total: number;
  /** Все значения 0 — не рисуем «график из нулей», а пишем текст. */
  empty: boolean;
}

export function sparkline(
  values: readonly number[],
  width: number,
  height: number,
  /** Общая высота для двух рядов (sparklinePair); по умолчанию — свой максимум. */
  scaleMax?: number,
): Sparkline {
  const max = scaleMax ?? Math.max(0, ...values);
  const total = values.reduce((s, v) => s + v, 0);
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  const points = values.map(
    (v, i) => [i * step, max > 0 ? height - (v / max) * height : height] as [number, number],
  );
  const path = points
    .map(
      ([x, y], i) =>
        `${i === 0 ? "M" : "L"}${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`,
    )
    .join(" ");
  return { points, path, max, total, empty: max === 0 };
}

/**
 * Мини-график с прошлым периодом (цикл 11): оба ряда на одной высоте, чтобы
 * пунктир прошлого и линия текущего сравнивались глазом. Прошлый весь нулевой —
 * null: пунктир по дну ничего не говорит.
 */
export function sparklinePair(
  current: readonly number[],
  previous: readonly number[],
  width: number,
  height: number,
): { current: Sparkline; previous: Sparkline | null } {
  const max = Math.max(0, ...current, ...previous);
  const prev = sparkline(previous, width, height, max);
  return {
    current: sparkline(current, width, height, max),
    previous: prev.total > 0 ? prev : null,
  };
}

export interface PeriodChange {
  /** up/down/same — есть с чем сравнить; new — раньше было 0; none — оба 0. */
  kind: "up" | "down" | "same" | "new" | "none";
  /** Целая доля изменения от прошлого периода (12 → «+12 %»); null — не с чем сравнить. */
  share: number | null;
}

/** Изменение к прошлому периоду: «+12 % к прошлым двум неделям» (без слова «процент»). */
export function periodChange(current: number, previous: number): PeriodChange {
  if (previous <= 0) return { kind: current > 0 ? "new" : "none", share: null };
  const share = Math.round((Math.abs(current - previous) / previous) * 100);
  if (share === 0) return { kind: "same", share: 0 };
  return { kind: current > previous ? "up" : "down", share };
}

export interface BarInput {
  key: string;
  amountKop: number;
  count: number;
}

export interface Bar extends BarInput {
  /** 0…1 от самого большого столбика. */
  fraction: number;
  /** Ничего за период — пустой столбик с подписью, а не «0 ₽ · 0 платежей». */
  empty: boolean;
}

/**
 * Столбики (прогноз «Придёт по графику», цикл 11): доля от максимума; крошечный
 * ненулевой столбик не исчезает (minFraction). Суммы не меняются — сумма
 * столбиков равна сумме периодов.
 */
export function bars(
  periods: readonly BarInput[],
  { minFraction = 0 }: { minFraction?: number } = {},
): { bars: Bar[]; totalKop: number; maxKop: number; empty: boolean } {
  const maxKop = Math.max(0, ...periods.map((p) => p.amountKop));
  return {
    bars: periods.map((p) => {
      const raw = maxKop > 0 ? p.amountKop / maxKop : 0;
      return {
        ...p,
        fraction: p.amountKop > 0 ? Math.max(minFraction, raw) : 0,
        empty: p.amountKop <= 0,
      };
    }),
    totalKop: periods.reduce((s, p) => s + p.amountKop, 0),
    maxKop,
    empty: maxKop === 0,
  };
}

/** Полоски «кто сколько принял»: длина — доля от лучшего, порядок — как пришёл. */
export function barList<T extends { amountKop: number }>(
  rows: readonly T[],
): (T & { fraction: number })[] {
  const max = Math.max(0, ...rows.map((r) => r.amountKop));
  return rows.map((r) => ({ ...r, fraction: max > 0 ? r.amountKop / max : 0 }));
}

export interface AgingBucket {
  fromDays: number;
  toDays: number | null;
  amountKop: number;
  contracts: number;
}

/**
 * «Возраст долга» одной полосой (цикл 11): части 1–7 / 8–30 / 31–90 / больше 90;
 * пустые не показываются; level — место группы (0 — самая свежая), по нему
 * цвет нарастает, даже если соседних частей нет.
 */
export function agingBar(buckets: readonly AgingBucket[]): {
  segments: (AgingBucket & { fraction: number; level: number })[];
  totalKop: number;
  empty: boolean;
} {
  const totalKop = buckets.reduce((s, b) => s + b.amountKop, 0);
  const segments = buckets
    .map((b, level) => ({ ...b, level, fraction: totalKop > 0 ? b.amountKop / totalKop : 0 }))
    .filter((b) => b.amountKop > 0);
  return { segments, totalKop, empty: totalKop === 0 };
}

export interface StatTile {
  /** Последний период (эта неделя). */
  value: number;
  previous: number | null;
  change: PeriodChange;
  spark: Sparkline;
  /** Меньше двух периодов с движением — пишем «Пока мало данных», а не график из нулей. */
  enoughData: boolean;
}

/** Плитка обзора: число, изменение к прошлому периоду, мини-график всего ряда. */
export function statTile(series: readonly number[], width: number, height: number): StatTile {
  const value = series.at(-1) ?? 0;
  const previous = series.length > 1 ? (series.at(-2) ?? 0) : null;
  return {
    value,
    previous,
    change: periodChange(value, previous ?? 0),
    spark: sparkline(series, width, height),
    enoughData: series.filter((v) => v > 0).length >= 2,
  };
}
