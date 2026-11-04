// Запись проверенной загрузки в каталог и её отмена (research/05 §3.8, D-056).
// Пачки по 500 строк, каждая — своя транзакция: обрыв не оставляет
// полупустого товара, повтор продолжает с первой незаписанной строки
// (import_rows.applied_at). «Что было» снимается в момент записи — отмена
// возвращает его, но не трогает поле, которое после загрузки поменяли руками.
import { randomUUID } from "node:crypto";
import { t } from "@rasrochka/texts";
import { and, asc, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";
import type { DbTx } from "../db/client";
import { importPhotos, importRows, products } from "../db/schema";
import type { RowAfter, RowBefore } from "./plan";

const BATCH = 500;

/** Пока шла запись, загрузку перехватил повтор — этот цикл останавливается. */
export class ImportTakenOver extends Error {
  override name = "ImportTakenOver";
}

const SKU_TAKEN = {
  code: "sku_taken",
  level: "error",
  field: "sku",
  text: t.api.importRows.skuTakenDuringImport,
};

export interface ApplyResult {
  created: number;
  updated: number;
}

type Product = typeof products.$inferSelect;

function snapshot(p: Product): RowBefore {
  return {
    title: p.title,
    priceKop: Number(p.price),
    sku: p.sku ?? "",
    barcode: p.barcode,
    description: p.description,
    stockStatus: p.stockStatus,
    installmentEnabled: p.installmentEnabled,
    archived: p.archivedAt !== null,
  };
}

/** Строки, которые пользователь не подтвердил, — пропуск, а не запись. */
export async function skipUnconfirmed(
  tx: DbTx,
  importId: string,
  options: { includePriceJumps: boolean; includeSameTitle: boolean },
): Promise<void> {
  const codes = [
    ...(options.includePriceJumps ? [] : ["price_jump"]),
    ...(options.includeSameTitle ? [] : ["same_title"]),
  ];
  if (codes.length === 0) return;
  await tx.execute(sql`
    update import_rows set action = 'skip'
     where import_id = ${importId} and applied_at is null and action in ('create', 'update')
       and exists (select 1 from jsonb_array_elements(issues) i
                    where i->>'code' in (select jsonb_array_elements_text(${JSON.stringify(codes)}::jsonb)))`);
}

/**
 * Обновить строки загрузки по списку из JSON. Строки только что вставлены, и
 * статистики по ним у базы ещё нет: она считает строку одной и выбирает
 * вложенный цикл — 500 × 5 000 сравнений (0,8 с на пачку вместо 0,02 с).
 * Хэш-соединение — только для этого запроса, до конца транзакции не тянется.
 */
async function joinWithoutNestedLoop(tx: DbTx, statement: SQL): Promise<void> {
  await tx.execute(sql`set local enable_nestloop = off`);
  await tx.execute(statement);
  await tx.execute(sql`set local enable_nestloop = on`);
}

/**
 * Записать следующую пачку. Возвращает, сколько записано; 0 — всё записано.
 * withTx открывает транзакцию с контекстом магазина (RLS) на каждую пачку.
 */
export async function applyNextBatch(
  tx: DbTx,
  ctx: { importId: string; orgId: string; userId: string; token: string },
): Promise<ApplyResult & { rows: number }> {
  // Загрузка всё ещё наша: зависшую (больше 10 минут) мог перехватить повтор —
  // замок на строку загрузки не даёт двум циклам писать одновременно.
  const { rows: owned } = await tx.execute(sql`
    select 1 from imports
     where id = ${ctx.importId} and status = 'importing' and started_at::text = ${ctx.token}
     for update`);
  if (owned.length === 0) throw new ImportTakenOver();
  const batch = await tx
    .select()
    .from(importRows)
    .where(
      and(
        eq(importRows.importId, ctx.importId),
        isNull(importRows.appliedAt),
        inArray(importRows.action, ["create", "update"]),
      ),
    )
    .orderBy(asc(importRows.rowNo))
    .limit(BATCH);
  if (batch.length === 0) return { created: 0, updated: 0, rows: 0 };

  let created = 0;
  let updated = 0;
  const photos: Array<{ productId: string; urls: string[] }> = [];

  // ---- новые товары: одной вставкой; занятый тем временем артикул — ошибка строки.
  const creates = batch.filter((r) => r.action === "create");
  if (creates.length > 0) {
    const values = creates.map((r) => {
      const a = r.after as RowAfter;
      return {
        id: randomUUID(),
        row: r,
        insert: {
          orgId: ctx.orgId,
          title: a.title as string,
          price: BigInt(a.priceKop as number),
          sku: a.sku ?? null,
          barcode: a.barcode ?? null,
          description: a.description ?? null,
          stockStatus: a.stockStatus ?? "in_stock",
          installmentEnabled: a.installmentEnabled ?? true,
          createdBy: ctx.userId,
          source: "import" as const,
        },
      };
    });
    const inserted = await tx
      .insert(products)
      .values(values.map((v) => ({ id: v.id, ...v.insert })))
      .onConflictDoNothing()
      .returning({ id: products.id, sku: products.sku });
    const done = new Map(inserted.map((p) => [p.id, p.sku]));
    const marks: Array<{ row_no: number; product_id: string | null; after: RowAfter | null }> = [];
    for (const v of values) {
      const sku = done.get(v.id);
      if (sku === undefined) {
        marks.push({ row_no: v.row.rowNo, product_id: null, after: null });
        continue;
      }
      created++;
      const after = { ...(v.row.after as RowAfter), sku };
      marks.push({ row_no: v.row.rowNo, product_id: v.id, after });
      if (after.photos?.length) photos.push({ productId: v.id, urls: after.photos });
    }
    // Отметки строк — одним запросом на пачку (не по запросу на строку).
    await joinWithoutNestedLoop(
      tx,
      sql`
      update import_rows r
         set product_id = m.product_id,
             after = coalesce(m.after, r.after),
             applied_at = now(),
             action = case when m.product_id is null then 'error' else r.action end,
             issues = case when m.product_id is null
                           then ${JSON.stringify([SKU_TAKEN])}::jsonb else r.issues end
        from jsonb_to_recordset(${JSON.stringify(marks)}::jsonb)
             as m(row_no int, product_id uuid, after jsonb)
       where r.import_id = ${ctx.importId} and r.row_no = m.row_no`,
    );
  }

  // ---- обновления: «что было» — на момент записи; всё — одним запросом на пачку.
  const updates = batch.filter((r) => r.action === "update" && r.productId !== null);
  if (updates.length > 0) {
    const current = await tx
      .select()
      .from(products)
      .where(
        and(
          eq(products.orgId, ctx.orgId),
          inArray(
            products.id,
            updates.map((r) => r.productId as string),
          ),
        ),
      )
      .for("update");
    const byId = new Map(current.map((p) => [p.id, p]));
    const changes: Array<Record<string, unknown>> = [];
    const marks: Array<{ row_no: number; before: RowBefore | null }> = [];
    for (const row of updates) {
      const product = byId.get(row.productId as string);
      const a = row.after as RowAfter;
      if (product === undefined) {
        marks.push({ row_no: row.rowNo, before: null });
        continue;
      }
      // В обновлении бывают только новые значения (не «стереть»): null — «не менять».
      changes.push({
        id: product.id,
        title: a.title ?? null,
        price: a.priceKop ?? null,
        barcode: a.barcode ?? null,
        description: a.description ?? null,
        stock_status: a.stockStatus ?? null,
        installment_enabled: a.installmentEnabled ?? null,
        restore: a.restore === true,
      });
      marks.push({ row_no: row.rowNo, before: snapshot(product) });
      updated++;
      if (a.photos?.length) photos.push({ productId: product.id, urls: a.photos });
    }
    if (changes.length > 0) {
      await joinWithoutNestedLoop(
        tx,
        sql`
        update products p
           set title = coalesce(c.title, p.title),
               price = coalesce(c.price, p.price),
               barcode = coalesce(c.barcode, p.barcode),
               description = coalesce(c.description, p.description),
               stock_status = coalesce(c.stock_status, p.stock_status),
               installment_enabled = coalesce(c.installment_enabled, p.installment_enabled),
               archived_at = case when c.restore then null else p.archived_at end,
               updated_at = now()
          from jsonb_to_recordset(${JSON.stringify(changes)}::jsonb)
               as c(id uuid, title text, price bigint, barcode text, description text,
                    stock_status text, installment_enabled boolean, restore boolean)
         where p.id = c.id and p.org_id = ${ctx.orgId}`,
      );
    }
    await joinWithoutNestedLoop(
      tx,
      sql`
      update import_rows r
         set before = m.before,
             applied_at = now(),
             action = case when m.before is null then 'skip' else r.action end
        from jsonb_to_recordset(${JSON.stringify(marks)}::jsonb) as m(row_no int, before jsonb)
       where r.import_id = ${ctx.importId} and r.row_no = m.row_no`,
    );
  }

  // ---- фото по ссылкам — в очередь фоновой задачи.
  const queued = photos.flatMap(({ productId, urls }) =>
    urls.map((url, sort) => ({
      importId: ctx.importId,
      orgId: ctx.orgId,
      productId,
      url,
      sort,
    })),
  );
  for (let i = 0; i < queued.length; i += 1000) {
    await tx.insert(importPhotos).values(queued.slice(i, i + 1000));
  }
  return { created, updated, rows: batch.length };
}

/** Поля товара, которые возвращает отмена, — в словах снимка и в колонках. */
const FIELDS = [
  ["title", "title"],
  ["priceKop", "price"],
  ["barcode", "barcode"],
  ["description", "description"],
  ["stockStatus", "stockStatus"],
  ["installmentEnabled", "installmentEnabled"],
] as const;

function columnValue(p: Product, key: (typeof FIELDS)[number][1]): unknown {
  return key === "price" ? Number(p.price) : p[key];
}

/** Отменить пачку строк загрузки; 0 — всё отменено. */
export async function undoNextBatch(
  tx: DbTx,
  ctx: { importId: string; orgId: string },
  afterRow: number,
): Promise<{ rows: number; lastRow: number }> {
  const batch = await tx
    .select()
    .from(importRows)
    .where(
      and(
        eq(importRows.importId, ctx.importId),
        sql`${importRows.appliedAt} is not null`,
        inArray(importRows.action, ["create", "update"]),
        sql`${importRows.rowNo} > ${afterRow}`,
      ),
    )
    .orderBy(asc(importRows.rowNo))
    .limit(BATCH);
  if (batch.length === 0) return { rows: 0, lastRow: afterRow };
  const ids = batch.map((r) => r.productId).filter((id): id is string => id !== null);
  const current = await tx
    .select()
    .from(products)
    .where(and(eq(products.orgId, ctx.orgId), inArray(products.id, ids)))
    .for("update");
  const byId = new Map(current.map((p) => [p.id, p]));
  // Что вернуть — решаем здесь, пишем одним запросом на пачку.
  const changes: Array<Record<string, unknown>> = [];
  for (const row of batch) {
    const product = byId.get(row.productId ?? "");
    if (product === undefined) continue;
    if (row.action === "create") {
      // Новый товар — в архив (на него уже могли сослаться договоры).
      if (product.archivedAt === null) changes.push({ id: product.id, archive: true });
      continue;
    }
    const after = row.after as RowAfter;
    const before = row.before as RowBefore | null;
    if (before === null) continue;
    const change: Record<string, unknown> = { id: product.id };
    for (const [key, column] of FIELDS) {
      const written = after[key];
      // Поле поменяли после загрузки руками — оставляем как есть.
      if (written === undefined || columnValue(product, column) !== written) continue;
      change[`set_${column}`] = true;
      change[column] = before[key];
    }
    if (after.restore && before.archived && product.archivedAt === null) change.archive = true;
    if (Object.keys(change).length > 1) changes.push(change);
  }
  if (changes.length > 0) {
    await joinWithoutNestedLoop(
      tx,
      sql`
      update products p
         set title = case when c.set_title then c.title else p.title end,
             price = case when c.set_price then c.price else p.price end,
             barcode = case when c.set_barcode then c.barcode else p.barcode end,
             description = case when c.set_description then c.description else p.description end,
             stock_status = case when c."set_stockStatus" then c."stockStatus" else p.stock_status end,
             installment_enabled = case when c."set_installmentEnabled" then c."installmentEnabled"
                                        else p.installment_enabled end,
             archived_at = case when c.archive then coalesce(p.archived_at, now()) else p.archived_at end,
             updated_at = now()
        from jsonb_to_recordset(${JSON.stringify(changes)}::jsonb)
             as c(id uuid, set_title boolean, title text, set_price boolean, price bigint,
                  set_barcode boolean, barcode text, set_description boolean, description text,
                  "set_stockStatus" boolean, "stockStatus" text,
                  "set_installmentEnabled" boolean, "installmentEnabled" boolean, archive boolean)
       where p.id = c.id and p.org_id = ${ctx.orgId}`,
    );
  }
  return { rows: batch.length, lastRow: batch[batch.length - 1]?.rowNo ?? afterRow };
}
