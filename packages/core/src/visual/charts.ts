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

export function sparkline(values: readonly number[], width: number, height: number): Sparkline {
  const max = Math.max(0, ...values);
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
