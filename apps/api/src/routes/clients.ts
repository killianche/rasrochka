// Клиенты магазина (E1.3, D-074; docs/12 §3.2). Всё — функциями базы
// (0014): create_client, link_client, org_client_list, org_client_card,
// org_client_passport, org_client_set_note. Паспорт шифрует и расшифровывает
// API (PassportVault), база хранит шифртекст, HMAC и 4 последние цифры.

import { randomUUID } from "node:crypto";
import {
  clientCardSchema,
  clientCreateBodySchema,
  clientCreatedResponseSchema,
  clientLinkBodySchema,
  clientListQuerySchema,
  clientListResponseSchema,
  clientNoteBodySchema,
  clientStopBodySchema,
  clientWhatsappBodySchema,
  passportResponseSchema,
} from "@rasrochka/contracts";
import { CLIENT_LETTER_ORDER, CLIENTS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { normalizePhone } from "../auth/phone";
import { loadDebts, NO_DEBT } from "../clients/debts";
import { historyOf, loadMarks, markOf, NO_MARK } from "../clients/marks";
import { loadWhatsapps, whatsappOf } from "../clients/whatsapp";
import { normalizePassport, type PassportVault, passportQuery } from "../crypto/passport";
import type { DbTx } from "../db/client";
import { sqlState } from "../db/sql-state";
import { ApiError, errorResponseSchema } from "../http/errors";
import { BEARER } from "./auth";

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
  409: errorResponseSchema,
  429: errorResponseSchema,
  503: errorResponseSchema,
} as const;

const idParams = z.object({ personId: z.uuid() });

interface CardRow {
  person_id: string;
  last_name: string;
  first_name: string;
  middle_name: string | null;
  birth_date: string | null;
  phone: string | null;
  address: string | null;
  passport_tail: string | null;
  note: string | null;
  created_at: Date | string;
  created_here: boolean;
}

const iso = (at: Date | string) => new Date(at).toISOString();
const masked = (tail: string | null) => (tail === null ? null : t.clients.passportMask(tail));

function toCard(r: CardRow) {
  return {
    id: r.person_id,
    lastName: r.last_name,
    firstName: r.first_name,
    middleName: r.middle_name,
    phone: r.phone,
    passportMasked: masked(r.passport_tail),
    createdAt: iso(r.created_at),
    birthDate: r.birth_date,
    address: r.address,
    note: r.note,
    createdHere: r.created_here,
  };
}

async function card(tx: DbTx, personId: string) {
  const { rows } = await tx.execute<CardRow & Record<string, unknown>>(
    sql`select * from public.org_client_card(${personId}::uuid)`,
  );
  const row = rows[0];
  if (row === undefined) throw new ApiError(404, "client.not_found", t.api.clients.notFound);
  return {
    ...toCard(row),
    whatsapp: (await loadWhatsapps(tx, [personId])).get(personId) ?? null,
    mark: await markOf(tx, personId),
    history: await historyOf(tx, personId),
    debt: (await loadDebts(tx, [personId])).get(personId) ?? NO_DEBT,
  };
}

/** Строка списка клиентов (org_client_list). */
interface ListRow extends Record<string, unknown> {
  person_id: string;
  last_name: string;
  first_name: string;
  middle_name: string | null;
  phone: string | null;
  passport_tail: string | null;
  created_at: Date | string;
  total: string | number;
}
/** Больше функция базы за раз не отдаёт (0014). */
const LIST_CHUNK = 200;

/** Отказы функций базы — в ответы API. */
function rethrow(error: unknown): never {
  switch (sqlState(error)) {
    case "42501":
      throw new ApiError(403, "org.read_only", t.api.clients.notAllowed);
    case "RS403":
      throw new ApiError(403, "client.passport_not_own", t.api.clients.passportNotOwn);
    case "22023":
      throw new ApiError(400, "client.invalid", t.api.clients.fieldInvalid);
    case "RS410":
      throw new ApiError(409, "client.passport_taken", t.api.clients.passportTaken);
    case "RS429":
      throw new ApiError(429, "client.limit", t.api.clients.createLimit);
    case "RSS02":
      throw new ApiError(400, "client.stop_invalid", t.api.clients.stopInvalid);
    case "RSS03":
      throw new ApiError(404, "client.not_found", t.api.clients.notFound);
    default:
      throw error;
  }
}

const phoneOf = (raw: string) => {
  const phone = normalizePhone(raw);
  if (phone === null) {
    throw new ApiError(400, "person.phone_invalid", t.api.persons.phoneInvalid, [
      { field: "body.phone", message: t.api.auth.phoneFieldHint },
    ]);
  }
  return phone;
};

export const clientRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  vault: PassportVault | null;
}> = async (app, { authenticate, vault }) => {
  app.addHook("onRequest", authenticate);

  const needVault = () => {
    if (vault === null) {
      throw new ApiError(503, "client.vault_unavailable", t.api.clients.vaultUnavailable);
    }
    return vault;
  };

  app.get(
    "/org/clients",
    {
      config: { action: "clients.view" },
      schema: {
        operationId: "listClients",
        tags: ["clients"],
        summary:
          "Клиенты магазина: поиск по ФИО (Ӏ = I = 1 = l), цифрам телефона и серии с номером паспорта",
        security: BEARER,
        querystring: clientListQuerySchema,
        response: { 200: clientListResponseSchema, ...errors },
      },
    },
    async (request) => {
      const { q, offset, letter, sort } = request.query;
      // Серия и номер паспорта целиком — ещё и по хэшу (11.11.2026, 0049).
      const passport = vault ? passportQuery(q) : null;
      const passportHash = passport && vault ? vault.hash(passport.series, passport.number) : null;
      const rows = await request.withRls(async (tx) => {
        // Все клиенты поиска (страницами функции базы) — буква считается одним
        // запросом фактов на весь список: фильтр, сортировка и счётчики честные.
        const all: ListRow[] = [];
        for (let from = 0; from < CLIENTS.markScanMax; from += LIST_CHUNK) {
          const res = await tx.execute<ListRow>(
            sql`select * from public.org_client_list(${q ?? null}, ${LIST_CHUNK}, ${from}, ${passportHash}::bytea)`,
          );
          all.push(...res.rows);
          if (res.rows.length < LIST_CHUNK) break;
        }
        const marks = await loadMarks(
          tx,
          null,
          all.map((r) => r.person_id),
        );
        return all.map((r) => ({ row: r, mark: marks.get(r.person_id) ?? NO_MARK }));
      });
      const letters = { A: 0, B: 0, V: 0, N: 0, stop: 0 };
      for (const { mark } of rows) {
        letters[mark.letter] += 1;
        if (mark.stop) letters.stop += 1;
      }
      const picked = rows.filter(({ mark }) =>
        letter === undefined
          ? true
          : letter === "stop"
            ? mark.stop !== null
            : mark.letter === letter,
      );
      if (sort === "letter") {
        // «Не оформлять» — первыми, затем В, Б, Н, А; внутри — как пришли (новые выше).
        picked.sort(
          (x, y) =>
            Number(y.mark.stop !== null) - Number(x.mark.stop !== null) ||
            CLIENT_LETTER_ORDER[x.mark.letter] - CLIENT_LETTER_ORDER[y.mark.letter],
        );
      }
      const page = picked.slice(offset, offset + CLIENTS.pageSize);
      // Долг — только строкам страницы, одним запросом (цикл 12, А-3).
      const debts = await request.withRls((tx) =>
        loadDebts(
          tx,
          page.map(({ row }) => row.person_id),
        ),
      );
      return {
        items: page.map(({ row: r, mark }) => ({
          id: r.person_id,
          lastName: r.last_name,
          firstName: r.first_name,
          middleName: r.middle_name,
          phone: r.phone,
          passportMasked: masked(r.passport_tail),
          createdAt: iso(r.created_at),
          mark,
          debt: debts.get(r.person_id) ?? NO_DEBT,
        })),
        total: picked.length,
        pageSize: CLIENTS.pageSize,
        letters,
      };
    },
  );

  app.post(
    "/org/clients",
    {
      config: { action: "clients.create" },
      schema: {
        operationId: "createClient",
        tags: ["clients"],
        summary: "Завести нового клиента: человек, телефон и карточка магазина одной транзакцией",
        security: BEARER,
        body: clientCreateBodySchema,
        response: { 201: clientCreatedResponseSchema, ...errors },
      },
    },
    async (request, reply) => {
      const body = request.body;
      const phone = phoneOf(body.phone);
      const whatsapp = whatsappOf(body.whatsapp);
      const id = randomUUID();
      let enc: Buffer | null = null;
      let hash: Buffer | null = null;
      let tail: string | null = null;
      if (body.passport) {
        const v = needVault();
        const data = normalizePassport(body.passport);
        enc = v.seal(id, data);
        hash = v.hash(data.series, data.number);
        tail = data.number.slice(-4);
      }
      const result = await request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ outcome: string }>(
            sql`select public.create_client(${id}::uuid, ${body.lastName}, ${body.firstName},
                  ${body.middleName ?? null}, ${body.birthDate ?? null}::date, ${phone},
                  ${enc}, ${hash}, ${tail}, ${body.address ?? null}, ${body.note ?? null},
                  ${request.ip}::inet) as outcome`,
          );
          const outcome = rows[0]?.outcome ?? "";
          if (outcome !== "created") return { created: false as const, outcome };
          if (whatsapp !== null) {
            await tx.execute(
              sql`select public.org_client_set_whatsapp(${id}::uuid, ${whatsapp}, ${request.ip}::inet)`,
            );
          }
          return { created: true as const, client: await card(tx, id) };
        })
        .catch(rethrow);
      // «Занято» — строка, а не ошибка базы: запись в журнал уже сделана.
      if (result.created) {
        reply.code(201);
        return { client: result.client };
      }
      switch (result.outcome) {
        case "phone_taken":
          throw new ApiError(409, "client.phone_taken", t.api.clients.phoneTaken);
        case "passport_taken":
          throw new ApiError(409, "client.passport_taken", t.api.clients.passportTaken);
        case "lookup_limit":
          throw new ApiError(429, "person.lookup_limit", t.api.persons.lookupLimit);
        default:
          throw new Error(`create_client: неожиданный ответ ${String(result.outcome)}`);
      }
    },
  );

  app.post(
    "/org/clients/link",
    {
      config: { action: "clients.create" },
      schema: {
        operationId: "linkClient",
        tags: ["clients"],
        summary: "Добавить человека, который уже есть на платформе: доказательство — его паспорт",
        security: BEARER,
        body: clientLinkBodySchema,
        response: { 200: clientCreatedResponseSchema, ...errors },
      },
    },
    async (request) => {
      const phone = phoneOf(request.body.phone);
      const hash = needVault().hash(request.body.passport.series, request.body.passport.number);
      const client = await request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ id: string | null }>(
            sql`select public.link_client(${phone}, ${request.body.lastName}, ${hash},
                  ${request.ip}::inet) as id`,
          );
          const personId = rows[0]?.id ?? null;
          return personId === null ? null : card(tx, personId);
        })
        .catch((error: unknown) => {
          if (sqlState(error) === "RS429") {
            throw new ApiError(429, "client.limit", t.api.clients.createLimit);
          }
          return rethrow(error);
        });
      if (client === null) {
        throw new ApiError(404, "client.link_mismatch", t.api.clients.linkMismatch);
      }
      return { client };
    },
  );

  app.get(
    "/org/clients/:personId",
    {
      config: { action: "clients.view" },
      schema: {
        operationId: "getClient",
        tags: ["clients"],
        summary: "Карточка клиента: без паспорта целиком, чужих телефонов и адресов",
        security: BEARER,
        params: idParams,
        response: { 200: clientCardSchema, ...errors },
      },
    },
    async (request) => request.withRls((tx) => card(tx, request.params.personId)).catch(rethrow),
  );

  // «Не оформлять» (цикл 10, D-091): только функциями базы, только владелец.
  app.put(
    "/org/clients/:personId/stop",
    {
      config: { action: "clients.stop" },
      schema: {
        operationId: "setClientStop",
        tags: ["clients"],
        summary: "Отметка магазина «Не оформлять» — с причиной; видна только сотрудникам магазина",
        security: BEARER,
        params: idParams,
        body: clientStopBodySchema,
        response: { 200: clientCardSchema, ...errors },
      },
    },
    async (request) =>
      request
        .withRls(async (tx) => {
          await tx.execute(
            sql`select public.org_client_stop_set(${request.params.personId}::uuid,
                  ${request.body.reason}, ${request.body.comment ?? null})`,
          );
          return card(tx, request.params.personId);
        })
        .catch(rethrow),
  );

  app.delete(
    "/org/clients/:personId/stop",
    {
      config: { action: "clients.stop" },
      schema: {
        operationId: "clearClientStop",
        tags: ["clients"],
        summary: "Снять «Не оформлять»",
        security: BEARER,
        params: idParams,
        response: { 200: clientCardSchema, ...errors },
      },
    },
    async (request) =>
      request
        .withRls(async (tx) => {
          await tx.execute(
            sql`select public.org_client_stop_clear(${request.params.personId}::uuid)`,
          );
          return card(tx, request.params.personId);
        })
        .catch(rethrow),
  );

  app.patch(
    "/org/clients/:personId",
    {
      config: { action: "clients.edit" },
      schema: {
        operationId: "updateClientNote",
        tags: ["clients"],
        summary: "Заметка магазина о клиенте",
        security: BEARER,
        params: idParams,
        body: clientNoteBodySchema,
        response: { 200: clientCardSchema, ...errors },
      },
    },
    async (request) =>
      request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ ok: boolean }>(
            sql`select public.org_client_set_note(${request.params.personId}::uuid,
                  ${request.body.note}, ${request.ip}::inet) as ok`,
          );
          if (!rows[0]?.ok) throw new ApiError(404, "client.not_found", t.api.clients.notFound);
          return card(tx, request.params.personId);
        })
        .catch(rethrow),
  );

  // WhatsApp клиента (D-101): номер, который видит только этот магазин.
  app.put(
    "/org/clients/:personId/whatsapp",
    {
      config: { action: "clients.edit" },
      schema: {
        operationId: "setClientWhatsapp",
        tags: ["clients"],
        summary: "WhatsApp клиента — кнопка рядом со звонком; пусто — убрать",
        security: BEARER,
        params: idParams,
        body: clientWhatsappBodySchema,
        response: { 200: clientCardSchema, ...errors },
      },
    },
    async (request) => {
      const whatsapp = whatsappOf(request.body.whatsapp);
      return request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ ok: boolean }>(
            sql`select public.org_client_set_whatsapp(${request.params.personId}::uuid,
                  ${whatsapp}, ${request.ip}::inet) as ok`,
          );
          if (!rows[0]?.ok) throw new ApiError(404, "client.not_found", t.api.clients.notFound);
          return card(tx, request.params.personId);
        })
        .catch(rethrow);
    },
  );

  app.post(
    "/org/clients/:personId/passport",
    {
      config: { action: "clients.passportReveal" },
      schema: {
        operationId: "revealClientPassport",
        tags: ["clients"],
        summary: "Паспорт клиента целиком — каждый просмотр записывается в журнал аудита",
        security: BEARER,
        params: idParams,
        response: { 200: passportResponseSchema, ...errors },
      },
    },
    async (request) => {
      const v = needVault();
      const personId = request.params.personId;
      const sealed = await request
        .withRls(async (tx) => {
          const { rows } = await tx.execute<{ enc: Buffer | null }>(
            sql`select public.org_client_passport(${personId}::uuid, ${request.ip}::inet) as enc`,
          );
          return rows[0]?.enc ?? null;
        })
        .catch((error: unknown) => {
          if (sqlState(error) === "RS429") {
            throw new ApiError(429, "client.passport_view_limit", t.api.clients.viewLimit);
          }
          return rethrow(error);
        });
      if (sealed === null) throw new ApiError(404, "client.no_passport", t.api.clients.noPassport);
      return v.open(personId, sealed);
    },
  );
};
