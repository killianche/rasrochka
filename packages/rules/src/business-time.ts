// Бизнес-время (04 §10): магазины в Ингушетии, сервер — где угодно (сейчас в
// США). «Сегодня», «просрочено», касса за день, ночной пересчёт и дата
// договора — календарный день в этом поясе. Единственное место, где пояс
// записан: база берёт его из app_business_tz() — тело функции пишет
// runMigrations из этого же модуля (apps/api/src/db/migrate.ts), веб,
// приложения и API — отсюда. Строку пояса вне этого файла ловит
// scripts/check-texts.mjs (pnpm check).
//
// Магазин в другом поясе — пока один пояс на платформу; свой пояс магазина —
// поле orgs и аргумент функций ниже (когда понадобится).

export const BUSINESS_TIME = {
  /** Пояс бизнес-дня (IANA). */
  timeZone: "Europe/Moscow",
  /** Ночной пересчёт просрочки — во столько по бизнес-поясу (таймер демо и прода). */
  overdueRecalcAt: "00:05",
  /** Ночной сброс демо. */
  demoResetAt: "04:00",
  /** Как часто API проверяет, пересчитан ли сегодняшний день (с). */
  catchUpEverySec: 60,
} as const;

const ymd = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIME.timeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Бизнес-день момента `at`, «YYYY-MM-DD». */
export function businessDay(at: Date | string | number): string {
  return ymd.format(new Date(at));
}

/** Сегодня по бизнес-поясу, «YYYY-MM-DD». */
export function businessToday(now: Date = new Date()): string {
  return businessDay(now);
}

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** День ± n календарных дней: «2028-02-28» + 1 → «2028-02-29». */
export function addDays(day: string, n: number): string {
  const m = ISO_DAY.exec(day);
  if (!m) throw new RangeError(`не дата YYYY-MM-DD: ${day}`);
  const at = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + n));
  return at.toISOString().slice(0, 10);
}

/** Сколько дней от `from` до `to` (оба «YYYY-MM-DD»). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
