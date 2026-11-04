// Ночной пересчёт просрочки (04 §9.1, D-076): выводимые поля всех действующих
// договоров — функцией базы app_overdue_nightly(). Без своего демона: запуск
// по расписанию (таймер systemd в 00:05 по Москве).
//   pnpm --filter @rasrochka/api overdue:nightly   (DATABASE_URL — роль app_api)
import pg from "pg";

const url = process.env.DATABASE_URL;
if (url === undefined) throw new Error("нужен DATABASE_URL");
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  const started = Date.now();
  const { rows } = await client.query<{ n: number }>("select public.app_overdue_nightly() as n");
  console.log(`ночной пересчёт: договоров ${rows[0]?.n ?? 0}, ${Date.now() - started} мс`);
} finally {
  await client.end();
}
