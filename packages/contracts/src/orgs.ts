// Магазин (docs/12-api.md §3.1): регистрация. Те же правила полей проверяет
// функция register_org в базе — здесь они нужны, чтобы ошибка пришла у поля.
import { DISPLAY_NAME, ORG_STATUSES, STORE_LOGO } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { z } from "zod";

export const ORG_KINDS = ["store", "installment_company"] as const;
/**
 * pending — на проверке; active — работает; suspended — приостановлен, только
 * чтение; blocked — заблокирован, сотрудники без доступа; rejected — заявка
 * отклонена, только чтение (D-070, D-071).
 */
export { ORG_STATUSES };

export const orgKindSchema = z
  .enum(ORG_KINDS)
  .meta({ description: "store — магазин продаёт свой товар; installment_company — мурабаха" });

export const orgStatusSchema = z.enum(ORG_STATUSES);

/**
 * Управляющие и невидимые символы (Cc, Cf): нулевой байт ломает запрос к
 * базе, а U+200B и смена направления текста подменяют название в списках.
 */
const HIDDEN_CHARS = /[\p{Cc}\p{Cf}]/u;
const visibleText = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((value) => !HIDDEN_CHARS.test(value), { message: t.common.validation.hiddenChars });

export const orgRegisterBodySchema = z.object({
  kind: orgKindSchema,
  name: visibleText(2, 120).meta({
    description: "Название для клиентов",
    example: "Электроника Назрань",
  }),
  inn: z
    .string()
    .regex(/^\d{10}(\d{2})?$/)
    .optional()
    .meta({ description: "ИНН: 10 цифр у организации, 12 — у ИП" }),
  address: visibleText(1, 300).optional(),
  /** Имя владельца — если у человека его ещё нет (журнал, касса, админка; разбор цикла 6, В-4). */
  ownerName: visibleText(DISPLAY_NAME.min, DISPLAY_NAME.max)
    .optional()
    .meta({ description: "Как зовут владельца: «Руслан К.». Пишется, если имени ещё нет" }),
  phone: z.string().min(1).max(32).optional().meta({
    description: "Мобильный номер магазина в любой записи: +7 928 …, 8 928 …",
  }),
});

export const orgRegisterResponseSchema = z.object({
  org: z.object({
    id: z.uuid(),
    name: z.string(),
    kind: orgKindSchema,
    status: orgStatusSchema,
  }),
});

/** Контакты магазина для покупателей (D-101): телефон из регистрации и WhatsApp. */
export const orgContactsSchema = z.object({
  phone: z.string().nullable(),
  whatsapp: z.string().nullable(),
  /** Город магазина — фильтр «Город» на витрине (D-125); не выбран — null. */
  cityId: z.int().nullable(),
  /** Справочник городов для выбора. */
  cities: z.array(z.object({ id: z.int(), name: z.string() })),
});

export const orgCityBodySchema = z.object({
  cityId: z.int().positive().max(32_767).nullable().meta({
    description: "Город магазина из справочника; null — не выбран",
  }),
});

export const orgWhatsappBodySchema = z.object({
  whatsapp: z.string().max(32).nullable().meta({
    description: "Номер WhatsApp магазина в любой записи (+7 928 …); null или пусто — убрать",
  }),
});

export type OrgRegisterBody = z.infer<typeof orgRegisterBodySchema>;
export type OrgRegisterResponse = z.infer<typeof orgRegisterResponseSchema>;

/** Сотрудники своего магазина — для фильтров («кто оформил», касса). */
export const orgMembersResponseSchema = z.object({
  items: z.array(
    z.object({
      userId: z.uuid(),
      name: z.string().nullable(),
      role: z.enum(["owner", "manager", "cashier", "viewer"]),
    }),
  ),
});

/** Витрина своего магазина в кабинете (E3.1, D-128): логотип. */
export const orgShowcaseSchema = z.object({
  /** Подписанная ссылка на логотип, который видят покупатели; нет — инициалы. */
  logoUrl: z.string().nullable(),
  /** Новый логотип на проверке площадки (D-129); покупатели видят прежний. */
  pendingLogoUrl: z.string().nullable(),
  /** Причина, по которой площадка не приняла последний логотип. */
  logoReason: z.string().nullable(),
  /** Товары магазина на витрине покупателей (флаг площадки, D-130). */
  listed: z.boolean(),
});

/** Логотип: квадрат до STORE_LOGO.maxSide, браузер обрезает и уменьшает сам. */
export const orgLogoBodySchema = z.object({
  image: z
    .string()
    .max(Math.ceil((STORE_LOGO.maxBytes * 4) / 3) + 4)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/)
    .meta({ description: "Картинка JPEG, PNG или WebP в base64, квадрат" }),
});

export type OrgShowcase = z.infer<typeof orgShowcaseSchema>;
