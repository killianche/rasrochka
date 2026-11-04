// Условия рассрочки магазина — тарифы (docs/12 §3.1, 04 §3, D-043) и расчёт
// по ним. Деньги — целые копейки (поля …Kop), доли — базисные пункты (…Bp).
// Правила тарифа целиком (сроки, наценка для каждого срока, диапазоны цены)
// проверяет ядро — validateTariff; здесь — форма и границы полей.
import { findForbiddenWords, MONEY } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { z } from "zod";

/**
 * Копейки. Верхняя граница — 1 млрд ₽ (10^11 коп.): вместе с пределом наценки
 * ×11 (D-064) любая сумма ответа меньше 2^53, и JSON-число не теряет копейки.
 */
export const MONEY_MAX_KOP = MONEY.maxKop;
const kop = z.int().min(0).max(MONEY_MAX_KOP);
const positiveKop = z.int().min(1).max(MONEY_MAX_KOP);
/** Суммы ответа расчёта: в пределах 2^53 (их ограничивают входные границы). */
const resultKop = z.int().nonnegative();
const bp = (max: number) => z.int().min(0).max(max);
/** Ключ «срок → …»: JSON хранит ключи строками; только 3–60 без ведущих нулей («03» ≠ 3). */
const termKey = z.string().regex(/^(?:[3-9]|[1-5]\d|60)$/);

/** Управляющие и невидимые символы — как у названия магазина. */
const HIDDEN_CHARS = /[\p{Cc}\p{Cf}]/u;
const visible = (value: string) => !HIDDEN_CHARS.test(value);

export const markupSchema = z
  .discriminatedUnion("mode", [
    z.object({
      mode: z.literal("table"),
      /** Срок → наценка за весь срок, bp: «×1,1801» = 1801. */
      table: z.record(termKey, bp(100_000)),
    }),
    z.object({ mode: z.literal("per_month"), perMonthBp: bp(10_000) }),
    z.object({
      mode: z.literal("linear"),
      baseBp: bp(100_000),
      perMonthBp: bp(10_000),
    }),
    z.object({
      mode: z.literal("price_ranges"),
      ranges: z
        .array(
          z.object({
            fromKop: positiveKop,
            toKop: positiveKop,
            /** Срок → наценка, копейки (целые рубли). */
            amountsKop: z.record(termKey, kop),
          }),
        )
        .min(1)
        .max(20),
    }),
  ])
  .meta({
    description:
      "Как считается наценка: table — за весь срок по таблице, per_month — за каждый месяц, linear — база плюс за месяц, price_ranges — сумма по диапазону цены",
  });

export const PAYMENT_ROUNDS_KOP = [100, 1000, 5000, 10000] as const;

const paymentRoundSchema = z
  .union(PAYMENT_ROUNDS_KOP.map((value) => z.literal(value)))
  .meta({ description: "Кратность платежа: 1, 10, 50 или 100 ₽" });

/** Слова и знаки, которых не бывает в исламской рассрочке, — клиенту их не показываем. */
const clientSafe = (value: string) =>
  !value.includes("%") && findForbiddenWords(value).length === 0;

/** Все поля условий; обязательные — для замены целиком (PUT). */
const tariffFields = {
  /** Название видят клиенты (04 §3): без «%» и без слов, которых в рассрочке нет (D-054). */
  name: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .refine(visible, { message: t.common.validation.hiddenChars })
    .refine(clientSafe, { message: t.common.validation.notForClient() }),
  /** Пустое после обрезки — «описания нет». */
  description: z
    .string()
    .trim()
    .max(300)
    .refine(visible, { message: t.common.validation.hiddenChars })
    .transform((value) => (value === "" ? null : value))
    .nullable(),
  terms: z.array(z.int().min(3).max(60)).min(1).max(24),
  markup: markupSchema,
  markupBase: z.enum(["financed", "price"]),
  minMarkupKop: kop,
  priceMinKop: positiveKop,
  priceMaxKop: positiveKop,
  downMinBp: bp(10_000),
  downMaxBp: bp(10_000),
  allowZeroDown: z.boolean(),
  paymentRoundKop: paymentRoundSchema,
  equalPayments: z.boolean(),
  graceDays: z.int().min(0).max(15),
  /**
   * Куда ложится то, что клиент принёс сверх очередного платежа (04 §6.2,
   * D-020): fifo — на следующие платежи по датам; from_end — с конца графика.
   */
  allocationOrder: z.enum(["fifo", "from_end"]),
  guarantorsRequired: z.int().min(0).max(3),
  isActive: z.boolean(),
  /** «selected» — только для выбранных товаров; у них общие условия не считаются (D-068). */
  appliesTo: z.enum(["all", "selected"]),
};

/**
 * Замена условий целиком (PUT): каждое поле обязательно. С умолчаниями клиент,
 * приславший только название, молча сбросил бы наценку и включил выключенное.
 */
export const tariffReplaceBodySchema = z.object(tariffFields);

/** Создание: необязательное получает обычное значение. */
export const tariffBodySchema = z.object({
  ...tariffFields,
  description: tariffFields.description.default(null),
  markupBase: tariffFields.markupBase.default("financed"),
  minMarkupKop: tariffFields.minMarkupKop.default(0),
  allowZeroDown: tariffFields.allowZeroDown.default(false),
  paymentRoundKop: tariffFields.paymentRoundKop.default(5000),
  equalPayments: tariffFields.equalPayments.default(false),
  graceDays: tariffFields.graceDays.default(3),
  allocationOrder: tariffFields.allocationOrder.default("fifo"),
  guarantorsRequired: tariffFields.guarantorsRequired.default(0),
  isActive: tariffFields.isActive.default(true),
  appliesTo: tariffFields.appliesTo.default("all"),
});

/**
 * Ответ. Описание — без превращения «пусто → null»: ответ кодируется по схеме,
 * а превращение работает только на вход (zod 4: ZodEncodeError).
 */
export const tariffSchema = tariffReplaceBodySchema.extend({
  // Ответ — как есть: проверка слов действует на ввод, старые названия не роняют ответ.
  name: z.string(),
  description: z.string().max(300).nullable(),
  id: z.uuid(),
  sort: z.int(),
  /** Сколько товаров в особых условиях (для «для всех товаров» — 0). */
  productCount: z.int(),
  updatedAt: z.iso.datetime(),
});

/** Товары особых условий — весь список заменяется целиком. */
export const tariffProductsBodySchema = z.object({
  productIds: z.array(z.uuid()).max(10_000),
});

export const tariffProductsSchema = z.object({
  items: z.array(z.object({ id: z.uuid(), title: z.string(), sku: z.string(), priceKop: z.int() })),
});

export const tariffListSchema = z.object({ items: z.array(tariffSchema) });

export const tariffIdParamsSchema = z.object({ id: z.uuid() });

export const quoteBodySchema = z.object({
  priceKop: positiveKop.meta({ description: "Цена товара при оплате сразу, копейки" }),
  termMonths: z
    .int()
    .min(3)
    .max(60)
    .optional()
    .meta({ description: "Не задан — расчёт по всем срокам тарифа" }),
  downKop: kop.optional().meta({ description: "Не задан — минимальный взнос по тарифу" }),
});

export const quoteSchema = z.object({
  priceKop: resultKop,
  downKop: resultKop,
  financedKop: resultKop,
  markupKop: resultKop,
  totalKop: resultKop.meta({ description: "Стоимость в рассрочку: цена + наценка" }),
  remainingKop: resultKop,
  regularKop: resultKop.meta({ description: "Обычный платёж в месяц" }),
  lastKop: resultKop.meta({ description: "Последний платёж" }),
  termMonths: z.int(),
  minDownKop: resultKop,
  maxDownKop: resultKop,
});

export const quoteOptionSchema = z.discriminatedUnion("ok", [
  z.object({ termMonths: z.int(), ok: z.literal(true), quote: quoteSchema }),
  z.object({
    termMonths: z.int(),
    ok: z.literal(false),
    code: z.string(),
    message: z.string(),
  }),
]);

export const quoteResponseSchema = z.object({
  options: z.array(quoteOptionSchema),
  /** Предупреждения профиля магазина (например, рекомендации ДУМ ЧР 2026). */
  warnings: z.array(z.object({ termMonths: z.int(), code: z.string(), text: z.string() })),
});

export type TariffBody = z.infer<typeof tariffBodySchema>;
export type TariffReplaceBody = z.infer<typeof tariffReplaceBodySchema>;
export type TariffDto = z.infer<typeof tariffSchema>;
export type MarkupDto = z.infer<typeof markupSchema>;
export type QuoteBody = z.infer<typeof quoteBodySchema>;
export type QuoteDto = z.infer<typeof quoteSchema>;
export type QuoteResponse = z.infer<typeof quoteResponseSchema>;
