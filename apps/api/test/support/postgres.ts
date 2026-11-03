// Параметры одноразового PostgreSQL, которые globalSetup передаёт тестам.

export const TEST_TEMPLATE_DB = "rasrochka_template";

export interface TestPostgres {
  host: string;
  port: number;
  superUser: string;
  superPassword: string;
  /** Роль приложения: без BYPASSRLS и не владелец таблиц (создаёт миграция). */
  appUser: string;
  appPassword: string;
  template: string;
}

/** Строка подключения: super — владелец схемы (миграции, данные для тестов), app — роль API. */
export function testDbUrl(pg: TestPostgres, as: "super" | "app", database: string): string {
  const [user, password] =
    as === "super" ? [pg.superUser, pg.superPassword] : [pg.appUser, pg.appPassword];
  return `postgres://${user}:${password}@${pg.host}:${pg.port}/${database}`;
}
