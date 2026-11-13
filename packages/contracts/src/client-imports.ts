// Импорт клиентов и рассрочек из Excel (E2.5, D-121). Файл — base64 в JSON,
// как у загрузки товаров. Файл не хранится (в нём паспорта): проверка ничего
// не пишет, загрузка присылает файл ещё раз вместе с выбором колонок.
import { z } from "zod";

/** Поля строки, которые узнаём в колонках файла. */
export const CLIENT_IMPORT_FIELDS = [
  "fullName",
  "lastName",
  "firstName",
  "middleName",
  "phone",
  "passport",
  "birthDate",
  "product",
  "cashPrice",
  "totalPrice",
  "down",
  "termMonths",
  "monthly",
  "startDate",
  "firstDue",
  "paid",
  "remaining",
  "lastPaidOn",
  "number",
] as const;
export type ClientImportField = (typeof CLIENT_IMPORT_FIELDS)[number];

/** Файл до 5 МБ (CLIENT_IMPORT.fileMaxMb в packages/rules). */
export const CLIENT_IMPORT_FILE_MAX_BYTES = 5 * 1024 * 1024;

const columnsSchema = z
  .array(
    z.object({
      index: z.int().min(0).max(199),
      field: z.enum(CLIENT_IMPORT_FIELDS).nullable(),
    }),
  )
  .max(200);

const fileFields = {
  fileName: z.string().trim().min(1).max(255),
  contentBase64: z
    .string()
    .max(Math.ceil((CLIENT_IMPORT_FILE_MAX_BYTES * 4) / 3) + 4)
    .regex(/^[A-Za-z0-9+/]*={0,2}$/),
};

/** Проверка: файл и (если человек поправил) колонки. Ничего не пишет. */
export const clientImportCheckBodySchema = z.object({
  ...fileFields,
  columns: columnsSchema.optional(),
});

/** Загрузка: тот же файл и колонки, которые человек видел на проверке. */
export const clientImportRunBodySchema = z.object({
  ...fileFields,
  columns: columnsSchema,
});

export const clientImportColumnSchema = z.object({
  index: z.int().min(0),
  header: z.string(),
  field: z.enum(CLIENT_IMPORT_FIELDS).nullable(),
  /** До трёх значений из первых строк — чтобы человек узнал колонку. */
  samples: z.array(z.string()),
});

export const clientImportIssueSchema = z.object({
  field: z.enum(CLIENT_IMPORT_FIELDS).nullable(),
  code: z.string(),
  level: z.enum(["error", "warning"]),
  /** Что не так и что сделать — простыми словами. */
  text: z.string(),
});

export const CLIENT_IMPORT_ROW_STATUSES = [
  /** Проверка: строка загрузится. */
  "ready",
  /** Ошибка — строка не загрузится. */
  "error",
  /** Уже загружена раньше (тот же ключ строки) — пропустим. */
  "existing",
  /** Загрузка: записана. */
  "done",
] as const;

export const clientImportRowSchema = z.object({
  /** Номер строки как в Excel. */
  row: z.int(),
  status: z.enum(CLIENT_IMPORT_ROW_STATUSES),
  issues: z.array(clientImportIssueSchema),
  /** Ячейки строки текстом — для файла «Строки с ошибками». */
  cells: z.array(z.string()),
});

export const clientImportStatsSchema = z.object({
  /** Строк с данными. */
  total: z.int(),
  /** Загрузятся (или загружены). */
  ready: z.int(),
  errors: z.int(),
  /** Уже загружены раньше. */
  existing: z.int(),
  /** Строк с предупреждениями (загрузятся). */
  warnings: z.int(),
  /** Из готовых — сколько с рассрочкой. */
  contracts: z.int(),
});

export const clientImportResultSchema = z.object({
  clientsCreated: z.int(),
  clientsLinked: z.int(),
  clientsExisting: z.int(),
  contractsCreated: z.int(),
  contractsExisting: z.int(),
  errors: z.int(),
});

export const clientImportReportSchema = z.object({
  /** Запись загрузки; null — это проверка. */
  importId: z.uuid().nullable(),
  fileName: z.string(),
  /** Обязательные колонки (ФИО, телефон) не узнаны — нужен шаг «Колонки». */
  needsMapping: z.boolean(),
  /** Строка заголовков, как в Excel. */
  headerRow: z.int(),
  columns: z.array(clientImportColumnSchema),
  stats: clientImportStatsSchema,
  /** Строки с ошибками и предупреждениями (не больше CLIENT_IMPORT.errorRowsMax). */
  rows: z.array(clientImportRowSchema),
  result: clientImportResultSchema.nullable(),
});

export const clientImportListSchema = z.object({
  items: z.array(
    z.object({
      id: z.uuid(),
      fileName: z.string(),
      status: z.enum(["importing", "done", "failed"]),
      createdAt: z.iso.datetime(),
      finishedAt: z.iso.datetime().nullable(),
      result: clientImportResultSchema.nullable(),
    }),
  ),
});

export type ClientImportReport = z.infer<typeof clientImportReportSchema>;
export type ClientImportIssue = z.infer<typeof clientImportIssueSchema>;
export type ClientImportRow = z.infer<typeof clientImportRowSchema>;
export type ClientImportResult = z.infer<typeof clientImportResultSchema>;
export type ClientImportColumn = z.infer<typeof clientImportColumnSchema>;
