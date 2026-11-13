// Перенос клиентов и рассрочек из тетради (E2.5, D-121; 12 §3.5):
//   GET  /v1/org/client-imports/template   образец xlsx
//   POST /v1/org/client-imports/check      файл (+ колонки) → проверка; ничего не пишет
//   POST /v1/org/client-imports            файл + колонки → загрузка и отчёт
//   GET  /v1/org/client-imports            последние загрузки магазина
// Только владелец (clients.import). Файл не хранится — в нём паспорта (D-023):
// загрузка присылает его ещё раз. Строка — две транзакции (клиент, затем его
// рассрочка): ошибка строки не задевает другие, повтор файла не задваивает
// (import_ref в базе).
import { randomUUID } from "node:crypto";
import {
  CLIENT_IMPORT_FILE_MAX_BYTES,
  type ClientImportField,
  type ClientImportIssue,
  type ClientImportReport,
  type ClientImportResult,
  type ClientImportRow,
  clientImportCheckBodySchema,
  clientImportListSchema,
  clientImportReportSchema,
  clientImportRunBodySchema,
  downloadFileSchema,
} from "@rasrochka/contracts";
import { businessToday, CLIENT_IMPORT } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { authOf } from "../auth/authenticate";
import { readSheet, type Sheet, SheetError } from "../catalog-import/sheet";
import { guessColumns, needsMapping } from "../client-import/columns";
import { applyKnown, type Known, type PlannedRow, planRows } from "../client-import/plan";
import { templateWorkbook } from "../client-import/template";
import type { PassportVault } from "../crypto/passport";
import type { DbTx } from "../db/client";
import { sqlState } from "../db/sql-state";
import { ApiError, errorResponseSchema } from "../http/errors";
import { staffOf } from "../http/staff";
import { BEARER } from "./auth";

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  409: errorResponseSchema,
  503: errorResponseSchema,
} as const;

const T = t.clientImport;
const BODY_LIMIT = Math.ceil((CLIENT_IMPORT_FILE_MAX_BYTES * 4) / 3) + 64 * 1024;

type Fields = Array<ClientImportField | null>;

interface Prepared {
  sheet: Sheet;
  headerIndex: number;
  fields: Fields;
  rows: PlannedRow[];
}

function decode(base64: string): Sheet {
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length > CLIENT_IMPORT_FILE_MAX_BYTES) {
    throw new ApiError(400, "client_import.too_large", T.api.tooLarge(CLIENT_IMPORT.fileMaxMb));
  }
  try {
    return readSheet(bytes);
  } catch (error) {
    if (error instanceof SheetError)
      throw new ApiError(400, "client_import.bad_file", error.message);
    throw error;
  }
}

/** Разбор файла и план строк (без данных магазина). */
function prepare(
  base64: string,
  columns: Array<{ index: number; field: ClientImportField | null }> | undefined,
): Prepared {
  const sheet = decode(base64);
  const guess = guessColumns(sheet.rows);
  const width = Math.max(0, ...sheet.rows.map((r) => r.length));
  let fields: Fields = Array.from({ length: width }, (_, i) => guess.fields[i] ?? null);
  if (columns !== undefined) {
    fields = Array(width).fill(null);
    const taken = new Set<ClientImportField>();
    for (const c of columns) {
      if (c.index >= width || c.field === null || taken.has(c.field)) continue;
      taken.add(c.field);
      fields[c.index] = c.field;
    }
  }
  const data = sheet.rows
    .slice(guess.headerIndex + 1)
    .filter((r) => r.some((c) => c.text !== "")).length;
  if (data > CLIENT_IMPORT.rowsMax) {
    throw new ApiError(
      400,
      "client_import.too_many_rows",
      T.api.tooManyRows(data, CLIENT_IMPORT.rowsMax),
    );
  }
  const rows = needsMapping(fields)
    ? []
    : planRows({
        rows: sheet.rows,
        headerIndex: guess.headerIndex,
        fields,
        today: businessToday(),
      });
  return { sheet, headerIndex: guess.headerIndex, fields, rows };
}

/** Своё магазина: клиенты с телефонами файла и уже перенесённые строки. */
async function loadKnown(tx: DbTx, rows: PlannedRow[]): Promise<Known> {
  const phones = [...new Set(rows.flatMap((r) => (r.client ? [r.client.phone] : [])))];
  const refs = [...new Set(rows.flatMap((r) => (r.contract ? [r.contract.ref] : [])))];
  const { rows: out } = await tx.execute<{
    j: { clients: Array<Record<string, unknown>>; refs: string[] };
  }>(
    // Массивы — через JSON: пустой массив и любые знаки в № договора без экранирования.
    sql`select public.import_known(
          array(select pg_catalog.jsonb_array_elements_text(${JSON.stringify(phones)}::jsonb)),
          array(select pg_catalog.jsonb_array_elements_text(${JSON.stringify(refs)}::jsonb))) as j`,
  );
  const j = out[0]?.j ?? { clients: [], refs: [] };
  return {
    clients: new Map(
      j.clients.map((c) => [
        String(c.phone),
        {
          lastName: String(c.lastName),
          firstName: String(c.firstName),
          middleName: c.middleName === null ? null : String(c.middleName),
          hasPassport: Boolean(c.hasPassport),
        },
      ]),
    ),
    refs: new Set(j.refs),
  };
}

function columnsOf(p: Prepared) {
  const header = p.sheet.rows[p.headerIndex] ?? [];
  return p.fields.map((field, index) => ({
    index,
    header: header[index]?.text ?? "",
    field,
    samples: p.sheet.rows
      .slice(p.headerIndex + 1)
      .map((r) => r[index]?.text ?? "")
      .filter((s) => s !== "")
      .slice(0, 3),
  }));
}

function report(
  p: Prepared,
  fileName: string,
  rows: ClientImportRow[],
  importId: string | null,
  result: ClientImportResult | null,
): ClientImportReport {
  const count = (s: ClientImportRow["status"]) => rows.filter((r) => r.status === s).length;
  const ready = p.rows.filter((r) => r.status === "ready");
  return {
    importId,
    fileName,
    needsMapping: needsMapping(p.fields),
    headerRow: p.headerIndex + 1,
    columns: columnsOf(p),
    stats: {
      total: rows.length,
      ready: count("ready") + count("done"),
      errors: count("error"),
      existing: count("existing"),
      warnings: rows.filter(
        (r) => r.status !== "error" && r.issues.length > 0 && r.status !== "existing",
      ).length,
      contracts: ready.filter((r) => r.contract !== null).length,
    },
    rows: rows.filter((r) => r.issues.length > 0).slice(0, CLIENT_IMPORT.errorRowsMax),
    result,
  };
}

const toRow = (r: PlannedRow): ClientImportRow => ({
  row: r.row,
  status: r.status,
  issues: r.issues,
  cells: r.cells,
});

/** Исход import_client, при котором строка не загружается, → замечание. */
const CLIENT_FAIL: Record<string, string> = {
  other_name: T.issue.phoneOtherClient,
  passport_other: T.issue.passportOtherClient,
  phone_taken: T.issue.phoneTaken,
  link_mismatch: T.issue.linkMismatch,
  limit: T.issue.limit,
};

export const clientImportRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  vault: PassportVault | null;
}> = async (app, { authenticate, vault }) => {
  app.addHook("onRequest", authenticate);

  app.get(
    "/org/client-imports/template",
    {
      config: { action: "clients.import" },
      schema: {
        operationId: "clientImportTemplate",
        tags: ["imports"],
        summary: "Образец файла для переноса клиентов и рассрочек",
        security: BEARER,
        response: { 200: downloadFileSchema, ...errors },
      },
    },
    async () => ({
      fileName: T.file.templateName,
      contentBase64: templateWorkbook().toString("base64"),
    }),
  );

  app.post(
    "/org/client-imports/check",
    {
      config: { action: "clients.import" },
      bodyLimit: BODY_LIMIT,
      schema: {
        operationId: "checkClientImport",
        tags: ["imports"],
        summary: "Проверить файл: колонки, строки с ошибками; ничего не пишет",
        security: BEARER,
        body: clientImportCheckBodySchema,
        response: { 200: clientImportReportSchema, ...errors },
      },
    },
    async (request) => {
      staffOf(authOf(request));
      const p = prepare(request.body.contentBase64, request.body.columns);
      if (p.rows.length > 0) {
        const known = await request.withRls((tx) => loadKnown(tx, p.rows));
        p.rows = applyKnown(p.rows, known);
      }
      return report(p, request.body.fileName, p.rows.map(toRow), null, null);
    },
  );

  app.post(
    "/org/client-imports",
    {
      config: { action: "clients.import" },
      bodyLimit: BODY_LIMIT,
      schema: {
        operationId: "runClientImport",
        tags: ["imports"],
        summary:
          "Загрузить клиентов и рассрочки: каждая строка — своя транзакция, повтор не задваивает",
        security: BEARER,
        body: clientImportRunBodySchema,
        response: { 201: clientImportReportSchema, ...errors },
      },
    },
    async (request, reply) => {
      staffOf(authOf(request));
      const p = prepare(request.body.contentBase64, request.body.columns);
      if (needsMapping(p.fields)) {
        throw new ApiError(400, "client_import.needs_mapping", T.api.needsMapping);
      }
      p.rows = applyKnown(p.rows, await request.withRls((tx) => loadKnown(tx, p.rows)));
      if (vault === null && p.rows.some((r) => r.status === "ready" && r.client?.passport)) {
        throw new ApiError(503, "client.vault_unavailable", T.api.vault);
      }
      const importId = randomUUID();
      const stats = {
        total: p.rows.length,
        ready: p.rows.filter((r) => r.status === "ready").length,
      };
      await request
        .withRls((tx) =>
          tx.execute(sql`select public.import_begin(${importId}::uuid, ${request.body.fileName}::text,
                ${JSON.stringify({ headerIndex: p.headerIndex, fields: p.fields })}::jsonb,
                ${JSON.stringify(stats)}::jsonb, ${request.ip}::inet)`),
        )
        .catch((error: unknown) => {
          if (sqlState(error) === "RS409")
            throw new ApiError(409, "client_import.running", T.api.running);
          throw error;
        });

      const result: ClientImportResult = {
        clientsCreated: 0,
        clientsLinked: 0,
        clientsExisting: 0,
        contractsCreated: 0,
        contractsExisting: 0,
        errors: 0,
      };
      const out: ClientImportRow[] = [];
      const fail = (r: PlannedRow, code: string, text: string) => {
        const issues: ClientImportIssue[] = [
          ...r.issues,
          { field: null, code, level: "error", text },
        ];
        out.push({ row: r.row, status: "error", issues, cells: r.cells });
        result.errors += 1;
      };
      /** Строку отвергла база (лимит, данные) — замечание; остальное обрывает загрузку. */
      const rowFailed = (r: PlannedRow, error: unknown) => {
        const state = sqlState(error);
        if (state === "RS429") fail(r, "client.limit", T.issue.limit);
        else if (state !== undefined && /^(RS|22|23)/.test(state)) {
          request.log.warn({ row: r.row, state }, "перенос из тетради: строка не записана");
          fail(r, `row.${state}`, T.issue.failed);
        } else throw error;
      };
      let failed = false;
      try {
        for (const r of p.rows) {
          if (r.status !== "ready" || r.client === null) {
            if (r.status === "error") result.errors += 1;
            else if (r.contract) result.contractsExisting += 1;
            else result.clientsExisting += 1;
            out.push(toRow(r));
            continue;
          }
          const c = r.client;
          const personId = randomUUID();
          let enc: Buffer | null = null;
          let hash: Buffer | null = null;
          let tail: string | null = null;
          if (c.passport && vault) {
            enc = vault.seal(personId, {
              ...c.passport,
              issuedBy: null,
              issuedAt: null,
              divisionCode: null,
            });
            hash = vault.hash(c.passport.series, c.passport.number);
            tail = c.passport.number.slice(-4);
          }
          // Клиент и рассрочка — две транзакции: клиент записан (и сосчитан в
          // лимит и журнал) до рассрочки. Иначе ошибка рассрочки откатывала бы
          // нового человека, и загрузка стала бы бесплатной проверкой «есть ли
          // номер или паспорт на платформе» (ревью E2.5). Рассрочка не легла —
          // исправленный файл догрузит её к уже записанному клиенту.
          let client: { outcome: string; personId?: string };
          try {
            client = await request.withRls(async (tx) => {
              const { rows } = await tx.execute<{ j: { outcome: string; personId?: string } }>(
                sql`select public.import_client(${importId}::uuid, ${personId}::uuid, ${c.last}::text, ${c.first}::text,
                      ${c.middle}::text, ${c.birthDate}::date, ${c.phone}::text, ${enc}::bytea, ${hash}::bytea,
                      ${tail}::text, ${request.ip}::inet) as j`,
              );
              return rows[0]?.j ?? { outcome: "failed" };
            });
          } catch (error) {
            rowFailed(r, error);
            continue;
          }
          const text = CLIENT_FAIL[client.outcome];
          if (text !== undefined || client.personId === undefined) {
            fail(r, `client.${client.outcome}`, text ?? T.issue.failed);
            continue;
          }
          if (client.outcome === "created") result.clientsCreated += 1;
          else if (client.outcome === "linked") result.clientsLinked += 1;
          else result.clientsExisting += 1;
          let contract: string | null = null;
          if (r.contract) {
            const k = r.contract;
            const owner = client.personId;
            try {
              contract = await request.withRls(async (tx) => {
                const { rows: done } = await tx.execute<{ o: string }>(
                  sql`select public.import_contract(${importId}::uuid, ${randomUUID()}::uuid, ${owner}::uuid,
                        ${k.ref}::text, ${JSON.stringify(k.terms)}::jsonb, ${JSON.stringify(k.items)}::jsonb,
                        ${JSON.stringify(k.schedule)}::jsonb, ${k.payment === null ? null : JSON.stringify(k.payment)}::jsonb,
                        ${request.ip}::inet) as o`,
                );
                return done[0]?.o ?? null;
              });
            } catch (error) {
              rowFailed(r, error);
              continue;
            }
          }
          if (contract === "created") result.contractsCreated += 1;
          if (contract === "existing") result.contractsExisting += 1;
          out.push({
            row: r.row,
            status: contract === "existing" ? "existing" : "done",
            issues: r.issues,
            cells: r.cells,
          });
        }
      } catch (error) {
        failed = true;
        throw error;
      } finally {
        const errorRows = out
          .filter((r) => r.status === "error")
          .map((r) => ({
            row: r.row,
            codes: r.issues.filter((i) => i.level === "error").map((i) => i.code),
          }));
        // Ошибка записи итогов не прячет исходную ошибку загрузки.
        await request
          .withRls((tx) =>
            tx.execute(sql`select public.import_finish(${importId}::uuid, ${JSON.stringify(result)}::jsonb,
                ${JSON.stringify(errorRows)}::jsonb, ${failed}::boolean, ${request.ip}::inet)`),
          )
          .catch((error: unknown) => {
            if (!failed) throw error;
            request.log.error({ err: error }, "перенос из тетради: итоги не записаны");
          });
      }
      reply.code(201);
      return report(p, request.body.fileName, out, importId, result);
    },
  );

  app.get(
    "/org/client-imports",
    {
      config: { action: "clients.import" },
      schema: {
        operationId: "listClientImports",
        tags: ["imports"],
        summary: "Последние переносы из тетради",
        security: BEARER,
        response: { 200: clientImportListSchema, ...errors },
      },
    },
    async (request) => {
      staffOf(authOf(request));
      return request.withRls(async (tx) => {
        const { rows } = await tx.execute<{
          id: string;
          file_name: string | null;
          status: string;
          created_at: string | Date;
          finished_at: string | Date | null;
          result: ClientImportResult | null;
        }>(sql`
          select i.id, i.file_name, i.status, i.created_at, i.finished_at, i.stats -> 'result' as result
            from public.imports i
           where i.org_id = public.app_org() and i.kind = 'contracts'
           order by i.created_at desc limit ${CLIENT_IMPORT.listMax}`);
        return {
          items: rows.map((r) => ({
            id: r.id,
            fileName: r.file_name ?? "",
            status: (["importing", "done"].includes(r.status) ? r.status : "failed") as
              | "importing"
              | "done"
              | "failed",
            createdAt: new Date(r.created_at).toISOString(),
            finishedAt: r.finished_at === null ? null : new Date(r.finished_at).toISOString(),
            result: r.result ?? null,
          })),
        };
      });
    },
  );
};
