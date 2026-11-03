// Загрузка товаров из Excel и выгрузка (этап 3 плана каталога, D-056, D-057):
//   GET  /v1/org/products/template        образец для заполнения (любой сотрудник)
//   GET  /v1/org/products/export          выгрузка товаров в Excel (владелец, продавец)
//   POST /v1/org/products/lookup          товары по артикулам — для фото архивом
//   POST /v1/org/imports                  загрузить файл → проверка (владелец)
//   GET  /v1/org/imports                  последние загрузки магазина
//   GET  /v1/org/imports/:id              проверка или ход загрузки
//   PUT  /v1/org/imports/:id/mapping      какая колонка что значит → проверка заново
//   POST /v1/org/imports/:id/apply        записать в каталог
//   POST /v1/org/imports/:id/undo         отменить загрузку целиком (24 часа)
//   GET  /v1/org/imports/:id/errors       строки с ошибками и «Что исправить»
// Загрузка файлом и отмена — только владелец: это массовые изменения цен
// (research/05 §6.3). Разбор — на сервере: браузерным данным сервер всё равно
// не доверяет (research/05 §3.8).
import { createHash, randomUUID } from "node:crypto";
import {
  downloadFileSchema,
  IMPORT_FILE_MAX_BYTES,
  IMPORT_ROWS_MAX,
  type ImportDto,
  type ImportField,
  type ImportStats,
  importApplySchema,
  importIdParamsSchema,
  importListSchema,
  importMappingSchema,
  importSchema,
  importUploadSchema,
  productLookupBodySchema,
  productLookupSchema,
} from "@rasrochka/contracts";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { authOf } from "../auth/authenticate";
import {
  type ApplyResult,
  applyNextBatch,
  ImportTakenOver,
  skipUnconfirmed,
  undoNextBatch,
} from "../catalog-import/apply";
import { guessColumns, headerSignature } from "../catalog-import/columns";
import type { PhotoImporter } from "../catalog-import/photo-worker";
import {
  type ExistingProduct,
  groupIssues,
  type PlannedRow,
  planRows,
} from "../catalog-import/plan";
import { type Cell, readSheet, type Sheet, SheetError } from "../catalog-import/sheet";
import { errorsWorkbook, exportWorkbook, templateWorkbook } from "../catalog-import/workbook";
import type { DbTx } from "../db/client";
import { files, importPhotos, importRows, imports, products } from "../db/schema";
import type { FileStorage } from "../files/storage";
import { ApiError, errorResponseSchema } from "../http/errors";
import { staffOf, staffWithRole } from "../http/staff";
import { BEARER } from "./auth";

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
} as const;

const UNDO_HOURS = 24;

/** SQLSTATE ошибки PostgreSQL сквозь обёртки Drizzle. */
function pgCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = current.cause;
  }
  return undefined;
}

const ownerOf = (auth: Parameters<typeof staffOf>[0]) =>
  staffWithRole(
    auth,
    ["owner"],
    "org.owner_only",
    "Загружать товары файлом может только владелец магазина",
  );
const editorOf = (auth: Parameters<typeof staffOf>[0]) =>
  staffWithRole(
    auth,
    ["owner", "manager"],
    "org.editor_only",
    "Выгружать товары могут владелец и продавец",
  );

const notFound = () => new ApiError(404, "import.not_found", "Такой загрузки нет");

/** Что храним в imports.mapping: колонки файла и выбор полей. */
interface StoredMapping {
  headerIndex: number;
  headers: string[];
  samples: string[][];
  fields: Array<ImportField | null>;
  priceAmbiguous: boolean;
  /** Сопоставление подтвердил человек — следующий такой файл возьмёт его сам. */
  confirmed: boolean;
  signature: string;
  hiddenRows: number;
}

interface StoredStats extends ImportStats {
  result?: ApplyResult & { skipped: number };
  options?: { includePriceJumps: boolean; includeSameTitle: boolean };
}

type ImportRow = typeof imports.$inferSelect;

function needsMapping(m: StoredMapping): boolean {
  const has = (f: ImportField) => m.fields.includes(f);
  return m.priceAmbiguous || !(has("title") || has("sku")) || !(has("price") || has("sku"));
}

const EMPTY_STATS: ImportStats = {
  total: 0,
  create: 0,
  update: 0,
  unchanged: 0,
  errors: 0,
  priceJumps: 0,
  sameTitle: 0,
  photoLinks: 0,
};

async function toDto(tx: DbTx, row: ImportRow): Promise<ImportDto> {
  const mapping = row.mapping as unknown as StoredMapping;
  const stats = (row.stats ?? EMPTY_STATS) as unknown as StoredStats;
  const { result, options: _options, ...plain } = stats;
  const [photos] = await tx
    .select({
      total: sql<number>`count(*)::int`,
      done: sql<number>`count(*) filter (where ${importPhotos.status} = 'done')::int`,
      failed: sql<number>`count(*) filter (where ${importPhotos.status} in ('failed', 'skipped'))::int`,
    })
    .from(importPhotos)
    .where(eq(importPhotos.importId, row.id));
  const since =
    row.status === "done" ? row.finishedAt : row.status === "failed" ? row.startedAt : null;
  const undoUntil =
    since !== null &&
    row.undoneAt === null &&
    (row.status === "done" || (result?.created ?? 0) + (result?.updated ?? 0) > 0)
      ? new Date(since.getTime() + UNDO_HOURS * 3600_000)
      : null;
  return {
    id: row.id,
    fileName: row.fileName ?? "файл",
    status: row.status as ImportDto["status"],
    needsMapping: needsMapping(mapping),
    headerRow: mapping.headerIndex + 1,
    columns: mapping.headers.map((header, index) => ({
      index,
      header,
      field: mapping.fields[index] ?? null,
      samples: mapping.samples
        .map((s) => s[index] ?? "")
        .filter((s) => s !== "")
        .slice(0, 3),
    })),
    stats: { ...EMPTY_STATS, ...plain },
    issues: (row.errors ?? []) as unknown as ImportDto["issues"],
    result: result ?? null,
    photos: photos ?? { total: 0, done: 0, failed: 0 },
    createdAt: row.createdAt.toISOString(),
    startedAt: row.startedAt?.toISOString() ?? null,
    finishedAt: row.finishedAt?.toISOString() ?? null,
    undoneAt: row.undoneAt?.toISOString() ?? null,
    undoUntil: undoUntil && undoUntil.getTime() > Date.now() ? undoUntil.toISOString() : null,
  };
}

/** Все товары магазина — для сверки со строками (5 000 товаров — один запрос). */
async function existingProducts(tx: DbTx, orgId: string): Promise<ExistingProduct[]> {
  const rows = await tx
    .select({
      id: products.id,
      title: products.title,
      price: products.price,
      sku: products.sku,
      barcode: products.barcode,
      description: products.description,
      stockStatus: products.stockStatus,
      installmentEnabled: products.installmentEnabled,
      archivedAt: products.archivedAt,
    })
    .from(products)
    .where(eq(products.orgId, orgId));
  return rows.map((p) => ({
    id: p.id,
    title: p.title,
    priceKop: Number(p.price),
    sku: p.sku ?? "",
    barcode: p.barcode,
    description: p.description,
    stockStatus: p.stockStatus,
    installmentEnabled: p.installmentEnabled,
    archived: p.archivedAt !== null,
  }));
}

function mappingFor(sheet: Sheet, remembered: StoredMapping | null): StoredMapping {
  const guess = guessColumns(sheet.rows);
  const headerRow = sheet.rows[guess.headerIndex] ?? [];
  // Ширина — до последней заполненной колонки заголовка и первых строк (не больше
  // COLUMNS_MAX: дальше лист не читается).
  const lastFilled = (row: Cell[]) => {
    for (let i = row.length - 1; i >= 0; i--) if (row[i]?.text) return i + 1;
    return 0;
  };
  const width = Math.max(
    lastFilled(headerRow),
    ...sheet.rows.slice(guess.headerIndex, guess.headerIndex + 50).map(lastFilled),
  );
  const headers = Array.from({ length: width }, (_, i) => headerRow[i]?.text || `Колонка ${i + 1}`);
  const samples = sheet.rows
    .slice(guess.headerIndex + 1)
    .filter((r) => r.some((c) => c.text !== ""))
    .slice(0, 3)
    .map((r) => headers.map((_, i) => (r[i]?.text ?? "").slice(0, 80)));
  const signature = headerSignature(headers);
  const fields = Array.from({ length: width }, (_, i) => guess.fields[i] ?? null);
  const useRemembered = remembered?.confirmed && remembered.signature === signature;
  return {
    headerIndex: guess.headerIndex,
    headers,
    samples,
    fields: useRemembered ? remembered.fields : fields,
    priceAmbiguous: useRemembered ? false : guess.priceAmbiguous,
    confirmed: Boolean(useRemembered),
    signature,
    hiddenRows: sheet.hiddenRows,
  };
}

/** Проверка: строки → import_rows (заново), итог — в imports. */
async function validate(
  tx: DbTx,
  row: ImportRow,
  sheet: Sheet,
  mapping: StoredMapping,
): Promise<ImportRow> {
  let planned: PlannedRow[] = [];
  let stats: ImportStats = EMPTY_STATS;
  let issues = groupIssues([], [], mapping.hiddenRows);
  if (!needsMapping(mapping)) {
    const plan = planRows({
      rows: sheet.rows,
      headerIndex: mapping.headerIndex,
      fields: mapping.fields,
      existing: await existingProducts(tx, row.orgId),
      hiddenRows: mapping.hiddenRows,
    });
    planned = plan.rows;
    stats = plan.stats;
    issues = plan.issues;
  }
  await tx.delete(importRows).where(eq(importRows.importId, row.id));
  for (let i = 0; i < planned.length; i += 1000) {
    await tx.insert(importRows).values(
      planned.slice(i, i + 1000).map((p) => ({
        importId: row.id,
        orgId: row.orgId,
        rowNo: p.rowNo,
        action: p.action,
        productId: p.productId,
        raw: p.raw,
        after: p.after as Record<string, unknown> | null,
        before: p.before as Record<string, unknown> | null,
        issues: p.issues,
      })),
    );
  }
  const [updated] = await tx
    .update(imports)
    .set({
      mapping: mapping as unknown as Record<string, unknown>,
      stats: stats as unknown as Record<string, unknown>,
      errors: issues as unknown as Record<string, unknown>,
      status: "ready",
    })
    .where(eq(imports.id, row.id))
    .returning();
  return updated as ImportRow;
}

function decodeFile(base64: string): Buffer {
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length > IMPORT_FILE_MAX_BYTES) {
    throw new ApiError(400, "import.too_large", "Файл больше 20 МБ. Разделите его на части");
  }
  return bytes;
}

function readOrFail(bytes: Buffer): Sheet {
  try {
    return readSheet(bytes);
  } catch (error) {
    if (error instanceof SheetError) throw new ApiError(400, "import.bad_file", error.message);
    throw error;
  }
}

export const importRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  storage: FileStorage;
  photos: PhotoImporter;
}> = async (app, { authenticate, storage, photos }) => {
  app.addHook("onRequest", authenticate);

  const loadImport = async (tx: DbTx, id: string, orgId: string): Promise<ImportRow> => {
    const [row] = await tx
      .select()
      .from(imports)
      .where(and(eq(imports.id, id), eq(imports.orgId, orgId), eq(imports.kind, "products")));
    if (row === undefined) throw notFound();
    return row;
  };

  const loadSheet = async (tx: DbTx, row: ImportRow): Promise<Sheet> => {
    const [file] = await tx.select().from(files).where(eq(files.id, row.fileId));
    const bytes = file ? await storage.get(file.key) : null;
    if (bytes === null)
      throw new ApiError(
        404,
        "import.file_missing",
        "Файл загрузки не найден — загрузите его снова",
      );
    return readOrFail(bytes);
  };

  // ---------------------------------------------------------------- шаблон и выгрузка

  app.get(
    "/org/products/template",
    {
      schema: {
        operationId: "productsTemplate",
        tags: ["imports"],
        summary: "Образец Excel для загрузки товаров",
        security: BEARER,
        response: { 200: downloadFileSchema, ...errors },
      },
    },
    async (request) => {
      staffOf(authOf(request));
      return {
        fileName: "Товары — образец.xlsx",
        contentBase64: templateWorkbook().toString("base64"),
      };
    },
  );

  app.get(
    "/org/products/export",
    {
      schema: {
        operationId: "exportProducts",
        tags: ["imports"],
        summary: "Выгрузить товары магазина в Excel (без архива)",
        security: BEARER,
        response: { 200: downloadFileSchema, ...errors },
      },
    },
    async (request) => {
      const { orgId } = editorOf(authOf(request));
      const rows = await request.withRls((tx) =>
        tx
          .select()
          .from(products)
          .where(and(eq(products.orgId, orgId), isNull(products.archivedAt)))
          .orderBy(asc(products.title)),
      );
      const day = new Date().toISOString().slice(0, 10);
      return {
        fileName: `Товары ${day}.xlsx`,
        contentBase64: exportWorkbook(
          rows.map((p) => ({
            title: p.title,
            priceKop: Number(p.price),
            sku: p.sku ?? "",
            stockStatus: p.stockStatus,
            installmentEnabled: p.installmentEnabled,
            barcode: p.barcode,
            description: p.description,
          })),
        ).toString("base64"),
      };
    },
  );

  app.post(
    "/org/products/lookup",
    {
      schema: {
        operationId: "lookupProducts",
        tags: ["imports"],
        summary: "Товары по артикулам (фото архивом или папкой: имя файла — артикул)",
        security: BEARER,
        body: productLookupBodySchema,
        response: { 200: productLookupSchema, ...errors },
      },
    },
    async (request) => {
      const { orgId } = editorOf(authOf(request));
      const wanted = [...new Set(request.body.skus.map((s) => s.toLowerCase()))];
      const items = await request.withRls(async (tx) => {
        const { rows } = await tx.execute<{ sku: string; id: string; photos: number }>(sql`
          select p.sku, p.id, (select count(*)::int from product_photos pp where pp.product_id = p.id) as photos
            from products p
           where p.org_id = ${orgId} and p.archived_at is null and p.sku is not null
             and lower(p.sku collate "pg_c_utf8") in (select jsonb_array_elements_text(${JSON.stringify(wanted)}::jsonb))`);
        return rows;
      });
      return { items };
    },
  );

  // ---------------------------------------------------------------- загрузка

  app.get(
    "/org/imports",
    {
      schema: {
        operationId: "listImports",
        tags: ["imports"],
        summary: "Последние загрузки товаров магазина",
        security: BEARER,
        response: { 200: importListSchema, ...errors },
      },
    },
    async (request) => {
      const { orgId } = ownerOf(authOf(request));
      return request.withRls(async (tx) => {
        const rows = await tx
          .select()
          .from(imports)
          .where(
            and(
              eq(imports.orgId, orgId),
              eq(imports.kind, "products"),
              inArray(imports.status, ["importing", "done", "failed"]),
            ),
          )
          .orderBy(desc(imports.createdAt))
          .limit(5);
        return { items: await Promise.all(rows.map((r) => toDto(tx, r))) };
      });
    },
  );

  app.post(
    "/org/imports",
    {
      bodyLimit: Math.ceil((IMPORT_FILE_MAX_BYTES * 4) / 3) + 64 * 1024,
      schema: {
        operationId: "uploadImport",
        tags: ["imports"],
        summary: "Загрузить файл товаров: разбор и проверка без записи в каталог",
        security: BEARER,
        body: importUploadSchema,
        response: { 201: importSchema, ...errors },
      },
    },
    async (request, reply) => {
      const staff = ownerOf(authOf(request));
      const bytes = decodeFile(request.body.contentBase64);
      const sheet = readOrFail(bytes);
      const dto = await request.withRls(async (tx) => {
        const [previous] = await tx
          .select({ mapping: imports.mapping })
          .from(imports)
          .where(and(eq(imports.orgId, staff.orgId), eq(imports.kind, "products")))
          .orderBy(desc(imports.createdAt))
          .limit(20)
          .then((rows) =>
            rows.filter((r) => (r.mapping as unknown as StoredMapping | null)?.confirmed),
          );
        const mapping = mappingFor(
          sheet,
          (previous?.mapping ?? null) as unknown as StoredMapping | null,
        );
        const dataRows = sheet.rows
          .slice(mapping.headerIndex + 1)
          .filter((r) => r.some((c) => c.text !== "")).length;
        if (dataRows > IMPORT_ROWS_MAX) {
          throw new ApiError(
            400,
            "import.too_many_rows",
            `В файле ${dataRows} строк, а за раз можно 10 000. Разделите файл на части`,
          );
        }
        const fileId = randomUUID();
        const key = `imports/${staff.orgId}/${fileId}`;
        await tx.insert(files).values({
          id: fileId,
          bucket: "imports",
          key,
          mime: "application/octet-stream",
          sizeBytes: BigInt(bytes.length),
          sha256: createHash("sha256").update(bytes).digest("hex"),
          visibility: "private",
          ownerUserId: staff.userId,
          orgId: staff.orgId,
        });
        const [created] = await tx
          .insert(imports)
          .values({
            orgId: staff.orgId,
            fileId,
            kind: "products",
            fileName: request.body.fileName,
            createdBy: staff.userId,
            status: "validating",
          })
          .returning();
        const row = await validate(tx, created as ImportRow, sheet, mapping);
        // Байты — последними: сбой записи откатывает и учёт.
        await storage.put(key, bytes);
        return toDto(tx, row);
      });
      reply.code(201);
      return dto;
    },
  );

  app.get(
    "/org/imports/:id",
    {
      schema: {
        operationId: "getImport",
        tags: ["imports"],
        summary: "Проверка или ход загрузки",
        security: BEARER,
        params: importIdParamsSchema,
        response: { 200: importSchema, ...errors },
      },
    },
    async (request) => {
      const { orgId } = ownerOf(authOf(request));
      return request.withRls(async (tx) =>
        toDto(tx, await loadImport(tx, request.params.id, orgId)),
      );
    },
  );

  app.put(
    "/org/imports/:id/mapping",
    {
      schema: {
        operationId: "mapImport",
        tags: ["imports"],
        summary: "Какая колонка что значит; проверка заново",
        security: BEARER,
        params: importIdParamsSchema,
        body: importMappingSchema,
        response: { 200: importSchema, ...errors, 409: errorResponseSchema },
      },
    },
    async (request) => {
      const { orgId } = ownerOf(authOf(request));
      return request.withRls(async (tx) => {
        const row = await loadImport(tx, request.params.id, orgId);
        if (row.status !== "ready") {
          throw new ApiError(
            409,
            "import.not_ready",
            "Эта загрузка уже записана — загрузите файл снова",
          );
        }
        const stored = row.mapping as unknown as StoredMapping;
        const fields: Array<ImportField | null> = stored.headers.map(() => null);
        for (const { index, field } of request.body.columns) {
          if (index < fields.length) fields[index] = field;
        }
        const chosen = fields.filter((f) => f !== null);
        if (new Set(chosen).size !== chosen.length) {
          throw new ApiError(
            400,
            "import.mapping_repeat",
            "Одно и то же поле выбрано у двух колонок",
          );
        }
        const mapping: StoredMapping = {
          ...stored,
          fields,
          priceAmbiguous: false,
          confirmed: true,
        };
        if (needsMapping(mapping)) {
          throw new ApiError(
            400,
            "import.mapping_incomplete",
            "Выберите колонку с названием и колонку с ценой",
          );
        }
        const sheet = await loadSheet(tx, row);
        return toDto(tx, await validate(tx, row, sheet, mapping));
      });
    },
  );

  app.post(
    "/org/imports/:id/apply",
    {
      schema: {
        operationId: "applyImport",
        tags: ["imports"],
        summary: "Записать проверенные строки в каталог (пачками по 500)",
        security: BEARER,
        params: importIdParamsSchema,
        body: importApplySchema,
        response: { 200: importSchema, ...errors, 409: errorResponseSchema },
      },
    },
    async (request) => {
      const staff = ownerOf(authOf(request));
      const { id } = request.params;
      let options = request.body;
      // Занять загрузку: «готова», «не удалась» или зависла больше 10 минут.
      const token = await request
        .withRls(async (tx) => {
          const row = await loadImport(tx, id, staff.orgId);
          // Продолжение прервавшейся — с теми же отметками, что при первом нажатии.
          const stored = (row.stats as unknown as StoredStats | null)?.options;
          if (row.status !== "ready" && stored) options = stored;
          if (needsMapping(row.mapping as unknown as StoredMapping)) {
            throw new ApiError(
              400,
              "import.mapping_incomplete",
              "Выберите колонку с названием и колонку с ценой",
            );
          }
          // Зависшие больше 10 минут другие загрузки магазина (сервер перезапустился
          // посреди записи) — «прервалась»: они не держат новые загрузки бессрочно.
          await tx
            .update(imports)
            .set({ status: "failed" })
            .where(
              and(
                eq(imports.orgId, staff.orgId),
                eq(imports.status, "importing"),
                sql`${imports.startedAt} < now() - interval '10 minutes'`,
                sql`${imports.id} <> ${id}`,
              ),
            );
          const [taken] = await tx
            .update(imports)
            .set({
              status: "importing",
              startedAt: sql`now()`,
              stats: sql`${imports.stats} || ${JSON.stringify({ options })}::jsonb`,
            })
            .where(
              and(
                eq(imports.id, id),
                sql`(${imports.status} in ('ready', 'failed') or (${imports.status} = 'importing' and ${imports.startedAt} < now() - interval '10 minutes'))`,
              ),
            )
            .returning({ token: sql<string>`${imports.startedAt}::text` });
          if (taken === undefined) {
            throw new ApiError(
              409,
              "import.not_ready",
              "Эта загрузка уже записана или идёт прямо сейчас",
            );
          }
          await skipUnconfirmed(tx, id, options);
          return taken.token;
        })
        .catch((error: unknown) => {
          if (pgCode(error) === "23505") {
            throw new ApiError(
              409,
              "import.busy",
              "Сейчас идёт другая загрузка. Дождитесь, пока она закончится",
            );
          }
          throw error;
        });
      const ctx = { importId: id, orgId: staff.orgId, userId: staff.userId, token };
      const counted = async (tx: DbTx) => {
        const [counts] = await tx
          .select({
            created: sql<number>`count(*) filter (where ${importRows.action} = 'create' and ${importRows.appliedAt} is not null)::int`,
            updated: sql<number>`count(*) filter (where ${importRows.action} = 'update' and ${importRows.appliedAt} is not null)::int`,
            total: sql<number>`count(*)::int`,
          })
          .from(importRows)
          .where(eq(importRows.importId, id));
        const created = counts?.created ?? 0;
        const updated = counts?.updated ?? 0;
        return { created, updated, skipped: (counts?.total ?? 0) - created - updated };
      };
      try {
        for (;;) {
          const done = await request.withRls((tx) => applyNextBatch(tx, ctx));
          if (done.rows === 0) break;
        }
      } catch (error) {
        if (error instanceof ImportTakenOver) {
          throw new ApiError(409, "import.not_ready", "Эту загрузку продолжили в другом окне");
        }
        // Записанное — остаётся и видно; «Продолжить» допишет, «Отменить» — вернёт.
        await request.withRls(async (tx) =>
          tx
            .update(imports)
            .set({
              status: "failed",
              stats: sql`${imports.stats} || ${JSON.stringify({ result: await counted(tx) })}::jsonb`,
            })
            .where(and(eq(imports.id, id), sql`${imports.startedAt}::text = ${token}`)),
        );
        throw error;
      }
      const dto = await request.withRls(async (tx) => {
        const result = await counted(tx);
        const [row] = await tx
          .update(imports)
          .set({
            status: "done",
            finishedAt: sql`now()`,
            stats: sql`${imports.stats} || ${JSON.stringify({ result })}::jsonb`,
          })
          .where(eq(imports.id, id))
          .returning();
        return toDto(tx, row as ImportRow);
      });
      photos.kick();
      return dto;
    },
  );

  app.post(
    "/org/imports/:id/undo",
    {
      schema: {
        operationId: "undoImport",
        tags: ["imports"],
        summary: "Отменить загрузку целиком: прежние значения, новые товары — в архив (24 часа)",
        security: BEARER,
        params: importIdParamsSchema,
        response: { 200: importSchema, ...errors, 409: errorResponseSchema },
      },
    },
    async (request) => {
      const staff = ownerOf(authOf(request));
      const { id } = request.params;
      await request.withRls(async (tx) => {
        const row = await loadImport(tx, id, staff.orgId);
        // Отменить можно и прервавшуюся загрузку: уже записанные пачки вернутся.
        const since = row.finishedAt ?? row.startedAt;
        const tooLate = since === null || since.getTime() + UNDO_HOURS * 3600_000 < Date.now();
        if (
          !(row.status === "done" || row.status === "failed") ||
          row.undoneAt !== null ||
          tooLate
        ) {
          throw new ApiError(
            409,
            "import.cannot_undo",
            row.undoneAt
              ? "Эта загрузка уже отменена"
              : "Отменить загрузку можно в течение 24 часов после неё",
          );
        }
        // Фото, которые ещё не скачались, больше не нужны.
        await tx
          .update(importPhotos)
          .set({ status: "skipped", error: "Загрузка отменена", updatedAt: sql`now()` })
          .where(
            and(
              eq(importPhotos.importId, id),
              inArray(importPhotos.status, ["pending", "working"]),
            ),
          );
      });
      let lastRow = 0;
      for (;;) {
        const done = await request.withRls((tx) =>
          undoNextBatch(tx, { importId: id, orgId: staff.orgId }, lastRow),
        );
        if (done.rows === 0) break;
        lastRow = done.lastRow;
      }
      return request.withRls(async (tx) => {
        const [row] = await tx
          .update(imports)
          .set({ undoneAt: sql`now()`, undoneBy: staff.userId })
          .where(eq(imports.id, id))
          .returning();
        return toDto(tx, row as ImportRow);
      });
    },
  );

  app.get(
    "/org/imports/:id/errors",
    {
      schema: {
        operationId: "importErrorsFile",
        tags: ["imports"],
        summary: "Строки с ошибками: исправить и загрузить этот же файл",
        security: BEARER,
        params: importIdParamsSchema,
        response: { 200: downloadFileSchema, ...errors },
      },
    },
    async (request) => {
      const { orgId } = ownerOf(authOf(request));
      return request.withRls(async (tx) => {
        const row = await loadImport(tx, request.params.id, orgId);
        const mapping = row.mapping as unknown as StoredMapping;
        const bad = await tx
          .select({ raw: importRows.raw, issues: importRows.issues })
          .from(importRows)
          .where(and(eq(importRows.importId, row.id), eq(importRows.action, "error")))
          .orderBy(asc(importRows.rowNo));
        const base = (row.fileName ?? "файл").replace(/\.[^.]+$/, "");
        return {
          fileName: `${base} — что исправить.xlsx`,
          contentBase64: errorsWorkbook(
            mapping.headers,
            bad.map((r) => ({
              fix: (r.issues as Array<{ level: string; text: string }>)
                .filter((i) => i.level === "error")
                .map((i) => i.text)
                .join("; "),
              raw: r.raw,
            })),
          ).toString("base64"),
        };
      });
    },
  );
};
