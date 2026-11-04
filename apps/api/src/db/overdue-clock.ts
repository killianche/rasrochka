// Догон ночного пересчёта просрочки (цикл 6, В-7): раз в BUSINESS_TIME.catchUpEverySec
// API спрашивает базу, пересчитан ли сегодняшний бизнес-день, и пересчитывает,
// если нет (app_overdue_catch_up, 0022: замок — один пересчёт на день при любом
// числе копий API). Таймер systemd в 00:05 остаётся; если он не сработал —
// просрочка всё равно появится через минуту после полуночи, а не завтра.
import { BUSINESS_TIME } from "@rasrochka/rules";
import type pg from "pg";

export interface OverdueClock {
  /** Один шаг: пересчитано договоров, -1 — сегодня уже пересчитано. */
  tick(): Promise<number>;
  /** Первый шаг — сразу при запуске. */
  first: Promise<number>;
  stop(): void;
}

export function startOverdueClock(
  pool: pg.Pool,
  log: { info: (o: object, m: string) => void; error: (o: object, m: string) => void },
  everySec: number = BUSINESS_TIME.catchUpEverySec,
): OverdueClock {
  let running = false;
  const tick = async (): Promise<number> => {
    if (running) return -1;
    running = true;
    try {
      const { rows } = await pool.query<{ n: number }>("select public.app_overdue_catch_up() as n");
      const n = Number(rows[0]?.n ?? -1);
      if (n >= 0) log.info({ contracts: n }, "просрочка: пересчитан новый бизнес-день");
      return n;
    } catch (error) {
      log.error({ err: error }, "просрочка: догон пересчёта не удался");
      return -1;
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => void tick(), everySec * 1000);
  timer.unref();
  const first = tick();
  return { tick, first, stop: () => clearInterval(timer) };
}
