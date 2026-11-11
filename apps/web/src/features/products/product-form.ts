// Форма товара: черновик в словах магазина и тело API. Цена — «при оплате
// сразу» (research/05 §5.4: так её видит клиент как цену товара).
import { rubInputText } from "@rasrochka/core";
import { MONEY, PRODUCTS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import type { ProductBody, ProductDto } from "@/api/adapter";

export interface ProductDraft {
  title: string;
  /** Рубли, как ввёл человек: «45 990». */
  price: string;
  sku: string;
  barcode: string;
  description: string;
  stockStatus: ProductBody["stockStatus"];
  status: ProductBody["status"];
  installmentEnabled: boolean;
}

export const EMPTY_PRODUCT: ProductDraft = {
  title: "",
  price: "",
  sku: "",
  barcode: "",
  description: "",
  stockStatus: "in_stock",
  status: "active",
  installmentEnabled: true,
};

/** Черновик нового товара на этом компьютере — свой у каждого магазина. */
export const draftKey = (orgId: string) => `rasrochka:product-draft:${orgId}`;

export type ProductErrors = Partial<Record<keyof ProductDraft | "_general", string>>;

/** Невидимые символы (вставка из Word, Excel) человек не видит — убираем. */
const HIDDEN = /[\p{Cc}\p{Cf}]/gu;
const clean = (text: string) => text.replace(HIDDEN, "").replace(/ /g, " ").trim();

/** «45 990» → 4 599 000 копеек; целые рубли. */
export function parsePrice(text: string): number | null {
  const digits = text.replace(/[\s  ]/g, "");
  if (!/^\d{1,9}$/.test(digits)) return null;
  const kop = Number(digits) * 100;
  return kop >= MONEY.minKop ? kop : null;
}

/**
 * Значение поля суммы: 4599000 → «45 990», с копейками — «45 990,50». Та же
 * функция ядра, что везде (rubInputText): копейки не округляются.
 */
export const rubles = (kop: number) => rubInputText(BigInt(kop));

export function draftFromDto(dto: ProductDto): ProductDraft {
  return {
    title: dto.title,
    price: rubles(dto.priceKop),
    sku: dto.sku,
    barcode: dto.barcode ?? "",
    description: dto.description ?? "",
    stockStatus: dto.stockStatus,
    status: dto.status,
    installmentEnabled: dto.installmentEnabled,
  };
}

/** Черновик → тело API; ошибки — у полей, понятным текстом. */
export function productBody(draft: ProductDraft): {
  body: ProductBody | null;
  errors: ProductErrors;
} {
  const errors: ProductErrors = {};
  const title = clean(draft.title);
  if (title === "") errors.title = t.products.validation.titleEmpty;
  else if ([...title].length > PRODUCTS.titleMax)
    errors.title = t.products.validation.tooLong(PRODUCTS.titleMax);
  const price = parsePrice(draft.price);
  if (draft.price.trim() === "") errors.price = t.products.validation.priceEmpty;
  else if (price === null) errors.price = t.products.validation.priceInvalid;
  const sku = clean(draft.sku);
  if ([...sku].length > PRODUCTS.skuMax)
    errors.sku = t.products.validation.tooLong(PRODUCTS.skuMax);
  const barcode = draft.barcode.replace(/\s/g, "");
  if (barcode !== "" && !/^\d{8,14}$/.test(barcode)) {
    errors.barcode = t.products.validation.barcode;
  }
  const description = draft.description.replace(HIDDEN, "").trim();
  if (description.length > PRODUCTS.descriptionMax)
    errors.description = t.products.validation.tooLong(PRODUCTS.descriptionMax);
  if (Object.keys(errors).length > 0) return { body: null, errors };
  return {
    body: {
      title,
      priceKop: price as number,
      sku: sku === "" ? null : sku,
      barcode: barcode === "" ? null : barcode,
      description: description === "" ? null : description,
      stockStatus: draft.stockStatus,
      status: draft.status,
      installmentEnabled: draft.installmentEnabled,
    },
    errors,
  };
}

const BODY_FIELD: Record<string, keyof ProductDraft> = {
  title: "title",
  priceKop: "price",
  sku: "sku",
  barcode: "barcode",
  description: "description",
};

/** Ошибки сервера (400, 409) — к полям; поле не из формы — общей строкой. */
export function productServerErrors(details: unknown, message: string): ProductErrors {
  if (!Array.isArray(details)) return {};
  const errors: ProductErrors = {};
  for (const item of details as Array<{ field?: unknown }>) {
    const key = typeof item.field === "string" ? item.field.replace(/^body\./, "") : "";
    const field = BODY_FIELD[key];
    if (field === undefined) errors._general ??= t.products.validation.general;
    else errors[field] ??= field === "sku" ? message : t.products.validation.field;
  }
  return errors;
}
