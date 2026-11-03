// Товары магазина (этап 2 плана каталога, D-053, D-057, D-060, D-061):
//   GET  /v1/org/products              список: курсор, поиск, фильтр (любой сотрудник)
//   POST /v1/org/products              создать (владелец, продавец)
//   GET  /v1/org/products/:id          один товар
//   PUT  /v1/org/products/:id          заменить поля целиком
//   POST /v1/org/products/:id/archive  убрать в архив (договоры ссылаются на товар)
//   POST /v1/org/products/:id/restore  вернуть из архива («Отменить»)
//   POST /v1/org/products/bulk         одно действие сразу для многих (≤ 500)
// Видимость — RLS (кабинет видит только свои товары, Б-6), права ролей — здесь.

import { createHash, randomUUID } from "node:crypto";
import {
  PHOTO_MAX_BYTES,
  type ProductDto,
  productBodySchema,
  productBulkBodySchema,
  productBulkResultSchema,
  productIdParamsSchema,
  productListQuerySchema,
  productListSchema,
  productPhotoOrderSchema,
  productPhotoParamsSchema,
  productPhotoUploadSchema,
  productReplaceBodySchema,
  productSchema,
  THUMB_MAX_BYTES,
} from "@rasrochka/contracts";
import { and, desc, eq, inArray, isNotNull, isNull, or, type SQL, sql } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { authOf } from "../auth/authenticate";
import type { DbTx } from "../db/client";
import { files, productPhotos, products } from "../db/schema";
import { type SignedFileUrls, sniffImage } from "../files/signed-url";
import type { FileStorage } from "../files/storage";
import { ApiError, errorResponseSchema } from "../http/errors";
import { staffOf, staffWithRole } from "../http/staff";
import { BEARER } from "./auth";

/** Править товары — владелец и продавец (research/05 §6.3). */
const EDITORS = ["owner", "manager"] as const;
const editorOf = (auth: Parameters<typeof staffOf>[0]) =>
  staffWithRole(auth, EDITORS, "org.editor_only", "Товары меняют владелец и продавец");

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
} as const;

const notFound = () => new ApiError(404, "product.not_found", "Такого товара нет");
const skuTaken = () =>
  new ApiError(409, "product.sku_taken", "Такой артикул уже есть у другого товара", [
    { field: "body.sku", message: "артикул занят" },
  ]);

type ProductRow = typeof products.$inferSelect;
type PhotoRow = typeof productPhotos.$inferSelect;

function toDto(row: ProductRow, photos: PhotoRow[], urls: SignedFileUrls): ProductDto {
  return {
    id: row.id,
    title: row.title,
    priceKop: Number(row.price),
    sku: row.sku ?? "",
    barcode: row.barcode,
    description: row.description,
    stockStatus: row.stockStatus,
    status: row.status,
    installmentEnabled: row.installmentEnabled,
    archived: row.archivedAt !== null,
    photos: photos
      .filter((p) => p.productId === row.id)
      .sort((a, b) => a.sort - b.sort)
      .map((p) => ({
        fileId: p.fileId,
        url: urls.url(p.fileId),
        thumbUrl: urls.url(p.thumbFileId ?? p.fileId),
        sort: p.sort,
      })),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Фото всех товаров страницы — одним запросом, а не по запросу на строку. */
async function withPhotos(
  tx: DbTx,
  rows: ProductRow[],
  urls: SignedFileUrls,
): Promise<ProductDto[]> {
  if (rows.length === 0) return [];
  const photos = await tx
    .select()
    .from(productPhotos)
    .where(
      inArray(
        productPhotos.productId,
        rows.map((r) => r.id),
      ),
    );
  return rows.map((row) => toDto(row, photos, urls));
}

/** SQLSTATE ошибки PostgreSQL сквозь обёртки Drizzle. */
function pgError(error: unknown): { code?: string; constraint?: string } {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth++) {
    const e = current as { code?: unknown; constraint?: unknown };
    if (typeof e.code === "string" && /^[0-9A-Z]{5}$/.test(e.code)) {
      return {
        code: e.code,
        ...(typeof e.constraint === "string" ? { constraint: e.constraint } : {}),
      };
    }
    current = current.cause;
  }
  return {};
}

/** Занятый артикул — 409 у поля; остальное — как есть. */
function rethrowSku(error: unknown): never {
  const e = pgError(error);
  if (e.code === "23505" && e.constraint === "products_org_sku") throw skuTaken();
  throw error;
}

// ------------------------------------------------------------------ курсор

/**
 * Курсор — (updated_at, id) последней строки, base64url; порядок «свежие сверху».
 * Время — текстом из базы с микросекундами: Date хранит миллисекунды, и после
 * массового действия (у всех строк одно now()) страницы теряли бы товары.
 */
function encodeCursor(at: string, id: string): string {
  return Buffer.from(`${at}|${id}`).toString("base64url");
}

const CURSOR_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function decodeCursor(cursor: string): { at: string; id: string } {
  const [at, id, extra] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
  const year = Number(at?.slice(0, 4));
  if (
    at === undefined ||
    id === undefined ||
    extra !== undefined ||
    !CURSOR_AT.test(at) ||
    year < 2000 ||
    year > 9999 ||
    !UUID.test(id)
  ) {
    throw new ApiError(400, "request.invalid", "Неверная ссылка на страницу списка");
  }
  return { at, id };
}

/** updated_at в UTC с микросекундами — для курсора. */
const cursorAt = sql<string>`to_char(${products.updatedAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/** Поиск: штрихкод — точно, артикул — точно без регистра, название — по части. */
function searchCondition(q: string): SQL {
  const needle = q.toLowerCase();
  const like = `%${needle.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const parts: SQL[] = [
    // То же выражение, что в индексе products_org_sku: регистр — по Юникоду.
    sql`lower(${products.sku} collate "pg_c_utf8") = lower(${q} collate "pg_c_utf8")`,
    sql`lower(${products.title}) like ${like}`,
  ];
  if (/^\d{8,14}$/.test(q)) parts.push(eq(products.barcode, q));
  return or(...parts) as SQL;
}

export const productRoutes: FastifyPluginAsyncZod<{
  authenticate: onRequestHookHandler;
  storage: FileStorage;
  urls: SignedFileUrls;
}> = async (app, { authenticate, storage, urls }) => {
  app.addHook("onRequest", authenticate);

  app.get(
    "/org/products",
    {
      schema: {
        operationId: "listProducts",
        tags: ["products"],
        summary: "Товары магазина: свежие сверху, поиск по артикулу, штрихкоду и названию",
        security: BEARER,
        querystring: productListQuerySchema,
        response: { 200: productListSchema, ...errors },
      },
    },
    async (request) => {
      const { orgId } = staffOf(authOf(request));
      const { q, filter, cursor, limit } = request.query;
      const where: SQL[] = [eq(products.orgId, orgId)];
      if (filter === "archived") where.push(isNotNull(products.archivedAt));
      else where.push(isNull(products.archivedAt));
      if (filter === "active" || filter === "hidden") where.push(eq(products.status, filter));
      if (filter === "no_photo") {
        where.push(
          sql`not exists (select 1 from ${productPhotos} where ${productPhotos.productId} = ${products.id})`,
        );
      }
      if (q !== undefined && q !== "") where.push(searchCondition(q));
      if (cursor !== undefined) {
        const c = decodeCursor(cursor);
        where.push(
          sql`(${products.updatedAt}, ${products.id}) < (${c.at}::timestamptz, ${c.id}::uuid)`,
        );
      }
      return request.withRls(async (tx) => {
        const rows = await tx
          .select({ row: products, at: cursorAt })
          .from(products)
          .where(and(...where))
          .orderBy(desc(products.updatedAt), desc(products.id))
          .limit(limit + 1);
        const page = rows.slice(0, limit);
        const last = page[page.length - 1];
        return {
          items: await withPhotos(
            tx,
            page.map((r) => r.row),
            urls,
          ),
          nextCursor: rows.length > limit && last ? encodeCursor(last.at, last.row.id) : null,
        };
      });
    },
  );

  app.post(
    "/org/products",
    {
      schema: {
        operationId: "createProduct",
        tags: ["products"],
        summary: "Добавить товар (владелец, продавец); пустой артикул присвоит база",
        security: BEARER,
        body: productBodySchema,
        response: { 201: productSchema, ...errors, 409: errorResponseSchema },
      },
    },
    async (request, reply) => {
      const staff = editorOf(authOf(request));
      const body = request.body;
      const insert = () =>
        request.withRls(async (tx) => {
          const [row] = await tx
            .insert(products)
            .values({
              orgId: staff.orgId,
              title: body.title,
              price: BigInt(body.priceKop),
              sku: body.sku,
              barcode: body.barcode,
              description: body.description,
              stockStatus: body.stockStatus,
              status: body.status,
              installmentEnabled: body.installmentEnabled,
              createdBy: staff.userId,
              source: "manual",
            })
            .returning();
          if (row === undefined) throw new Error("товар не записан");
          return toDto(row, [], urls);
        });
      // Артикул присваивала база, а такой же одновременно ввели вручную — номер
      // уже занят: следующая попытка возьмёт следующий номер счётчика.
      const dto = await insert()
        .catch((error: unknown) => {
          if (body.sku === null && pgError(error).constraint === "products_org_sku")
            return insert();
          throw error;
        })
        .catch(rethrowSku);
      reply.code(201);
      return dto;
    },
  );

  app.get(
    "/org/products/:id",
    {
      schema: {
        operationId: "getProduct",
        tags: ["products"],
        summary: "Товар по id",
        security: BEARER,
        params: productIdParamsSchema,
        response: { 200: productSchema, ...errors },
      },
    },
    async (request) => {
      const { orgId } = staffOf(authOf(request));
      return request.withRls(async (tx) => {
        const [row] = await tx
          .select()
          .from(products)
          .where(and(eq(products.id, request.params.id), eq(products.orgId, orgId)));
        if (row === undefined) throw notFound();
        const [dto] = await withPhotos(tx, [row], urls);
        return dto as ProductDto;
      });
    },
  );

  app.put(
    "/org/products/:id",
    {
      schema: {
        operationId: "updateProduct",
        tags: ["products"],
        summary: "Заменить поля товара целиком (владелец, продавец)",
        security: BEARER,
        params: productIdParamsSchema,
        body: productReplaceBodySchema,
        response: { 200: productSchema, ...errors, 409: errorResponseSchema },
      },
    },
    async (request) => {
      const { orgId } = editorOf(authOf(request));
      const body = request.body;
      return request
        .withRls(async (tx) => {
          const [row] = await tx
            .update(products)
            .set({
              title: body.title,
              price: BigInt(body.priceKop),
              // Пустой артикул при замене — прежний: это ключ товара (D-057).
              ...(body.sku === null ? {} : { sku: body.sku }),
              barcode: body.barcode,
              description: body.description,
              stockStatus: body.stockStatus,
              status: body.status,
              installmentEnabled: body.installmentEnabled,
              updatedAt: sql`now()`,
            })
            .where(and(eq(products.id, request.params.id), eq(products.orgId, orgId)))
            .returning();
          if (row === undefined) throw notFound();
          const [dto] = await withPhotos(tx, [row], urls);
          return dto as ProductDto;
        })
        .catch(rethrowSku);
    },
  );

  for (const [path, archived, summary] of [
    ["archive", true, "Убрать товар в архив; договоры и история остаются"],
    ["restore", false, "Вернуть товар из архива («Отменить»)"],
  ] as const) {
    app.post(
      `/org/products/:id/${path}`,
      {
        schema: {
          operationId: archived ? "archiveProduct" : "restoreProduct",
          tags: ["products"],
          summary,
          security: BEARER,
          params: productIdParamsSchema,
          response: { 200: productSchema, ...errors },
        },
      },
      async (request) => {
        const { orgId } = editorOf(authOf(request));
        return request.withRls(async (tx) => {
          const [row] = await tx
            .update(products)
            .set({ archivedAt: archived ? sql`now()` : null, updatedAt: sql`now()` })
            .where(and(eq(products.id, request.params.id), eq(products.orgId, orgId)))
            .returning();
          if (row === undefined) throw notFound();
          const [dto] = await withPhotos(tx, [row], urls);
          return dto as ProductDto;
        });
      },
    );
  }

  app.post(
    "/org/products/bulk",
    {
      schema: {
        operationId: "bulkProducts",
        tags: ["products"],
        summary: "Одно действие для многих товаров (≤ 500) одной операцией",
        security: BEARER,
        body: productBulkBodySchema,
        response: { 200: productBulkResultSchema, ...errors },
      },
    },
    async (request) => {
      const { orgId } = editorOf(authOf(request));
      const { ids, action } = request.body;
      const MIN = 100n;
      const MAX = 100_000_000_000n;
      let set: PgUpdateSetSource<typeof products>;
      switch (action.kind) {
        case "hide":
          set = { status: "hidden" };
          break;
        case "show":
          set = { status: "active" };
          break;
        case "archive":
          set = { archivedAt: sql`now()` };
          break;
        case "restore":
          set = { archivedAt: null };
          break;
        case "installment":
          set = { installmentEnabled: action.enabled };
          break;
        case "stock":
          set = { stockStatus: action.stockStatus };
          break;
        case "price_set":
          set = { price: BigInt(action.priceKop) };
          break;
        case "price_add":
          // Не дешевле 1 ₽ и не дороже предела — цена остаётся допустимой.
          set = {
            price: sql`least(${MAX}, greatest(${MIN}, ${products.price} + ${BigInt(action.deltaKop)}))`,
          };
          break;
        case "price_percent":
          // ± доля цены, итог — до рубля (половина вверх).
          set = {
            price: sql`least(${MAX}, greatest(${MIN}, round(${products.price} * (10000 + ${action.deltaBp}) / 1000000.0) * 100))::bigint`,
          };
          break;
      }
      const priceAction = action.kind === "price_add" || action.kind === "price_percent";
      const rows = await request.withRls((tx) =>
        tx
          .update(products)
          .set({ ...set, updatedAt: sql`now()` })
          .where(and(eq(products.orgId, orgId), inArray(products.id, ids)))
          .returning({ id: products.id, price: products.price }),
      );
      return {
        updated: rows.length,
        clamped: priceAction ? rows.filter((r) => r.price === MIN || r.price === MAX).length : 0,
      };
    },
  );

  // ---------------------------------------------------------------- фото

  app.post(
    "/org/products/:id/photos",
    {
      bodyLimit: 6 * 1024 * 1024,
      schema: {
        operationId: "addProductPhoto",
        tags: ["products"],
        summary: "Добавить фото (браузер шлёт уменьшенное основное и малое для списка)",
        security: BEARER,
        params: productIdParamsSchema,
        body: productPhotoUploadSchema,
        response: { 201: productSchema, ...errors, 409: errorResponseSchema },
      },
    },
    async (request, reply) => {
      const staff = editorOf(authOf(request));
      const image = Buffer.from(request.body.image, "base64");
      const thumb = Buffer.from(request.body.thumb, "base64");
      const imageType = sniffImage(image);
      const thumbType = sniffImage(thumb);
      if (imageType === null || thumbType === null) {
        throw new ApiError(400, "photo.not_image", "Это не фото. Подойдут JPEG, PNG или WebP");
      }
      if (image.length > PHOTO_MAX_BYTES || thumb.length > THUMB_MAX_BYTES) {
        throw new ApiError(400, "photo.too_large", "Фото слишком большое — не больше 3 МБ");
      }
      const dto = await request
        .withRls(async (tx) => {
          // Замок на товар — до номера порядка: параллельные загрузки по очереди,
          // иначе две получили бы один sort (23505) вместо 201.
          const [product] = await tx
            .select()
            .from(products)
            .where(and(eq(products.id, request.params.id), eq(products.orgId, staff.orgId)))
            .for("update");
          if (product === undefined) throw notFound();
          const stored: Array<{ id: string; key: string; bytes: Buffer; mime: string }> = [
            { id: randomUUID(), key: "", bytes: image, mime: imageType },
            { id: randomUUID(), key: "", bytes: thumb, mime: thumbType },
          ].map((f) => ({ ...f, key: `catalog/${staff.orgId}/${f.id}` }));
          await tx.insert(files).values(
            stored.map((f) => ({
              id: f.id,
              bucket: "catalog",
              key: f.key,
              mime: f.mime,
              sizeBytes: BigInt(f.bytes.length),
              sha256: createHash("sha256").update(f.bytes).digest("hex"),
              visibility: "private" as const,
              ownerUserId: staff.userId,
              orgId: staff.orgId,
            })),
          );
          const [main, small] = stored as [(typeof stored)[number], (typeof stored)[number]];
          await tx.insert(productPhotos).values({
            productId: product.id,
            fileId: main.id,
            thumbFileId: small.id,
            sort: sql`(select coalesce(max(${productPhotos.sort}) + 1, 0) from ${productPhotos} where ${productPhotos.productId} = ${product.id})`,
          });
          // Байты — последними: сбой записи откатывает и учёт, «пустых» фото нет.
          for (const f of stored) await storage.put(f.key, f.bytes);
          const [updated] = await tx
            .update(products)
            .set({ updatedAt: sql`now()` })
            .where(eq(products.id, product.id))
            .returning();
          const [result] = await withPhotos(tx, [updated as ProductRow], urls);
          return result as ProductDto;
        })
        .catch((error: unknown) => {
          if (pgError(error).code === "RS413") {
            throw new ApiError(
              409,
              "photo.limit",
              "У товара уже 10 фото. Удалите лишнее и добавьте снова",
            );
          }
          throw error;
        });
      reply.code(201);
      return dto;
    },
  );

  app.delete(
    "/org/products/:id/photos/:fileId",
    {
      schema: {
        operationId: "deleteProductPhoto",
        tags: ["products"],
        summary: "Убрать фото у товара",
        security: BEARER,
        params: productPhotoParamsSchema,
        response: { 200: productSchema, ...errors },
      },
    },
    async (request) => {
      const { orgId } = editorOf(authOf(request));
      const { id, fileId } = request.params;
      return request.withRls(async (tx) => {
        const [product] = await tx
          .select()
          .from(products)
          .where(and(eq(products.id, id), eq(products.orgId, orgId)));
        if (product === undefined) throw notFound();
        const [removed] = await tx
          .delete(productPhotos)
          .where(and(eq(productPhotos.productId, id), eq(productPhotos.fileId, fileId)))
          .returning();
        if (removed === undefined) throw new ApiError(404, "photo.not_found", "Такого фото нет");
        const ids = [removed.fileId, ...(removed.thumbFileId ? [removed.thumbFileId] : [])];
        await tx.update(files).set({ deletedAt: sql`now()` }).where(inArray(files.id, ids));
        const [updated] = await tx
          .update(products)
          .set({ updatedAt: sql`now()` })
          .where(eq(products.id, id))
          .returning();
        const [dto] = await withPhotos(tx, [updated as ProductRow], urls);
        return dto as ProductDto;
      });
    },
  );

  app.put(
    "/org/products/:id/photos/order",
    {
      schema: {
        operationId: "orderProductPhotos",
        tags: ["products"],
        summary: "Порядок фото: первое — главное",
        security: BEARER,
        params: productIdParamsSchema,
        body: productPhotoOrderSchema,
        response: { 200: productSchema, ...errors },
      },
    },
    async (request) => {
      const { orgId } = editorOf(authOf(request));
      const { id } = request.params;
      const order = request.body.fileIds;
      return request.withRls(async (tx) => {
        const [product] = await tx
          .select()
          .from(products)
          .where(and(eq(products.id, id), eq(products.orgId, orgId)));
        if (product === undefined) throw notFound();
        const current = await tx
          .select()
          .from(productPhotos)
          .where(eq(productPhotos.productId, id));
        const same =
          current.length === order.length &&
          new Set(order).size === order.length &&
          current.every((p) => order.includes(p.fileId));
        if (!same) {
          throw new ApiError(
            400,
            "photo.order_mismatch",
            "Список фото изменился — обновите страницу",
          );
        }
        // Сначала вне занятых номеров, потом по порядку: уникальность (product_id, sort).
        await tx
          .update(productPhotos)
          .set({ sort: sql`${productPhotos.sort} + 1000` })
          .where(eq(productPhotos.productId, id));
        for (const [index, fileId] of order.entries()) {
          await tx
            .update(productPhotos)
            .set({ sort: index })
            .where(and(eq(productPhotos.productId, id), eq(productPhotos.fileId, fileId)));
        }
        const [updated] = await tx
          .update(products)
          .set({ updatedAt: sql`now()` })
          .where(eq(products.id, id))
          .returning();
        const [dto] = await withPhotos(tx, [updated as ProductRow], urls);
        return dto as ProductDto;
      });
    },
  );
};
