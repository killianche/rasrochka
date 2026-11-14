// Точка входа: конфиг из окружения → проверка роли базы → listen.
// Сервер не стартует, если подключён ролью, на которую не действует RLS.

import { ONLINE_PAY } from "@rasrochka/rules";
import { buildApp } from "./app";
import { type Config, loadConfig } from "./config";
import { type OverdueClock, startOverdueClock } from "./db/overdue-clock";
import { createPool } from "./db/pool";
import { checkDbRole } from "./db/rls";
import { createLogger } from "./logger";

function loadConfigOrExit(): Config {
  try {
    return loadConfig();
  } catch (error) {
    // Уровень логов — тоже из конфига, который не прочитался: пишем с умолчанием.
    createLogger({ LOG_LEVEL: "info" }).fatal({ err: error }, "API не запущен");
    process.exit(1);
  }
}

const config = loadConfigOrExit();
const logger = createLogger(config);
const pool = createPool(config.DATABASE_URL);
// Обрыв простаивающего соединения (база перезапустилась) не должен ронять процесс.
pool.on("error", (error) => logger.error({ err: error }, "соединение с базой оборвалось"));

async function stop(details: object, message: string): Promise<never> {
  logger.fatal(details, message);
  await pool.end();
  process.exit(1);
}

// Без проверки роли не стартуем: база недоступна — перезапуск, а не работа вслепую.
const problems = await checkDbRole(pool).catch((error: unknown) =>
  stop({ err: error }, "API не запущен: не удалось проверить роль базы"),
);
if (problems.length > 0) {
  await stop({ problems }, "API не запущен: роль базы такова, что RLS на неё не действует");
}

const app = buildApp({ config, pool, logger });

let clock: OverdueClock | null = null;
let reconcile: NodeJS.Timeout | null = null;
async function shutdown(signal: string): Promise<void> {
  app.log.info({ signal }, "остановка API");
  clock?.stop();
  if (reconcile) clearInterval(reconcile);
  await app.close();
  await pool.end();
}
process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));

await app.listen({ port: config.PORT, host: config.HOST });
// Фото по ссылкам из загруженных файлов — фоновая очередь в этом же процессе.
app.photoImporter.start();
// Push из очереди: новая заявка — сразу, отложенное тихими часами — по таймеру (D-131).
app.pushDispatcher.start();
// Просрочка нового бизнес-дня — не только по ночному таймеру (В-7).
clock = startOverdueClock(pool, app.log);
// Сверка онлайн-оплаты (D-135): уведомление могло не дойти — висящие попытки
// спрашиваем у провайдера сами.
reconcile = setInterval(() => {
  void app.onlinePay
    .reconcile()
    .then((r) => r.checked > 0 && app.log.info(r, "сверка онлайн-оплаты"))
    .catch((e: unknown) => app.log.warn({ err: e }, "сверка онлайн-оплаты"));
}, ONLINE_PAY.reconcile.afterMinutes * 60_000);
reconcile.unref();
