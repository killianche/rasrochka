// Договоры магазина (E1.4, D-075; docs/12 §3.3). Пишут только функции базы
// 0015 (security definer): черновик, правка, поручитель, «клиент видел товар»,
// фиксация условий с PDF, подтверждение звонком или бумагой, взнос и начало,
// отмена. Цену и график считает ядро (contracts/pricing.ts) по снимку условий.
//
//   GET    /v1/org/contracts                       список
//   POST   /v1/org/contracts                       черновик
//   GET    /v1/org/contracts/:id                   договор целиком
//   PUT    /v1/org/contracts/:id                   правка черновика
//   PUT    /v1/org/contracts/:id/guarantors/:pid   поручитель
//   DELETE /v1/org/contracts/:id/guarantors/:pid
//   POST   /v1/org/contracts/:id/goods-inspected   «клиент видел товар»
//   POST   /v1/org/contracts/:id/sign/start        зафиксировать условия, PDF
//   POST   /v1/org/contracts/:id/confirm/start     звонок клиента (код у dev)
//   POST   /v1/org/contracts/:id/confirm/verify    проверить звонок / код
//   POST   /v1/org/contracts/:id/sign/paper        фото подписанной бумаги
//   POST   /v1/org/contracts/:id/activate          взнос (Idempotency-Key) и начало
//   POST   /v1/org/contracts/:id/cancel            отмена с причиной
//   GET    /v1/org/contracts/:id/documents/:docId  ссылка на документ на 5 минут
//   GET    /v1/contract-documents/:docId           байты по подписанной ссылке

import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import {
  type ContractCard,
  contractActivateBodySchema,
  contractCancelBodySchema,
  contractCardSchema,
  contractConfirmStartSchema,
  contractConfirmWaitingSchema,
  contractDocumentLinkSchema,
  contractDocumentParamsSchema,
  contractDraftBodySchema,
  contractGuarantorBodySchema,
  contractGuarantorParamsSchema,
  contractIdParamsSchema,
  contractListQuerySchema,
  contractListResponseSchema,
  contractPaperBodySchema,
  contractVerifyBodySchema,
  payoffCertificateSchema,
  payoffCheckParamsSchema,
  payoffCheckResponseSchema,
  type TariffDto,
} from "@rasrochka/contracts";
import { formatShareBp } from "@rasrochka/core";
import {
  businessToday,
  CLIENTS,
  CONTRACTS,
  type ContractClause,
  cancelDeadline,
  OTP,
  PAYOFF_CERTIFICATE,
} from "@rasrochka/rules";
import { formatPhoneE164, t } from "@rasrochka/texts";
import { and, eq, sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { authOf } from "../auth/authenticate";
import type { OtpProvider } from "../auth/otp-provider";
import { DevOtpProvider } from "../auth/otp-provider";
import { generateOtpCode, otpCodeHash } from "../auth/tokens";
import { type ClientMark, loadMarks, markOf, NO_MARK } from "../clients/marks";
import { loadWhatsapps } from "../clients/whatsapp";
import type { Config } from "../config";
import { type ContractBrief, loadContractBriefs, NO_BRIEF } from "../contracts/brief";
import { issuePayoffCertificate, parseVerifyCode } from "../contracts/payoff";
import { type ContractPdfInput, renderContractPdf } from "../contracts/pdf";
import { CoreError, draftPayload, markupShareBp, priceContract } from "../contracts/pricing";
import { NO_FACTS, scheduleFacts } from "../contracts/visual-rows";
import { type PassportVault, passportQuery } from "../crypto/passport";
import type { Db, DbTx } from "../db/client";
import { withRlsContext } from "../db/rls";
import { otpCodes, tariffs } from "../db/schema";
import { sqlState } from "../db/sql-state";
import { DocumentUrls } from "../files/document-url";
import { sniffImage } from "../files/signed-url";
import type { FileStorage } from "../files/storage";
import { ApiError, errorResponseSchema } from "../http/errors";
import { IpWindow } from "../http/ip-window";
import { staffOf } from "../http/staff";
import { toDto } from "../tariffs/mapping";
import { BEARER } from "./auth";
import { toOrgDelinquency } from "./delinquency";

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
  409: errorResponseSchema,
  412: errorResponseSchema,
  422: errorResponseSchema,
  428: errorResponseSchema,
  429: errorResponseSchema,
  503: errorResponseSchema,
} as const;

const SCAN_MAX_BYTES = 6 * 1024 * 1024;
const CALL_RETRY_SEC = OTP.callRetrySec;
const CALL_POLL_INTERVAL_MS = 2_000;

const notFound = () => new ApiError(404, "contract.not_found", t.api.contracts.notFound);
const wrongState = () => new ApiError(412, "contract.wrong_state", t.api.contracts.wrongState);

/** Отказы функций 0015 (свой SQLSTATE на каждый случай) — в ответы API. */
const DB_ERRORS: Record<string, () => ApiError> = {
  "42501": () => new ApiError(403, "contract.not_allowed", t.api.contracts.notAllowed),
  "22023": () => new ApiError(400, "contract.invalid", t.api.contracts.invalid),
  RS404: notFound,
  RS409: () => new ApiError(409, "contract.client_overdue", t.api.contracts.overdue),
  RSS01: () => new ApiError(409, "contract.client_stop", t.api.contracts.clientStop),
  RS412: wrongState,
  RS422: () => new ApiError(422, "contract.sums_mismatch", t.api.contracts.sumsMismatch),
  RS429: () => new ApiError(429, "contract.confirm_limit", t.api.contracts.confirmLimit),
  RSC01: () => new ApiError(400, "contract.not_client", t.api.contracts.notClient),
  RSC02: () => new ApiError(400, "contract.guarantor_invalid", t.api.contracts.guarantorInvalid),
  RSC03: () => new ApiError(409, "contract.key_reused", t.api.contracts.keyReused),
  RSC04: () => new ApiError(412, "contract.cancel_too_late", t.api.contracts.cancelTooLate),
  RSC05: () => new ApiError(422, "contract.forbidden_goods", t.api.contracts.forbiddenGoods),
  RSC06: () => new ApiError(428, "contract.passport_required", t.api.contracts.passportRequired),
  RSC07: () => new ApiError(428, "contract.goods_not_inspected", t.api.contracts.goodsNotInspected),
  RSC08: () => new ApiError(428, "contract.no_phone", t.api.contracts.noPhone),
  RSC09: () => new ApiError(428, "contract.not_confirmed", t.api.contracts.notConfirmed),
  RSC10: () =>
    new ApiError(
      429,
      "contract.guarantors_max",
      t.api.contracts.guarantorsMax(CONTRACTS.guarantorsMax),
    ),
  RSC11: () => new ApiError(403, "contract.cancel_not_own", t.api.contracts.cancelNotOwn),
  RSC12: () => new ApiError(422, "contract.first_due_past", t.api.contracts.firstDuePast),
  RSC13: () => new ApiError(422, "contract.payoff_not_closed", t.api.contracts.payoffNotClosed),
};

function rethrow(error: unknown): never {
  if (error instanceof ApiError) throw error;
  const known = DB_ERRORS[sqlState(error) ?? ""];
  throw known ? known() : error;
}

// ---------------------------------------------------------------- чтение

type Json = Record<string, unknown>;
const big = (v: unknown) => BigInt(String(v ?? 0));
const num = (v: unknown) => Number(v ?? 0);
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const iso = (v: unknown) => new Date(String(v)).toISOString();
const isoOrNull = (v: unknown) => (v === null || v === undefined ? null : iso(v));

interface CardRaw {
  card: ContractCard;
  /** Для PDF: то, чего нет в ответе API. */
  personId: string;
}

/**
 * До какого момента действующий договор можно отменить (12 §3.3): первые
 * cancelHours без платежей по графику. Срок — от сервера, а не от часов
 * компьютера (разбор цикла 7, В-4); окончательно решает база (RSC04).
 */
function cancelUntilOf(c: Json, payments: Json[]): string | null {
  if (c.status !== "active" || !c.activated_at) return null;
  if (big(c.paid_total) > 0n || big(c.waived_total) > 0n) return null;
  if (
    payments.some(
      (p) => p.kind !== "down_payment" && (p.status === "pending" || p.status === "confirmed"),
    )
  )
    return null;
  const until = cancelDeadline(iso(c.activated_at), CONTRACTS.cancelHours);
  return Date.parse(until) > Date.now() ? until : null;
}

/** Операции договора (E1.9) — org_contract_operations / client_contract_operations. */
export function toOperations(list: unknown): ContractCard["operations"] {
  return ((list as Json[] | null) ?? []).map((a) => ({
    id: String(a.id),
    kind: a.kind as ContractCard["operations"][number]["kind"],
    amountKop: num(a.amountKop),
    refundKop: a.refundKop === null || a.refundKop === undefined ? null : num(a.refundKop),
    createdAt: iso(a.createdAt),
    reasonCode: str(a.reasonCode),
    documentId: str(a.documentId),
  }));
}

function toCard(j: Json): ContractCard {
  const c = j.contract as Json;
  const client = j.client as Json;
  const price = big(c.cash_price);
  const markup = big(c.markup_amount);
  const profile = String(j.shariaProfile) as ContractCard["shariaProfile"];
  return {
    id: String(c.id),
    number: String(c.number),
    status: c.status as ContractCard["status"],
    createdAt: iso(c.created_at),
    updatedAt: iso(c.updated_at),
    activatedAt: isoOrNull(c.activated_at),
    cancelUntil: cancelUntilOf(c, j.payments as Json[]),
    signedOn: str(c.signed_on),
    closedAt: isoOrNull(c.closed_at),
    createdByName: str(j.createdByName),
    client: {
      id: String(client.id),
      lastName: String(client.lastName),
      firstName: String(client.firstName),
      middleName: str(client.middleName),
      phone: str(client.phone),
      whatsapp: null,
      mark: NO_MARK,
      passportMasked: client.passportTail
        ? t.clients.passportMask(String(client.passportTail))
        : null,
    },
    tariffId: str(c.tariff_id),
    tariffName: str(j.tariffName),
    shariaProfile: profile,
    priceKop: Number(price),
    downKop: num(c.down_payment),
    financedKop: num(c.financed_amount),
    markupKop: Number(markup),
    totalKop: num(c.total_price),
    remainingKop: num(c.remaining_total),
    termMonths: num(c.term_months),
    paymentDay: num(c.payment_day),
    firstDueDate: String(c.first_due_date),
    markupShareBp:
      profile === "dum_chr_2026" ? markupShareBp(price, markup, num(c.term_months)) : null,
    // Выводимое поле договора (app_contract_recalc, с льготными днями) — как в списке.
    overdueKop: c.status === "active" ? num(c.overdue_amount) : 0,
    clauses: Object.keys((c.clauses as Json) ?? {}).filter((k): k is ContractClause =>
      (CONTRACTS.clauses as readonly string[]).includes(k),
    ),
    goodsInspectedAt: isoOrNull(c.goods_inspected_at),
    confirmationMethod: (c.confirmation_method as ContractCard["confirmationMethod"]) ?? null,
    confirmedByClient: Boolean(c.confirmed_by_client),
    clientDispute: c.client_disputed_at
      ? {
          at: iso(c.client_disputed_at),
          reason: String(c.client_dispute_reason),
          comment: str(c.client_dispute_comment),
        }
      : null,
    items: (j.items as Json[]).map((i) => ({
      id: String(i.id),
      productId: str(i.product_id),
      name: String(i.name),
      serial: str(i.serial),
      qty: num(i.qty),
      unitPriceKop: num(i.unit_price),
      amountKop: num(i.amount),
    })),
    schedule: (j.installments as Json[]).map((i) => ({
      seq: num(i.seq),
      dueDate: String(i.due_date),
      amountKop: num(i.amount),
      paidKop: num(i.paid_amount),
      waivedKop: num(i.waived_amount),
      // Строки отменённого договора ничего не ждут (разбор цикла 9, Д-2).
      openKop:
        i.status === "cancelled" ? 0 : num(i.amount) - num(i.paid_amount) - num(i.waived_amount),
      status: String(i.status),
      ...NO_FACTS,
    })),
    guarantors: (j.guarantors as Json[]).map((g) => ({
      personId: String(g.personId),
      lastName: String(g.lastName),
      firstName: String(g.firstName),
      middleName: str(g.middleName),
      phone: str(g.phone),
      whatsapp: null,
      relation: str(g.relation),
      status: String(g.status),
    })),
    signatures: (j.signatures as Json[]).map((s) => ({
      role: String(s.role),
      method: String(s.method),
      signedAt: iso(s.signedAt),
    })),
    documents: (j.documents as Json[]).map((d) => ({
      id: String(d.id),
      kind: d.kind as ContractCard["documents"][number]["kind"],
      createdAt: iso(d.createdAt),
    })),
    payments: (j.payments as Json[]).map((p) => ({
      id: String(p.id),
      amountKop: num(p.amount),
      paidOn: String(p.paidOn),
      method: String(p.method),
      status: String(p.status),
      kind: p.kind as "regular" | "down_payment",
    })),
    events: (j.events as Json[]).map((e) => ({
      id: num(e.id),
      type: String(e.type),
      createdAt: iso(e.createdAt),
      actorName: str(e.actorName),
    })),
    operations: toOperations(j.operations),
    delinquency: toOrgDelinquency(j.hardship as Json | null),
  };
}

// Отметка просрочки — из org_contract_hardship (0031): заявления «трудно платить»
// оттуда больше не читаем (D-097).
async function cardRaw(tx: DbTx, id: string): Promise<CardRaw> {
  const { rows } = await tx.execute<{
    card: Json | null;
    operations: Json[] | null;
    hardship: Json | null;
  }>(
    sql`select c.card, case when c.card is null then null
                            else public.org_contract_operations(${id}::uuid) end as operations,
               case when c.card is null then null
                    else public.org_contract_hardship(${id}::uuid) end as hardship
          from (select public.org_contract_card(${id}::uuid) as card) c`,
  );
  const j = rows[0]?.card ?? null;
  if (j === null) throw notFound();
  j.operations = rows[0]?.operations ?? [];
  j.hardship = rows[0]?.hardship ?? null;
  const personId = String((j.client as Json).id);
  const card = toCard(j);
  card.client.mark = await markOf(tx, personId);
  // WhatsApp, который вписал этот магазин (D-101), — клиенту и поручителям.
  const whatsapps = await loadWhatsapps(tx, [personId, ...card.guarantors.map((g) => g.personId)]);
  card.client.whatsapp = whatsapps.get(personId) ?? null;
  card.guarantors = card.guarantors.map((g) => ({
    ...g,
    whatsapp: whatsapps.get(g.personId) ?? null,
  }));
  // Картинки графика (цикл 10): день оплаты, опоздание, «перенесён».
  const facts = await scheduleFacts(tx, card.id);
  card.schedule = card.schedule.map((r) => ({ ...r, ...(facts.get(r.seq) ?? NO_FACTS) }));
  return { card, personId };
}

export const card = async (tx: DbTx, id: string) => (await cardRaw(tx, id)).card;

/** Условия рассрочки своего магазина, включённые, в виде тела API (снимок договора). */
async function loadTariff(tx: DbTx, orgId: string, tariffId: string): Promise<TariffDto> {
  const [row] = await tx
    .select()
    .from(tariffs)
    .where(and(eq(tariffs.id, tariffId), eq(tariffs.orgId, orgId), eq(tariffs.isActive, true)));
  const dto = row === undefined ? null : toDto(row);
  if (dto === null)
    throw new ApiError(400, "contract.tariff_not_found", t.api.contracts.tariffNotFound);
  return dto;
}

const fullName = (p: { lastName: string; firstName: string; middleName: string | null }) =>
  [p.lastName, p.firstName, p.middleName].filter(Boolean).join(" ");

/** «+7 ••• ••• ••-01»: номер клиента на экране продавца. */
const maskPhone = (phone: string) => `+7 ••• ••• ••-${phone.slice(-2)}`;

export const contractRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  db: Db;
  config: Config;
  provider: OtpProvider;
  storage: FileStorage;
  vault: PassportVault | null;
}> = async (app, { authenticate, db, config, provider, storage, vault }) => {
  const urls = new DocumentUrls(config.JWT_SECRET);
  const lastPoll = new Map<string, number>();
  const payoffChecks = new IpWindow(PAYOFF_CERTIFICATE.checkPerMinute);

  // Проверка справки «Долга нет» по коду — без входа (цикл 11): только магазин,
  // номер договора и даты; код — 80 бит случайности, перебором не подобрать.
  app.get(
    "/payoff-certificates/:code",
    {
      schema: {
        operationId: "checkPayoffCertificate",
        tags: ["contracts"],
        summary:
          "Проверить справку «Долга нет» по коду: какой магазин выдал, по какому договору; без имени и сумм",
        params: payoffCheckParamsSchema,
        response: {
          200: payoffCheckResponseSchema,
          410: errorResponseSchema,
          ...errors,
        },
      },
    },
    async (request, reply) => {
      // Лимит частоты с одного адреса — до базы (цикл 12, хвост ревью цикла 11).
      if (!payoffChecks.allow(request.ip)) {
        throw new ApiError(429, "request.rate_limited", t.api.request.tooOften, undefined, {
          "retry-after": "60",
        });
      }
      const missing = () =>
        new ApiError(404, "contract.payoff_not_found", t.api.contracts.payoffNotFound);
      const code = parseVerifyCode(request.params.code);
      if (code === null) throw missing();
      const { rows } = await db.execute<{ r: Record<string, string | boolean> | null }>(
        sql`select public.payoff_certificate_check(${code}) as r`,
      );
      const r = rows[0]?.r;
      if (!r) throw missing();
      if (r.revoked) {
        throw new ApiError(410, "contract.payoff_revoked", t.api.contracts.payoffRevoked);
      }
      reply.header("cache-control", "no-store");
      return {
        store: String(r.store),
        number: String(r.number),
        closedOn: String(r.closedOn),
        issuedOn: String(r.issuedOn),
      };
    },
  );

  // Байты документа — без входа, по подписи (как фото каталога): ссылку
  // открывает новая вкладка браузера, заголовка входа у неё нет.
  app.get(
    "/contract-documents/:docId",
    {
      schema: {
        operationId: "getContractDocumentFile",
        tags: ["contracts"],
        summary: "Документ договора по подписанной ссылке (живёт 5 минут)",
        params: z.object({ docId: z.uuid() }),
        querystring: z.object({ exp: z.coerce.number().int(), sig: z.string().min(1).max(100) }),
      },
    },
    async (request, reply) => {
      const { docId } = request.params;
      const { exp, sig } = request.query;
      const missing = () =>
        new ApiError(404, "contract.document_not_found", t.api.contracts.documentNotFound);
      if (!urls.verify(docId, exp, sig)) throw missing();
      const { rows } = await withRlsContext(
        db,
        { userId: null, orgId: null, surface: "system" },
        (tx) =>
          tx.execute<{ key: string; mime: string; number: string }>(
            sql`select * from public.contract_file_for_download(${docId}::uuid)`,
          ),
      );
      const meta = rows[0];
      if (meta === undefined) throw missing();
      const bytes = await storage.get(meta.key);
      if (bytes === null) throw missing();
      const ext = meta.mime === "application/pdf" ? "pdf" : (meta.mime.split("/")[1] ?? "bin");
      return (
        reply
          .header("content-type", meta.mime)
          // В документе паспорт: браузер и прокси не хранят копию (риски E1.4).
          .header("cache-control", "no-store, private")
          .header("pragma", "no-cache")
          .header("x-content-type-options", "nosniff")
          .header("referrer-policy", "no-referrer")
          .header(
            "content-disposition",
            `inline; filename="contract-${encodeURIComponent(meta.number)}.${ext}"`,
          )
          .send(bytes)
      );
    },
  );

  await app.register(async (scope) => {
    const org = scope.withTypeProvider<ZodTypeProvider>();
    org.addHook("onRequest", authenticate);

    org.get(
      "/org/contracts",
      {
        config: { action: "contracts.view" },
        schema: {
          operationId: "listContracts",
          tags: ["contracts"],
          summary:
            "Договоры магазина: поиск по номеру, ФИО, цифрам телефона и паспорту; фильтры — статус, просрочка, кто оформил, период",
          security: BEARER,
          querystring: contractListQuerySchema,
          response: { 200: contractListResponseSchema, ...errors },
        },
      },
      async (request) => {
        const { status, q, personId, overdue, seller, from, to, offset } = request.query;
        // Серия и номер паспорта целиком — ещё и по хэшу (11.11.2026, 0049).
        const passport = vault ? passportQuery(q) : null;
        const passportHash =
          passport && vault ? vault.hash(passport.series, passport.number) : null;
        const rows = await request
          .withRls(async (tx) => {
            const res = await tx.execute<Json>(
              sql`select * from public.org_contract_list(${status ?? null}, ${q ?? null},
                    ${personId ?? null}::uuid, ${overdue === "1"}, ${seller ?? null}::uuid,
                    ${from ?? null}::date, ${to ?? null}::date, ${CLIENTS.pageSize}, ${offset},
                    ${passportHash}::bytea)`,
            );
            const marks = await loadMarks(
              tx,
              null,
              res.rows.map((r) => String(r.person_id)),
            );
            const briefs = await loadContractBriefs(
              tx,
              res.rows.map((r) => String(r.id)),
            );
            for (const r of res.rows) {
              r.mark = marks.get(String(r.person_id)) ?? NO_MARK;
              r.brief = briefs.get(String(r.id)) ?? NO_BRIEF;
            }
            return res.rows;
          })
          .catch(rethrow);
        return {
          items: rows.map((r) => ({
            id: String(r.id),
            number: String(r.number),
            status: r.status as ContractCard["status"],
            client: {
              id: String(r.person_id),
              lastName: String(r.last_name),
              firstName: String(r.first_name),
              middleName: str(r.middle_name),
              phone: str(r.phone),
              mark: r.mark as ClientMark,
            },
            totalKop: num(r.total_price),
            downKop: num(r.down_payment),
            remainingKop: num(r.remaining_total),
            waivedKop: num(r.waived_total),
            termMonths: num(r.term_months),
            nextDueDate: r.next_due_date ? String(r.next_due_date).slice(0, 10) : null,
            overdueKop: num(r.overdue_amount),
            overdueDays: num(r.overdue_days),
            nextDueKop: r.next_due_amount === null ? null : num(r.next_due_amount),
            sellerId: str(r.created_by),
            sellerName: str(r.seller_name),
            createdAt: iso(r.created_at),
            ...(r.brief as ContractBrief),
          })),
          total: num(rows[0]?.total ?? 0),
          pageSize: CLIENTS.pageSize,
        };
      },
    );

    /** Посчитать черновик ядром и записать функцией базы. */
    const saveDraft = async (
      tx: DbTx,
      orgId: string,
      id: string,
      body: z.infer<typeof contractDraftBodySchema>,
      create: boolean,
      ip: string,
    ) => {
      const tariff = await loadTariff(tx, orgId, body.tariffId);
      let payload: ReturnType<typeof draftPayload>;
      try {
        payload = draftPayload(tariff, body, priceContract(tariff, body));
      } catch (error) {
        if (error instanceof CoreError) {
          throw new ApiError(
            400,
            error.code === "price_out_of_tariff"
              ? "contract.price_out_of_range"
              : "contract.term_invalid",
            error.message,
            [{ field: "body", code: error.code, message: error.message }],
          );
        }
        throw error;
      }
      const fn = create ? sql`public.create_contract_draft` : sql`public.update_contract_draft`;
      await tx.execute(
        sql`select ${fn}(${id}::uuid, ${body.personId}::uuid, ${JSON.stringify(payload.terms)}::jsonb,
              ${JSON.stringify(payload.items)}::jsonb, ${JSON.stringify(payload.schedule)}::jsonb,
              ${body.overrideReason ?? null}, ${ip}::inet)`,
      );
    };

    org.post(
      "/org/contracts",
      {
        config: { action: "contracts.create" },
        schema: {
          operationId: "createContractDraft",
          tags: ["contracts"],
          summary: "Черновик договора: клиент, товары, условия, срок, взнос, первый платёж",
          security: BEARER,
          body: contractDraftBodySchema,
          response: { 201: contractCardSchema, ...errors },
        },
      },
      async (request, reply) => {
        const id = randomUUID();
        const result = await request
          .withRls(async (tx) => {
            await saveDraft(tx, staffOf(authOf(request)).orgId, id, request.body, true, request.ip);
            return card(tx, id);
          })
          .catch(rethrow);
        reply.code(201);
        return result;
      },
    );

    org.get(
      "/org/contracts/:id",
      {
        config: { action: "contracts.view" },
        schema: {
          operationId: "getContract",
          tags: ["contracts"],
          summary: "Договор: товары, график, поручители, подписи, документы, платежи, журнал",
          security: BEARER,
          params: contractIdParamsSchema,
          response: { 200: contractCardSchema, ...errors },
        },
      },
      async (request) => request.withRls((tx) => card(tx, request.params.id)).catch(rethrow),
    );

    org.put(
      "/org/contracts/:id",
      {
        config: { action: "contracts.create" },
        schema: {
          operationId: "updateContractDraft",
          tags: ["contracts"],
          summary: "Правка черновика целиком (после фиксации условий — нельзя)",
          security: BEARER,
          params: contractIdParamsSchema,
          body: contractDraftBodySchema,
          response: { 200: contractCardSchema, ...errors },
        },
      },
      async (request) =>
        request
          .withRls(async (tx) => {
            await saveDraft(
              tx,
              staffOf(authOf(request)).orgId,
              request.params.id,
              request.body,
              false,
              request.ip,
            );
            return card(tx, request.params.id);
          })
          .catch(rethrow),
    );

    org.put(
      "/org/contracts/:id/guarantors/:personId",
      {
        config: { action: "contracts.create" },
        schema: {
          operationId: "setContractGuarantor",
          tags: ["contracts"],
          summary: "Поручитель черновика (фаза 1 — подпись на бумаге)",
          security: BEARER,
          params: contractGuarantorParamsSchema,
          body: contractGuarantorBodySchema,
          response: { 200: contractCardSchema, ...errors },
        },
      },
      async (request) =>
        request
          .withRls(async (tx) => {
            await tx.execute(
              sql`select public.contract_set_guarantor(${request.params.id}::uuid,
                    ${request.params.personId}::uuid, ${request.body.relation ?? null}, false)`,
            );
            return card(tx, request.params.id);
          })
          .catch(rethrow),
    );

    org.delete(
      "/org/contracts/:id/guarantors/:personId",
      {
        config: { action: "contracts.create" },
        schema: {
          operationId: "removeContractGuarantor",
          tags: ["contracts"],
          summary: "Убрать поручителя из черновика",
          security: BEARER,
          params: contractGuarantorParamsSchema,
          response: { 200: contractCardSchema, ...errors },
        },
      },
      async (request) =>
        request
          .withRls(async (tx) => {
            await tx.execute(
              sql`select public.contract_set_guarantor(${request.params.id}::uuid,
                    ${request.params.personId}::uuid, null, true)`,
            );
            return card(tx, request.params.id);
          })
          .catch(rethrow),
    );

    org.post(
      "/org/contracts/:id/goods-inspected",
      {
        config: { action: "contracts.create" },
        schema: {
          operationId: "markContractGoodsInspected",
          tags: ["contracts"],
          summary: "«Клиент видел товар» — без этого в шафиитском профиле договор не подписать",
          security: BEARER,
          params: contractIdParamsSchema,
          response: { 200: contractCardSchema, ...errors },
        },
      },
      async (request) =>
        request
          .withRls(async (tx) => {
            await tx.execute(
              sql`select public.contract_goods_inspected(${request.params.id}::uuid, ${request.ip}::inet)`,
            );
            return card(tx, request.params.id);
          })
          .catch(rethrow),
    );

    org.post(
      "/org/contracts/:id/sign/start",
      {
        config: { action: "contracts.create" },
        schema: {
          operationId: "startContractSigning",
          tags: ["contracts"],
          summary: "Зафиксировать условия: PDF договора, после этого условия не меняются",
          security: BEARER,
          params: contractIdParamsSchema,
          response: { 200: contractCardSchema, ...errors },
        },
      },
      async (request) => {
        if (vault === null) {
          throw new ApiError(503, "client.vault_unavailable", t.api.clients.vaultUnavailable);
        }
        const id = request.params.id;
        return request
          .withRls(async (tx) => {
            // Сначала данные PDF — они берут договор под замок; карточка читается
            // уже под ним: PDF строится ровно по тем условиям, что фиксируются.
            const { rows } = await tx.execute<{ data: Json | null }>(
              sql`select public.org_contract_pdf_data(${id}::uuid, ${request.ip}::inet) as data`,
            );
            const data = rows[0]?.data;
            if (!data) throw notFound();
            const { card: c, personId } = await cardRaw(tx, id);
            if (c.status !== "draft") throw wrongState();
            const org = data.org as Json;
            const enc = data.passportEnc ? String(data.passportEnc) : null;
            const passport = enc === null ? null : vault.open(personId, Buffer.from(enc, "base64"));
            const input: ContractPdfInput = {
              number: c.number,
              date: businessToday(),
              seller: {
                name: String(org.legalName ?? org.name),
                inn: str(org.inn),
                address: str(org.address),
                phone: str(org.phone),
              },
              buyer: {
                name: fullName(c.client),
                birthDate: str(data.birthDate),
                passport:
                  passport === null
                    ? null
                    : t.contracts.pdf.passport(passport.series, passport.number),
                phone: c.client.phone === null ? null : formatPhoneE164(c.client.phone),
              },
              items: c.items.map((i) => ({
                name: i.name,
                serial: i.serial,
                qty: i.qty,
                unitPriceKop: BigInt(i.unitPriceKop),
                amountKop: BigInt(i.amountKop),
              })),
              priceKop: BigInt(c.priceKop),
              downKop: BigInt(c.downKop),
              markupKop: BigInt(c.markupKop),
              totalKop: BigInt(c.totalKop),
              remainingKop: BigInt(c.remainingKop),
              markupShare: c.markupShareBp === null ? null : formatShareBp(c.markupShareBp),
              schedule: c.schedule.map((r) => ({
                seq: r.seq,
                dueDate: r.dueDate,
                amountKop: BigInt(r.amountKop),
              })),
              clauses: c.clauses,
              guarantors: c.guarantors.map((g) => ({ name: fullName(g), relation: g.relation })),
              inspected: c.shariaProfile !== "aaoifi",
              consent: t.legal.consent,
            };
            const pdf = await renderContractPdf(input);
            const fileId = randomUUID();
            const key = `contracts/${staffOf(authOf(request)).orgId}/${fileId}.pdf`;
            const sha = createHash("sha256").update(pdf).digest("hex");
            await tx.execute(
              sql`select public.contract_sign_start(${id}::uuid, ${data.updatedAt as string}::timestamptz,
                    ${fileId}::uuid, ${key}, ${pdf.length}, ${sha}, ${request.ip}::inet)`,
            );
            // Версия согласия, страница которого вошла в PDF (0037, цикл 9).
            await tx.execute(
              sql`select public.contract_consent_set(${id}::uuid, ${t.legal.consent.version})`,
            );
            // Байты — последними: сбой записи откатывает и учёт.
            await storage.put(key, pdf);
            return card(tx, id);
          })
          .catch(rethrow);
      },
    );

    org.post(
      "/org/contracts/:id/confirm/start",
      {
        config: { action: "contracts.sign" },
        schema: {
          operationId: "startContractConfirm",
          tags: ["contracts"],
          summary: "Подтверждение клиентом: номер, на который он звонит со своего телефона (D-031)",
          security: BEARER,
          params: contractIdParamsSchema,
          response: { 200: contractConfirmStartSchema, ...errors },
        },
      },
      async (request) => {
        const id = request.params.id;
        const otpId = randomUUID();
        const code = provider.method === "code" ? generateOtpCode() : null;
        const codeHash = otpCodeHash(config.OTP_SECRET, otpId, code ?? `call:${randomUUID()}`);
        const phone = await request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ phone: string }>(
              sql`select public.contract_confirm_start(${id}::uuid, ${otpId}::uuid, ${codeHash},
                    ${OTP.ttlSec}, ${request.ip}::inet) as phone`,
            );
            return String(rows[0]?.phone);
          })
          .catch(rethrow);
        const unavailable = () =>
          new ApiError(503, "contract.provider_unavailable", t.api.contracts.providerUnavailable);
        const retire = () =>
          db.update(otpCodes).set({ consumedAt: sql`now()` }).where(eq(otpCodes.id, otpId));
        if (provider.method === "code" && code !== null) {
          try {
            await provider.send(phone, code);
          } catch {
            await retire();
            throw unavailable();
          }
          const devCode =
            config.NODE_ENV === "development" && provider instanceof DevOtpProvider
              ? { devCode: code }
              : {};
          return {
            method: "code" as const,
            otpId,
            expiresInSec: OTP.ttlSec,
            clientPhoneMasked: maskPhone(phone),
            ...devCode,
          };
        }
        if (provider.method !== "call") throw unavailable();
        const started = await provider.start(phone, request.ip);
        if (!started.ok) {
          await retire();
          throw unavailable();
        }
        await db
          .update(otpCodes)
          .set({
            context: sql`${otpCodes.context} || ${JSON.stringify({ method: "call", checkId: started.checkId })}::jsonb`,
          })
          .where(eq(otpCodes.id, otpId));
        return {
          method: "call" as const,
          otpId,
          expiresInSec: OTP.ttlSec,
          clientPhoneMasked: maskPhone(phone),
          callPhone: started.callPhone,
          callPhonePretty: started.callPhonePretty,
        };
      },
    );

    org.post(
      "/org/contracts/:id/confirm/verify",
      {
        config: { action: "contracts.sign" },
        schema: {
          operationId: "verifyContractConfirm",
          tags: ["contracts"],
          summary: "Проверить звонок клиента (или код у провайдера dev); 202 — звонка ещё нет",
          security: BEARER,
          params: contractIdParamsSchema,
          body: contractVerifyBodySchema,
          response: { 200: contractCardSchema, 202: contractConfirmWaitingSchema, ...errors },
        },
      },
      async (request, reply) => {
        const { id } = request.params;
        const { otpId, code } = request.body;
        const invalid = () =>
          new ApiError(400, "contract.confirm_invalid", t.api.contracts.confirmInvalid);
        const [row] = await db
          .select({
            purpose: otpCodes.purpose,
            context: otpCodes.context,
            codeHash: otpCodes.codeHash,
            attempts: otpCodes.attempts,
            consumedAt: otpCodes.consumedAt,
            expired: sql<boolean>`${otpCodes.expiresAt} <= now()`,
          })
          .from(otpCodes)
          .where(eq(otpCodes.id, otpId));
        const context = (row?.context ?? {}) as {
          contractId?: string;
          orgId?: string;
          checkId?: string;
        };
        if (
          row === undefined ||
          row.purpose !== "contract_confirm" ||
          context.contractId !== id ||
          context.orgId !== staffOf(authOf(request)).orgId ||
          row.consumedAt !== null
        ) {
          throw invalid();
        }
        if (row.expired) {
          throw new ApiError(400, "contract.confirm_expired", t.api.contracts.confirmExpired);
        }
        if (context.checkId) {
          if (provider.method !== "call") throw invalid();
          const now = Date.now();
          const last = lastPoll.get(otpId);
          if (last !== undefined && now - last < CALL_POLL_INTERVAL_MS) {
            reply.code(202);
            return { status: "waiting" as const, retryInSec: CALL_RETRY_SEC };
          }
          lastPoll.set(otpId, now);
          if (lastPoll.size > 10_000) lastPoll.clear();
          const status = await provider.status(context.checkId);
          if (status === "waiting") {
            reply.code(202);
            return { status: "waiting" as const, retryInSec: CALL_RETRY_SEC };
          }
          if (status === "expired") {
            await db.update(otpCodes).set({ consumedAt: sql`now()` }).where(eq(otpCodes.id, otpId));
            throw new ApiError(400, "contract.confirm_expired", t.api.contracts.confirmExpired);
          }
          if (status === "provider_error") {
            throw new ApiError(
              503,
              "contract.provider_unavailable",
              t.api.contracts.providerUnavailable,
            );
          }
          lastPoll.delete(otpId);
        } else {
          if (code === undefined) {
            throw new ApiError(400, "contract.code_wrong", t.api.contracts.codeWrong);
          }
          // Попытка засчитывается до сравнения и одним UPDATE: параллельные
          // запросы не обойдут лимит (ревью E1.4а, п. 7; как во входе).
          const counted = await db
            .update(otpCodes)
            .set({ attempts: sql`${otpCodes.attempts} + 1` })
            .where(
              and(
                eq(otpCodes.id, otpId),
                sql`${otpCodes.attempts} < ${OTP.maxAttempts}`,
                sql`${otpCodes.consumedAt} is null`,
              ),
            )
            .returning({ attempts: otpCodes.attempts });
          if (counted.length === 0) throw invalid();
          const expected = Buffer.from(row.codeHash);
          const given = Buffer.from(otpCodeHash(config.OTP_SECRET, otpId, code));
          if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
            if ((counted[0]?.attempts ?? 0) >= OTP.maxAttempts) {
              await db
                .update(otpCodes)
                .set({ consumedAt: sql`now()` })
                .where(eq(otpCodes.id, otpId));
            }
            throw new ApiError(400, "contract.code_wrong", t.api.contracts.codeWrong);
          }
        }
        return request
          .withRls(async (tx) => {
            await tx.execute(
              sql`select public.contract_sign_confirm(${id}::uuid, ${otpId}::uuid, ${request.ip}::inet)`,
            );
            return card(tx, id);
          })
          .catch(rethrow);
      },
    );

    org.post(
      "/org/contracts/:id/sign/paper",
      {
        config: { action: "contracts.sign" },
        bodyLimit: 9 * 1024 * 1024,
        schema: {
          operationId: "signContractOnPaper",
          tags: ["contracts"],
          summary: "Подписан на бумаге: фото подписанной страницы (в общий рейтинг не идёт)",
          security: BEARER,
          params: contractIdParamsSchema,
          body: contractPaperBodySchema,
          response: { 200: contractCardSchema, ...errors },
        },
      },
      async (request) => {
        const image = Buffer.from(request.body.image, "base64");
        const mime = sniffImage(image);
        if (mime === null || image.length > SCAN_MAX_BYTES) {
          throw new ApiError(400, "contract.scan_not_image", t.api.contracts.scanNotImage);
        }
        const id = request.params.id;
        const fileId = randomUUID();
        const key = `contracts/${staffOf(authOf(request)).orgId}/${fileId}`;
        const sha = createHash("sha256").update(image).digest("hex");
        return request
          .withRls(async (tx) => {
            await tx.execute(
              sql`select public.contract_sign_paper(${id}::uuid, ${fileId}::uuid, ${key}, ${mime},
                    ${image.length}, ${sha}, ${request.ip}::inet)`,
            );
            await storage.put(key, image);
            return card(tx, id);
          })
          .catch(rethrow);
      },
    );

    org.post(
      "/org/contracts/:id/activate",
      {
        config: { action: "contracts.sign" },
        schema: {
          operationId: "activateContract",
          tags: ["contracts"],
          summary:
            "Первый взнос и начало договора. Повтор с тем же Idempotency-Key не создаёт второй платёж",
          description:
            "Обязателен заголовок Idempotency-Key: UUID, один на договор (создаёт устройство). Без него — 400 contract.idempotency_required.",
          security: BEARER,
          params: contractIdParamsSchema,
          body: contractActivateBodySchema,
          response: { 200: contractCardSchema, ...errors },
        },
      },
      async (request) => {
        // Заголовок не в схеме маршрута: сгенерированный клиент проверял бы его
        // как объект, а получает Headers — и отказывал бы. Проверяем здесь.
        const raw = request.headers["idempotency-key"];
        const key = typeof raw === "string" ? raw.trim().toLowerCase() : "";
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(key)) {
          throw new ApiError(
            400,
            "contract.idempotency_required",
            t.api.contracts.idempotencyRequired,
          );
        }
        const id = request.params.id;
        return request
          .withRls(async (tx) => {
            await tx.execute(
              sql`select public.contract_activate(${id}::uuid, ${request.body.downPaymentMethod ?? null},
                    ${key}::uuid, ${request.ip}::inet)`,
            );
            return card(tx, id);
          })
          .catch(rethrow);
      },
    );

    org.post(
      "/org/contracts/:id/cancel",
      {
        config: { action: "contracts.cancel" },
        schema: {
          operationId: "cancelContract",
          tags: ["contracts"],
          summary: "Отмена с причиной: черновик, на подтверждении или сутки без платежей",
          security: BEARER,
          params: contractIdParamsSchema,
          body: contractCancelBodySchema,
          response: { 200: contractCardSchema, ...errors },
        },
      },
      async (request) =>
        request
          .withRls(async (tx) => {
            await tx.execute(
              sql`select public.cancel_contract(${request.params.id}::uuid, ${request.body.reason},
                    ${request.ip}::inet)`,
            );
            return card(tx, request.params.id);
          })
          .catch(rethrow),
    );

    org.get(
      "/org/contracts/:id/documents/:docId",
      {
        config: { action: "contracts.documents" },
        schema: {
          operationId: "getContractDocumentLink",
          tags: ["contracts"],
          summary: "Ссылка на документ договора на 5 минут; каждая выдача — в журнал договора",
          security: BEARER,
          params: contractDocumentParamsSchema,
          response: { 200: contractDocumentLinkSchema, ...errors },
        },
      },
      async (request, reply) => {
        const { id, docId } = request.params;
        const found = await request
          .withRls(async (tx) => {
            const { rows } = await tx.execute<{ file_key: string }>(
              sql`select * from public.org_contract_document(${id}::uuid, ${docId}::uuid, ${request.ip}::inet)`,
            );
            return rows.length > 0;
          })
          .catch(rethrow);
        if (!found) {
          throw new ApiError(404, "contract.document_not_found", t.api.contracts.documentNotFound);
        }
        reply.header("cache-control", "no-store");
        return { url: urls.url(docId), expiresInSec: CONTRACTS.documentLinkTtlSec };
      },
    );

    org.post(
      "/org/contracts/:id/payoff-certificate",
      {
        config: { action: "contracts.payoffCertificate" },
        schema: {
          operationId: "issuePayoffCertificate",
          tags: ["contracts"],
          summary:
            "Справка «Долга нет» по закрытому договору: выдать (одна на договор) и ссылка на PDF на 5 минут",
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
  });
};
