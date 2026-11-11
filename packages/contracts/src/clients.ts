// Клиенты магазина (E1.3, D-074; docs/12 §3.2). Паспорт наружу — только
// маской «•••• ••3456»; целиком — отдельным запросом с записью в аудит.
import { CLIENTS } from "@rasrochka/rules";
import { z } from "zod";
import { clientMarkSchema } from "./client-mark";

const phone = z.string().min(1).max(32).meta({
  description: "Мобильный номер клиента в любой записи: +7 928 …, 8 928 …",
});
const name = z.string().trim().min(1).max(CLIENTS.nameMax);
/** WhatsApp клиента (D-101): необязательный, мобильный РФ; пусто — нет. */
const whatsapp = z.string().max(32).nullable().meta({
  description: "Номер WhatsApp клиента в любой записи (+7 928 …, 8 928 …); null или пусто — нет",
});
const isoDate = z.iso.date();

/** Паспорт РФ: серия — 4 цифры, номер — 6. Пробелы допускаются. */
export const passportSchema = z.object({
  series: z
    .string()
    .transform((v) => v.replace(/\s/g, ""))
    .pipe(z.string().regex(/^\d{4}$/)),
  number: z
    .string()
    .transform((v) => v.replace(/\s/g, ""))
    .pipe(z.string().regex(/^\d{6}$/)),
  issuedBy: z.string().trim().max(200).nullish(),
  issuedAt: isoDate.nullish(),
  divisionCode: z
    .string()
    .regex(/^\d{3}-?\d{3}$/)
    .nullish(),
});
export type Passport = z.infer<typeof passportSchema>;

export const clientCreateBodySchema = z.object({
  lastName: name,
  firstName: name,
  middleName: z.string().trim().max(CLIENTS.nameMax).nullish(),
  birthDate: isoDate.nullish(),
  phone,
  whatsapp: whatsapp.optional(),
  passport: passportSchema.nullish(),
  address: z.string().trim().max(CLIENTS.addressMax).nullish(),
  note: z.string().trim().max(CLIENTS.noteMax).nullish(),
});

export const clientLinkBodySchema = z.object({
  phone,
  lastName: name.meta({
    description: "Фамилия по паспорту — вместе с паспортом доказывает, чей он",
  }),
  passport: passportSchema.pick({ series: true, number: true }),
});

export const clientListQuerySchema = z.object({
  q: z.string().max(100).optional(),
  /** Только эта буква или «stop» — «Не оформлять». */
  letter: z.enum(["A", "B", "V", "N", "stop"]).optional(),
  /** «letter» — сначала трудные (В, Б, Н, А), «Не оформлять» — первыми. */
  sort: z.enum(["name", "letter"]).optional(),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
});

const clientBase = {
  id: z.uuid(),
  lastName: z.string(),
  firstName: z.string(),
  middleName: z.string().nullable(),
  phone: z.string().nullable(),
  passportMasked: z
    .string()
    .nullable()
    .meta({ description: "«•••• ••3456» или null — паспорта нет" }),
  createdAt: z.iso.datetime({ offset: true }),
  mark: clientMarkSchema,
};

/**
 * Долг в этом магазине (цикл 12): по действующим договорам — сколько осталось,
 * сколько просрочено, ближайший платёж. Чужие магазины не входят (D-088).
 */
export const clientDebtSchema = z.object({
  remainingKop: z.int().min(0),
  overdueKop: z.int().min(0),
  overdueDays: z.int().min(0),
  activeContracts: z.int().min(0),
  next: z.object({ date: isoDate, amountKop: z.int().min(0) }).nullable(),
});

export const clientListItemSchema = z.object({ ...clientBase, debt: clientDebtSchema });

export const clientListResponseSchema = z.object({
  items: z.array(clientListItemSchema),
  /** Сколько клиентов с каждой буквой и с «Не оформлять» (с учётом поиска). */
  letters: z.object({
    A: z.int().min(0),
    B: z.int().min(0),
    V: z.int().min(0),
    N: z.int().min(0),
    stop: z.int().min(0),
  }),
  total: z.int().min(0),
  pageSize: z.int().min(1),
});

export const clientCardSchema = z.object({
  ...clientBase,
  debt: clientDebtSchema,
  birthDate: isoDate.nullable(),
  address: z.string().nullable().meta({ description: "Только если клиента завёл этот магазин" }),
  note: z.string().nullable(),
  /** WhatsApp, который вписал этот магазин (E.164), иначе null. */
  whatsapp: z.string().nullable(),
  createdHere: z.boolean(),
  /** Наступившие платежи в этом магазине, от старых к новым (точки в карточке, цикл 10). */
  history: z.array(z.object({ dueDate: isoDate, lateDays: z.int().min(0), settled: z.boolean() })),
});

export const clientCreatedResponseSchema = z.object({ client: clientCardSchema });

export const clientNoteBodySchema = z.object({
  note: z.string().trim().max(CLIENTS.noteMax).nullable(),
});

export const clientWhatsappBodySchema = z.object({ whatsapp });

export const passportResponseSchema = z.object({
  series: z.string(),
  number: z.string(),
  issuedBy: z.string().nullable(),
  issuedAt: isoDate.nullable(),
  divisionCode: z.string().nullable(),
});

export type ClientListItem = z.infer<typeof clientListItemSchema>;
export type ClientDebt = z.infer<typeof clientDebtSchema>;
export type ClientCard = z.infer<typeof clientCardSchema>;

// ---------------------------------------------------------------- фото документов (E1.3б, D-049)

/** Снимок документа, base64 без «data:…,» (JPEG, PNG или WebP; браузер уменьшает). */
export const clientDocumentUploadSchema = z.object({
  image: z
    .string()
    .max(Math.ceil((CLIENTS.documentUploadMaxMb * 1024 * 1024 * 4) / 3) + 4)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/),
});

export const orgClientDocumentParamsSchema = z.object({ personId: z.uuid(), documentId: z.uuid() });

export const clientDocumentSchema = z.object({
  id: z.uuid(),
  preview: z.string().nullable().meta({
    description:
      "Сильно размытое малое превью — data:image/webp;base64,…; null — байты превью не нашлись",
  }),
  createdAt: z.iso.datetime({ offset: true }),
});

export const clientDocumentsResponseSchema = z.object({
  items: z.array(clientDocumentSchema),
});

export type ClientDocument = z.infer<typeof clientDocumentSchema>;
