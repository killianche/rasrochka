// Загрузка товаров из Excel и выгрузка (этап 3 плана каталога, D-056, D-057).
// Файл и ответы с файлами — base64 в JSON: без multipart и без отдельного
// способа скачивания — тот же клиент API и тот же вход.
import { z } from "zod";

/** Поля товара, которые узнаём в колонках файла. Категория — вместе с витриной (D-060). */
export const IMPORT_FIELDS = [
  "title",
  "price",
  "sku",
  "barcode",
  "stock",
  "installment",
  "description",
  "photos",
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

/** Файл до 20 МБ (research/05 §3.5). */
export const IMPORT_FILE_MAX_BYTES = 20 * 1024 * 1024;
/** Строк данных в одной загрузке. */
export const IMPORT_ROWS_MAX = 10_000;

const base64 = (maxBytes: number) =>
  z
    .string()
    .max(Math.ceil((maxBytes * 4) / 3) + 4)
    .regex(/^[A-Za-z0-9+/]*={0,2}$/);

export const importUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  contentBase64: base64(IMPORT_FILE_MAX_BYTES),
});

export const importColumnSchema = z.object({
  /** Номер колонки в файле, с 0. */
  index: z.int().min(0),
  header: z.string(),
  field: z.enum(IMPORT_FIELDS).nullable(),
  /** До трёх значений из первых строк — чтобы человек узнал колонку. */
  samples: z.array(z.string()),
});

export const importIssueSchema = z.object({
  code: z.string(),
  level: z.enum(["error", "warning", "info"]),
  /** Что не так и что сделать — простыми словами. */
  text: z.string(),
  /** Строки как в Excel (не больше 200 в ответе). */
  rows: z.array(z.int()),
  count: z.int(),
});

export const importStatsSchema = z.object({
  /** Строк с данными (пустые не считаются). */
  total: z.int(),
  create: z.int(),
  update: z.int(),
  unchanged: z.int(),
  errors: z.int(),
  /** Цена изменится больше чем вдвое — загрузятся, только если подтвердить. */
  priceJumps: z.int(),
  /** Новый товар с тем же названием, что уже есть, — по умолчанию пропускаем. */
  sameTitle: z.int(),
  /** Сколько ссылок на фото в файле. */
  photoLinks: z.int(),
});

export const importResultSchema = z.object({
  created: z.int(),
  updated: z.int(),
  skipped: z.int(),
});

export const importPhotosProgressSchema = z.object({
  total: z.int(),
  done: z.int(),
  failed: z.int(),
});

export const IMPORT_STATUSES = ["ready", "importing", "done", "failed"] as const;

export const importSchema = z.object({
  id: z.uuid(),
  fileName: z.string(),
  status: z.enum(IMPORT_STATUSES),
  /** Обязательные колонки (название, цена) не узнаны или цена неоднозначна. */
  needsMapping: z.boolean(),
  /** Строка заголовков, как в Excel. */
  headerRow: z.int(),
  columns: z.array(importColumnSchema),
  stats: importStatsSchema,
  issues: z.array(importIssueSchema),
  result: importResultSchema.nullable(),
  photos: importPhotosProgressSchema,
  createdAt: z.iso.datetime(),
  /** Когда началась запись в каталог (прервалась больше 10 минут назад — можно продолжить). */
  startedAt: z.iso.datetime().nullable(),
  finishedAt: z.iso.datetime().nullable(),
  undoneAt: z.iso.datetime().nullable(),
  /** До этого времени загрузку можно отменить целиком; null — уже нельзя. */
  undoUntil: z.iso.datetime().nullable(),
});

export const importIdParamsSchema = z.object({ id: z.uuid() });

export const importMappingSchema = z.object({
  /** Поле для каждой колонки файла; null — не загружать. */
  columns: z
    .array(z.object({ index: z.int().min(0).max(199), field: z.enum(IMPORT_FIELDS).nullable() }))
    .max(200),
});

export const importApplySchema = z.object({
  /** Загрузить и строки, где цена меняется больше чем вдвое. */
  includePriceJumps: z.boolean().default(false),
  /** Загрузить как новые и товары с уже существующим названием. */
  includeSameTitle: z.boolean().default(false),
});

export const importListSchema = z.object({ items: z.array(importSchema) });

/** Файл для скачивания: шаблон, выгрузка, строки с ошибками. */
export const downloadFileSchema = z.object({
  fileName: z.string(),
  contentBase64: z.string(),
});

/** Товары по артикулам — для фото архивом или папкой (имя файла = артикул). */
export const productLookupBodySchema = z.object({
  skus: z.array(z.string().trim().min(1).max(40)).min(1).max(10_000),
});

export const productLookupSchema = z.object({
  items: z.array(z.object({ sku: z.string(), id: z.uuid(), photos: z.int() })),
});

export type ImportDto = z.infer<typeof importSchema>;
export type ImportIssue = z.infer<typeof importIssueSchema>;
export type ImportStats = z.infer<typeof importStatsSchema>;
export type ImportColumn = z.infer<typeof importColumnSchema>;
