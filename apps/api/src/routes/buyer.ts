// Приложение покупателя (E1.6, D-079; docs/12 §4). Только вход из приложения
// покупателя (requireClient); рассрочки — после подтверждения личности на
// этом входе (requireIdentity). Данные — функциями базы 0019 с явными полями:
// чужой и несуществующий договор отвечают одинаково 404. Оплат в приложении
// нет (D-097): реквизитов, «я оплатил» и заявления «трудно платить» здесь
// больше нет — только данные, платежи — принятые магазином.
//
//   GET  /v1/me/identity                          что подтвердить на первом входе
//   POST /v1/me/identity                          4 цифры паспорта / дата рождения
//   GET  /v1/me/contracts                         «Рассрочки»: сводка и договоры
//   GET  /v1/me/contracts/:id                     договор: магазин, график, платежи
//   GET  /v1/me/contracts/:id/documents/:docId    ссылка на PDF договора (5 минут)
//   GET  /v1/me/payments                          «Платежи»: по графику и история

import {
  buyerMarksResponseSchema,
  clientConfirmBodySchema,
  clientConfirmResponseSchema,
  clientContractCardSchema,
  clientContractsResponseSchema,
  clientDisputeBodySchema,
  clientDisputeResponseSchema,
  clientDocumentParamsSchema,
  clientPaymentsResponseSchema,
  contractDocumentLinkSchema,
  contractIdParamsSchema,
  identityStateSchema,
  identityVerifyBodySchema,
  identityVerifyResponseSchema,
  payoffCertificateSchema,
} from "@rasrochka/contracts";
import { CONTRACTS, ONLINE_PAY } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { authOf } from "../auth/authenticate";
import { loadMarks } from "../clients/marks";
import type { Config } from "../config";
import { issuePayoffCertificate } from "../contracts/payoff";
import { markupShareBp } from "../contracts/pricing";
import { NO_FACTS, scheduleFacts } from "../contracts/visual-rows";
import { sqlState } from "../db/sql-state";
import { DocumentUrls } from "../files/document-url";
import type { SignedFileUrls } from "../files/signed-url";
import type { FileStorage } from "../files/storage";
import { clientContractNotFound, requireClient, requireIdentity } from "../http/client";
import { ApiError, errorResponseSchema } from "../http/errors";
import { BEARER } from "./auth";
import { toOperations } from "./contracts";
import { toClientDelinquency } from "./delinquency";

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
  429: errorResponseSchema,
} as const;

const C = t.api.client;

const DB_ERRORS: Record<string, () => ApiError> = {
  RS404: clientContractNotFound,
  RSI01: () => new ApiError(429, "client.identity_too_many", C.identityTooMany),
  RSI02: () => new ApiError(429, "client.identity_locked", C.identityLocked),
  RSI03: () => new ApiError(403, "client.identity_required", C.identityRequired),
  "42501": () => new ApiError(403, "auth.client_only", C.only),
  // Подтверждение в приложении (D-081): договор уже не ждёт / условия изменились / неверная причина.
  RS412: () => new ApiError(409, "client.confirm_not_awaiting", C.confirmNotAwaiting),
  RS409: () => new ApiError(409, "client.confirm_terms_changed", C.confirmTermsChanged),
  RSC13: () => new ApiError(422, "contract.payoff_not_closed", t.api.contracts.payoffNotClosed),
  "22023": () => new ApiError(400, "request.invalid", t.api.request.invalid),
};

function rethrow(error: unknown): never {
  if (error instanceof ApiError) throw error;
  const known = DB_ERRORS[sqlState(error) ?? ""];
  throw known ? known() : error;
}

type Json = Record<string, unknown>;

/**
 * Покупателю — только платежи, которые принял магазин: подтверждённые и
 * отменённые (сторно). Старые «я оплатил» на проверке и не найденные (до D-097)
 * в приложении больше не показываем.
 */
const ACCEPTED = new Set(["confirmed", "reversed"]);
const accepted = (list: unknown) =>
  ((list as Json[] | undefined) ?? []).filter((p) => ACCEPTED.has(String(p.status)));

const OFFSET_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?[+-]\d{2}:\d{2}$/;

/** Время из jsonb базы («…+00:00») → UTC с «Z», как ждёт схема ответа и клиент. */
function utc<T>(value: T): T {
  if (typeof value === "string")
    return (OFFSET_TIME.test(value) ? new Date(value).toISOString() : value) as T;
  if (Array.isArray(value)) return value.map(utc) as T;
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, utc(v)])) as T;
  }
  return value;
}

export const buyerRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  config: Config;
  storage: FileStorage;
  /** Подписанные ссылки на фото товара (те же, что у кабинета). */
  photos: SignedFileUrls;
}> = async (app, { authenticate, config, storage, photos }) => {
  const urls = new DocumentUrls(config.JWT_SECRET);
  /**
   * Фото товара в строке договора: база отдаёт id файла (только своего
   * договора — app_client_contract_row, 0050), покупателю — подписанная ссылка.
   */
  const withPhoto = ({ photoFileId, ...row }: Json) => ({
    ...row,
    photoUrl: typeof photoFileId === "string" ? photos.url(photoFileId) : null,
  });

  await app.register(async (scope) => {
    const me = scope.withTypeProvider<ZodTypeProvider>();
    me.addHook("onRequest", authenticate);
    me.addHook("onRequest", requireClient);

    me.get(
      "/me/identity",
      {
        schema: {
          operationId: "getIdentity",
          tags: ["client"],
          summary: "Покупатель: найден ли человек по номеру и чем подтвердить, что это он (D-079)",
          security: BEARER,
          response: { 200: identityStateSchema, ...errors },
        },
      },
      async (request) => {
        const auth = authOf(request);
        const state = await request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ s: Json }>(
              sql`select public.client_identity_state() as s`,
            );
            return rows[0]?.s as Json;
          })
          .catch(rethrow);
        return {
          verified: Boolean(auth.identityVerified) && Boolean(state.linked),
          linked: Boolean(state.linked),
          found: Boolean(state.found),
          maskedName: (state.maskedName as string | null) ?? null,
          check: (state.check as "passport" | "birth_date" | "store" | null) ?? null,
          attemptsLeft: Number(state.attemptsLeft ?? 0),
        };
      },
    );

    me.post(
      "/me/identity",
      {
        schema: {
          operationId: "verifyIdentity",
          tags: ["client"],
          summary: "Покупатель: подтвердить, что это он — 4 цифры паспорта или дата рождения",
          security: BEARER,
          body: identityVerifyBodySchema,
          response: { 200: identityVerifyResponseSchema, ...errors },
        },
      },
      async (request) => {
        const { passportTail, birthDate } = request.body;
        const out = await request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ r: Json }>(
              sql`select public.client_identity_verify(${passportTail ?? null}, ${birthDate ?? null}::date,
                    ${request.ip}::inet) as r`,
            );
            return rows[0]?.r as Json;
          })
          .catch(rethrow);
        // Отметку сессии ставит сама функция базы (0020): проверка и отметка — одной транзакцией.
        const ok = Boolean(out.ok);
        return { ok, attemptsLeft: out.attemptsLeft == null ? null : Number(out.attemptsLeft) };
      },
    );

    await me.register(async (verified) => {
      const v = verified.withTypeProvider<ZodTypeProvider>();
      v.addHook("onRequest", requireIdentity);

      v.get(
        "/me/contracts",
        {
          schema: {
            operationId: "listMyContracts",
            tags: ["client"],
            summary: "«Рассрочки»: осталось всего, ближайший платёж, просрочка и договоры",
            security: BEARER,
            response: { 200: clientContractsResponseSchema, ...errors },
          },
        },
        async (request) =>
          request
            .withRls(async (tx) => {
              const { rows } = await tx.execute<{ r: Json }>(
                sql`select public.client_contracts() as r`,
              );
              const r = rows[0]?.r ?? {};
              return utc({
                ...r,
                contracts: ((r.contracts as Json[] | undefined) ?? []).map(withPhoto),
              }) as never;
            })
            .catch(rethrow),
      );

      // «Как вы платите» (цикл 10, 05 §4.1): своя буква и причины по каждому
      // магазину. Отметки магазина «Не оформлять» здесь нет и быть не может:
      // её таблица кабинету только своего магазина (RLS 0041), здесь — withStop: false.
      v.get(
        "/me/marks",
        {
          schema: {
            operationId: "listMyMarks",
            tags: ["client"],
            summary: "Своя буква по каждому магазину, где есть рассрочка",
            security: BEARER,
            response: { 200: buyerMarksResponseSchema, ...errors },
          },
        },
        async (request) =>
          request
            .withRls(async (tx) => {
              const { rows } = await tx.execute<{ r: Json; person: string | null }>(
                sql`select public.client_contracts() as r, public.app_person() as person`,
              );
              const person = rows[0]?.person ?? null;
              const list = ((rows[0]?.r?.contracts as Json[] | undefined) ?? []) as Json[];
              const stores = new Map<string, string>();
              for (const c of list) {
                const store = c.store as { id: string; name: string } | undefined;
                if (store) stores.set(store.id, store.name);
              }
              const items = [];
              if (person !== null) {
                for (const [orgId, orgName] of stores) {
                  const mark = (await loadMarks(tx, orgId, [person], { withStop: false })).get(
                    person,
                  );
                  if (mark)
                    items.push({ orgId, orgName, letter: mark.letter, reasons: mark.reasons });
                }
              }
              return { items };
            })
            .catch(rethrow),
      );

      v.get(
        "/me/contracts/:id",
        {
          schema: {
            operationId: "getMyContract",
            tags: ["client"],
            summary: "Договор покупателя: товары, магазин, график, принятые платежи, PDF",
            security: BEARER,
            params: contractIdParamsSchema,
            response: { 200: clientContractCardSchema, ...errors },
          },
        },
        async (request) =>
          request
            .withRls(async (tx) => {
              const { rows } = await tx.execute<{
                r: Json;
                terms: Json;
                ops: Json[];
                marks: Json | null;
                pay: boolean | null;
              }>(
                sql`select public.client_contract(${request.params.id}::uuid) as r,
                           public.client_contract_terms(${request.params.id}::uuid) as terms,
                           public.client_contract_operations(${request.params.id}::uuid) as ops,
                           public.client_contract_hardship(${request.params.id}::uuid) as marks,
                           public.client_online_pay_available(${request.params.id}::uuid) as pay`,
              );
              const card = rows[0]?.r ?? {};
              const terms = rows[0]?.terms ?? {};
              const prices = card.prices as Json;
              // «= X % от цены» — то же ядро, что в кабинете и PDF (ДУМ ЧР 2026), своей формулы нет.
              const share =
                terms.shariaProfile === "dum_chr_2026"
                  ? markupShareBp(
                      BigInt(String(prices.cashPriceKop)),
                      BigInt(String(prices.markupKop)),
                      Number(prices.termMonths),
                    )
                  : null;
              // Картинки графика (цикл 10): день оплаты, опоздание, «перенесён».
              const facts = await scheduleFacts(tx, request.params.id);
              const schedule = ((card.schedule as Json[] | undefined) ?? []).map((r) => ({
                ...r,
                ...(facts.get(Number(r.seq)) ?? NO_FACTS),
              }));
              // Реквизиты магазина (store.payment) база ещё отдаёт — в ответ не идут.
              const { payment: _details, ...store } = (card.store as Json | undefined) ?? {};
              return utc({
                ...withPhoto(card),
                store,
                payments: accepted(card.payments),
                schedule,
                terms: { ...terms, markupShareBp: share },
                operations: toOperations(rows[0]?.ops),
                // Отметка просрочки — из client_contract_hardship (0031); заявления в нём не читаем.
                delinquency: toClientDelinquency(rows[0]?.marks),
                onlinePay: { available: rows[0]?.pay === true, minKop: ONLINE_PAY.minKop },
              }) as never;
            })
            .catch(rethrow),
      );

      // «Подтверждаю» (E1.6г, D-081): та же подпись, что код звонка — хэш PDF условий.
      v.post(
        "/me/contracts/:id/confirm",
        {
          schema: {
            operationId: "confirmMyContract",
            tags: ["client"],
            summary:
              "Покупатель подтверждает договор в приложении: подпись с хэшем PDF условий; повтор — тот же ответ",
            security: BEARER,
            params: contractIdParamsSchema,
            body: clientConfirmBodySchema,
            response: { 200: clientConfirmResponseSchema, 409: errorResponseSchema, ...errors },
          },
        },
        async (request) =>
          request
            .withRls(async (tx) => {
              const { rows } = await tx.execute<{ r: Json }>(
                sql`select public.client_contract_confirm(${request.params.id}::uuid,
                      ${request.body.documentSha256}, ${request.ip}::inet) as r`,
              );
              return rows[0]?.r as never;
            })
            .catch(rethrow),
      );

      // «Это не я» (D-081): договор не подтверждается, причина — в журнал магазину.
      v.post(
        "/me/contracts/:id/dispute",
        {
          schema: {
            operationId: "disputeMyContract",
            tags: ["client"],
            summary: "Покупатель: «Это не я» — договор не подтверждается, магазин видит причину",
            security: BEARER,
            params: contractIdParamsSchema,
            body: clientDisputeBodySchema,
            response: { 200: clientDisputeResponseSchema, 409: errorResponseSchema, ...errors },
          },
        },
        async (request) =>
          request
            .withRls(async (tx) => {
              const { rows } = await tx.execute<{ r: Json }>(
                sql`select public.client_contract_dispute(${request.params.id}::uuid,
                      ${request.body.reason}, ${request.body.comment ?? null}) as r`,
              );
              return rows[0]?.r as never;
            })
            .catch(rethrow),
      );

      v.get(
        "/me/contracts/:id/documents/:docId",
        {
          schema: {
            operationId: "getMyContractDocumentLink",
            tags: ["client"],
            summary: "Ссылка на PDF своего договора на 5 минут; выдача — в аудит",
            security: BEARER,
            params: clientDocumentParamsSchema,
            response: { 200: contractDocumentLinkSchema, ...errors },
          },
        },
        async (request, reply) => {
          const { id, docId } = request.params;
          const found = await request
            .withRls(async (tx) => {
              const { rows } = await tx.execute<{ id: string | null }>(
                sql`select public.client_document(${id}::uuid, ${docId}::uuid, ${request.ip}::inet) as id`,
              );
              return rows[0]?.id != null;
            })
            .catch(rethrow);
          if (!found) throw new ApiError(404, "contract.document_not_found", C.documentNotFound);
          reply.header("cache-control", "no-store");
          return { url: urls.url(docId), expiresInSec: CONTRACTS.documentLinkTtlSec };
        },
      );

      v.post(
        "/me/contracts/:id/payoff-certificate",
        {
          schema: {
            operationId: "issueMyPayoffCertificate",
            tags: ["client"],
            summary:
              "Справка «Долга нет» по своему закрытому договору: выдать (одна на договор) и ссылка на PDF",
            security: BEARER,
            params: contractIdParamsSchema,
            response: { 200: payoffCertificateSchema, ...errors },
          },
        },
        async (request, reply) => {
          const r = await request
            .withRls((tx) =>
              issuePayoffCertificate(
                tx,
                storage,
                request.params.id,
                request.ip,
                config.CABINET_URL ?? null,
              ),
            )
            .catch(rethrow);
          reply.header("cache-control", "no-store");
          return { ...r, url: urls.url(r.documentId), expiresInSec: CONTRACTS.documentLinkTtlSec };
        },
      );

      v.get(
        "/me/payments",
        {
          schema: {
            operationId: "listMyPayments",
            tags: ["client"],
            summary:
              "«Платежи»: просроченные, сегодня, ближайшие дни и история принятых платежей по всем магазинам",
            security: BEARER,
            response: { 200: clientPaymentsResponseSchema, ...errors },
          },
        },
        async (request) =>
          request
            .withRls(async (tx) => {
              const { rows } = await tx.execute<{ r: Json }>(
                sql`select public.client_payments() as r`,
              );
              const r = rows[0]?.r ?? {};
              return utc({ ...r, history: accepted(r.history) }) as never;
            })
            .catch(rethrow),
      );
    });
  });
};
