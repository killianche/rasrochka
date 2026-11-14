// Товары магазина (этап 2 плана каталога, D-053, D-057, D-060, D-061):
//   GET  /v1/org/products              список: курсор, поиск, фильтр (любой сотрудник)
//   POST /v1/org/products              создать (владелец, продавец)
//   GET  /v1/org/products/:id          один товар
//   PUT  /v1/org/products/:id          заменить поля целиком
//   POST /v1/org/products/:id/archive  убрать в архив (договоры ссылаются на товар)
//   POST /v1/org/products/:id/restore  вернуть из архива («Отменить»)
//   POST /v1/org/products/bulk         одно действие сразу для многих (≤ 500)
//   GET  /v1/categories                разделы витрины для выбора в карточке (D-110)
// Видимость — RLS (кабинет видит только свои товары, Б-6), права ролей — здесь.

import {
  PHOTO_MAX_BYTES,
  type ProductCategory,
  type ProductDto,
  productBodySchema,
  productBulkBodySchema,
  productBulkResultSchema,
  productCategoriesSchema,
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
import { t } from "@rasrochka/texts";
import { and, desc, eq, inArray, isNotNull, isNull, or, type SQL, sql } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";
import type { onRequestHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { authOf } from "../auth/authenticate";
import type { DbTx } from "../db/client";
import { files, productPhotos, products, tariffProducts } from "../db/schema";
import { storeProductPhoto } from "../files/product-photo";
import { type SignedFileUrls, sniffImage } from "../files/signed-url";
import type { FileStorage } from "../files/storage";
import { ApiError, errorResponseSchema } from "../http/errors";
import { staffOf } from "../http/staff";
import { BEARER } from "./auth";

/** Править товары — владелец и продавец (research/05 §6.3). */

const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
} as const;

const notFound = () => new ApiError(404, "product.not_found", t.api.products.notFound);
const skuTaken = () =>
  new ApiError(409, "product.sku_taken", t.api.products.skuTaken, [
    { field: "body.sku", message: t.api.products.skuTakenField },
  ]);

const categoryInvalid = () =>
  new ApiError(400, "product.category_invalid", t.api.products.categoryInvalid, [
    { field: "body.categoryId", message: t.api.products.categoryInvalid },
  ]);

/**
 * Раздел, видный покупателю (работает, разрешён для рассрочки, родитель
 * тоже) — то же дерево, что client_catalog_categories (0055).
 */
const VISIBLE_CATEGORY = sql`c.is_active and c.installments_allowed
  and (c.parent_id is null or exists (select 1 from categories p
        where p.id = c.parent_id and p.is_active and p.installments_allowed))`;

const categoryLocked = () =>
  new ApiError(400, "product.category_locked", t.api.products.categoryLocked, [
    { field: "body.categoryId", message: t.api.products.categoryLocked },
  ]);

/**
 * Выбрать можно только лист дерева покупателя; иначе — 400 у поля. Раздел,
 * который у товара уже стоит (даже отключённый или запрещённый HAL-06), —
 * не выбор, а «как было»: форма шлёт его обратно при любой правке.
 */
async function checkCategory(
  tx: DbTx,
  id: number | null | undefined,
  current?: { categoryId: number | null; locked: boolean },
): Promise<void> {
  if (id === undefined || (current !== undefined && id === current.categoryId)) return;
  // Запрещённая категория HAL-06 — отметка площадки: магазин её не снимает (D-110).
  if (current?.locked) throw categoryLocked();
  if (id === null) return;
  const { rows } = await tx.execute<{ ok: boolean }>(
    sql`select exists (select 1 from categories c
          where c.id = ${id} and ${VISIBLE_CATEGORY}
            and not exists (select 1 from categories k where k.parent_id = c.id)) as ok`,
  );
  if (rows[0]?.ok !== true) throw categoryInvalid();
}

/**
 * Раздел в записи: число — выбор магазина, null — «Подобрать сам» (база
 * подберёт по названию, триггер products_category_auto), нет — прежний.
 */
function categoryValues(id: number | null | undefined) {
  if (id === undefined) return {};
  return id === null
    ? { categoryId: null, categoryAuto: true }
    : { categoryId: id, categoryAuto: false };
}

type ProductRow = typeof products.$inferSelect;
type PhotoRow = typeof productPhotos.$inferSelect;

interface CategoryInfo {
  name: string;
  /** Запрещённая категория HAL-06: раздел меняет только площадка. */
  locked: boolean;
}

function toDto(
  row: ProductRow,
  photos: PhotoRow[],
  urls: SignedFileUrls,
  tariffIds: string[] = [],
  category?: CategoryInfo,
): ProductDto {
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
    attributes: Array.isArray(row.attributes) ? row.attributes : [],
    categoryId: row.categoryId,
    categoryAuto: row.categoryAuto,
    categoryName: category?.name ?? null,
    categoryLocked: category?.locked ?? false,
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
    tariffIds,
    updatedAt: row.updatedAt.toISOString(),
    moderation: {
      status: row.listing === "off" ? "pending" : row.listing,
      reason: row.listing === "rejected" ? row.listingNote : null,
    },
  };
}

/** Фото и особые условия всех товаров страницы — по запросу, а не по запросу на строку. */
async function withPhotos(
  tx: DbTx,
  rows: ProductRow[],
  urls: SignedFileUrls,
): Promise<ProductDto[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const photos = await tx.select().from(productPhotos).where(inArray(productPhotos.productId, ids));
  const links = await tx
    .select({ productId: tariffProducts.productId, tariffId: tariffProducts.tariffId })
    .from(tariffProducts)
    .where(inArray(tariffProducts.productId, ids));
  const byProduct = new Map<string, string[]>();
  for (const l of links)
    byProduct.set(l.productId, [...(byProduct.get(l.productId) ?? []), l.tariffId]);
  // Название раздела — и отключённого: редактор показывает, что стоит сейчас.
  const categoryIds = [
    ...new Set(rows.flatMap((r) => (r.categoryId === null ? [] : [r.categoryId]))),
  ];
  const categories = new Map<number, CategoryInfo>();
  if (categoryIds.length > 0) {
    const { rows: found } = await tx.execute<{ id: number; name: string; locked: boolean }>(
      sql`select id, name, not installments_allowed as locked from categories
           where id in (${sql.join(
             categoryIds.map((id) => sql`${id}`),
             sql`, `,
           )})`,
    );
    for (const c of found) categories.set(c.id, { name: c.name, locked: c.locked });
  }
  return rows.map((row) =>
    toDto(
      row,
      photos,
      urls,
      byProduct.get(row.id) ?? [],
      row.categoryId === null ? undefined : categories.get(row.categoryId),
    ),
  );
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
    throw new ApiError(400, "request.invalid", t.api.request.badCursor);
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
      config: { action: "products.view" },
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
      config: { action: "products.edit" },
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
      const staff = staffOf(authOf(request));
      const body = request.body;
      const insert = () =>
        request.withRls(async (tx) => {
          await checkCategory(tx, body.categoryId);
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
              attributes: body.attributes,
              ...categoryValues(body.categoryId),
              createdBy: staff.userId,
              source: "manual",
            })
            .returning();
          if (row === undefined) throw new Error("товар не записан");
          const [dto] = await withPhotos(tx, [row], urls);
          return dto as ProductDto;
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
    "/categories",
    {
      config: { action: "products.view" },
      schema: {
        operationId: "listProductCategories",
        tags: ["products"],
        summary: "Разделы витрины для карточки товара: корни и листья, выбрать можно лист",
        security: BEARER,
        response: { 200: productCategoriesSchema, ...errors },
      },
    },
    async (request) => {
      staffOf(authOf(request));
      return request.withRls(async (tx) => {
        const { rows } = await tx.execute<ProductCategory>(
          sql`select c.id, c.parent_id as "parentId", c.name, c.slug, c.sort
                from categories c
               where ${VISIBLE_CATEGORY}
               order by c.sort, c.id`,
        );
        return { items: rows };
      });
    },
  );

  app.get(
    "/org/products/:id",
    {
      config: { action: "products.view" },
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
      config: { action: "products.edit" },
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
      const { orgId } = staffOf(authOf(request));
      const body = request.body;
      return request
        .withRls(async (tx) => {
          const { rows: now } = await tx.execute<{ categoryId: number | null; locked: boolean }>(
            sql`select p.category_id as "categoryId",
                       coalesce((select not k.installments_allowed from categories k
                                  where k.id = p.category_id), false) as locked
                  from products p where p.id = ${request.params.id} and p.org_id = ${orgId}`,
          );
          const current = now[0];
          if (current === undefined) throw notFound();
          await checkCategory(tx, body.categoryId, current);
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
              ...(body.attributes === undefined ? {} : { attributes: body.attributes }),
              ...categoryValues(body.categoryId),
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

  for (const { path, archived, summary } of [
    {
      path: "archive",
      archived: true,
      summary: "Убрать товар в архив; договоры и история остаются",
    },
    { path: "restore", archived: false, summary: "Вернуть товар из архива («Отменить»)" },
  ] as const) {
    app.post(
      `/org/products/:id/${path}`,
      {
        config: { action: "products.edit" },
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
        const { orgId } = staffOf(authOf(request));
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
      config: { action: "products.edit" },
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
      const { orgId } = staffOf(authOf(request));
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
      config: { action: "products.edit" },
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
      const staff = staffOf(authOf(request));
      const image = Buffer.from(request.body.image, "base64");
      const thumb = Buffer.from(request.body.thumb, "base64");
      const imageType = sniffImage(image);
      const thumbType = sniffImage(thumb);
      if (imageType === null || thumbType === null) {
        throw new ApiError(400, "photo.not_image", t.api.photos.notImage);
      }
      if (image.length > PHOTO_MAX_BYTES || thumb.length > THUMB_MAX_BYTES) {
        throw new ApiError(
          400,
          "photo.too_large",
          t.api.photos.tooLarge(PHOTO_MAX_BYTES / 1024 / 1024),
        );
      }
      const dto = await request
        .withRls(async (tx) => {
          const product = await storeProductPhoto(tx, storage, {
            orgId: staff.orgId,
            userId: staff.userId,
            productId: request.params.id,
            image,
            thumb,
            imageType,
            thumbType,
          });
          if (product === null) throw notFound();
          const [updated] = await tx
            .update(products)
            .set({ updatedAt: sql`now()` })
            .where(eq(products.id, product))
            .returning();
          const [result] = await withPhotos(tx, [updated as ProductRow], urls);
          return result as ProductDto;
        })
        .catch((error: unknown) => {
          if (pgError(error).code === "RS413") {
            throw new ApiError(409, "photo.limit", t.api.photos.limitProduct());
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
      config: { action: "products.edit" },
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
      const { orgId } = staffOf(authOf(request));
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
        if (removed === undefined)
          throw new ApiError(404, "photo.not_found", t.api.photos.notFound);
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
      config: { action: "products.edit" },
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
      const { orgId } = staffOf(authOf(request));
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
          throw new ApiError(400, "photo.order_mismatch", t.api.photos.orderMismatch);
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
