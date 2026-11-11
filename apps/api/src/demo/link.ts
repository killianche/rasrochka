// Вход по демо-ссылке сразу на нужную страницу (цикл 10): /demo/<кто>?to=<путь>.
// Только демо (DEMO_LOGIN=1): маршрут /v1/auth/demo-login есть только там.
//
// `to` — только внутренний путь кабинета или приложения: начинается с одного
// «/», без схемы, без «//» и «\», без чужого домена и управляющих символов;
// иначе — null (человек просто входит на главную). Номера договоров и id
// людей меняются при ночном сбросе, поэтому в пути можно писать
// {contract:Т-000017} и {client:Цечоев} — сервер подставит id в магазине входа
// (или среди договоров покупателя). Не нашёл — null.
import { sql } from "drizzle-orm";
import type { DbTx } from "../db/client";

export const DEMO_TARGET_MAX = 300;
const BASE = "https://demo-target.invalid";
// Управляющие символы и обратная косая — признак попытки обмануть разбор адреса.
// biome-ignore lint/suspicious/noControlCharactersInRegex: ищем именно их
const BAD = /[\u0000-\u001f\u007f\\]/;

/** Внутренний путь или null. Возвращает нормализованный путь (pathname + search + hash). */
export function safeInternalPath(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > DEMO_TARGET_MAX) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  for (const s of [raw, decoded]) {
    if (
      !s.startsWith("/") ||
      s.startsWith("//") ||
      BAD.test(s) ||
      /^\/[a-z][a-z0-9+.-]*:/i.test(s)
    ) {
      return null;
    }
  }
  let url: URL;
  try {
    url = new URL(raw, BASE);
  } catch {
    return null;
  }
  if (url.origin !== BASE || url.username || url.password) return null;
  // Петля «демо-вход → демо-вход» не нужна.
  if (url.pathname === "/demo" || url.pathname.startsWith("/demo/")) return null;
  // Разбор схлопывает «.» и «..»: «/.//evil.com» → «//evil.com» — проверяем и
  // нормализованный результат (ревью цикла 10, п. 1).
  const out = `${url.pathname}${url.search}${url.hash}`;
  if (!out.startsWith("/") || out.startsWith("//") || BAD.test(out)) return null;
  return out;
}

const PLACEHOLDER = /\{(contract|client):([^{}/?#]{1,60})\}/g;

/**
 * Путь после демо-входа: проверка и подстановка {contract:…} и {client:…}.
 * Вызывается в транзакции входа с контекстом RLS этого входа (магазин или
 * покупатель) — найти можно только своё.
 */
export async function resolveDemoTarget(
  tx: DbTx,
  raw: unknown,
  scope: { surface: "business"; orgId: string } | { surface: "client" },
): Promise<string | null> {
  const path = safeInternalPath(raw);
  if (path === null) return null;
  const readable = decodeURI(path);
  let out = readable;
  for (const m of readable.matchAll(PLACEHOLDER)) {
    const [whole, kind, value] = m;
    if (whole === undefined || value === undefined) return null;
    let id: string | undefined;
    if (kind === "contract") {
      const { rows } = await tx.execute<{ id: string }>(
        scope.surface === "business"
          ? sql`select id from public.contracts where org_id = ${scope.orgId}::uuid and number = ${value} limit 1`
          : sql`select id from public.contracts where person_id = public.app_person() and number = ${value} limit 1`,
      );
      id = rows[0]?.id;
    } else if (scope.surface === "business") {
      // Персоны роль API читает только функциями базы (0014): поиск клиента магазина.
      const { rows } = await tx.execute<{ person_id: string; last_name: string }>(
        sql`select person_id, last_name from public.org_client_list(${value}, 20, 0, null)`,
      );
      id = rows.find((r) => r.last_name === value)?.person_id;
    }
    if (id === undefined) return null;
    out = out.replace(whole, id);
  }
  // Подстановки — только uuid: после них путь снова проверяется целиком.
  return safeInternalPath(encodeURI(out));
}
