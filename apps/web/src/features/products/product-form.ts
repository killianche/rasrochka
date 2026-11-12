// Форма товара: черновик в словах магазина и тело API. Цена — «при оплате
// сразу» (research/05 §5.4: так её видит клиент как цену товара).
import { rubInputText } from "@rasrochka/core";
import { MONEY, PRODUCTS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import type { ProductBody, ProductDto } from "@/api/adapter";

/** Строка характеристики; id — только для React и фокуса, на сервер не уходит. */
export interface AttributeRow {
  id: string;
  name: string;
  value: string;
}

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
  /** Характеристики «название — значение» по порядку магазина. */
  attributes: AttributeRow[];
  /** Раздел витрины (лист дерева, D-110); null — «Подобрать сам» по названию. */
  categoryId: number | null;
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
  attributes: [],
  categoryId: null,
};

export const attributeRow = (name = "", value = ""): AttributeRow => ({
  id: crypto.randomUUID(),
  name,
  value,
});

/** Черновик нового товара на этом компьютере — свой у каждого магазина. */
export const draftKey = (orgId: string) => `rasrochka:product-draft:${orgId}`;

export type ProductErrors = Partial<Record<keyof ProductDraft | "_general", string>>;

/** Ошибки строк характеристик: по id строки — у какого поля и что не так. */
export type AttributeErrors = Record<string, { name?: string; value?: string }>;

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
    attributes: dto.attributes.map((a) => attributeRow(a.name, a.value)),
    categoryId: dto.categoryAuto ? null : dto.categoryId,
  };
}

/** Название без регистра и пробелов по краям — для поиска повторов и подсказок. */
export const attributeKey = (name: string) => clean(name).toLowerCase();

/**
 * Строки характеристик → тело API. Пустая строка выбрасывается; заполнено одно
 * поле из двух — просим второе; одно название дважды — повтор.
 */
function attributesBody(rows: AttributeRow[]): {
  attributes: Array<{ name: string; value: string }>;
  errors: AttributeErrors;
} {
  const attributes: Array<{ name: string; value: string }> = [];
  const errors: AttributeErrors = {};
  const seen = new Set<string>();
  for (const row of rows) {
    const name = clean(row.name);
    const value = clean(row.value);
    if (name === "" && value === "") continue;
    const error: AttributeErrors[string] = {};
    if (name === "") error.name = t.products.attributes.needBoth;
    else if ([...name].length > PRODUCTS.attributeNameMax)
      error.name = t.products.validation.tooLong(PRODUCTS.attributeNameMax);
    else if (seen.has(name.toLowerCase())) error.name = t.products.attributes.duplicate;
    if (value === "") error.value = t.products.attributes.needBoth;
    else if ([...value].length > PRODUCTS.attributeValueMax)
      error.value = t.products.validation.tooLong(PRODUCTS.attributeValueMax);
    if (name !== "") seen.add(name.toLowerCase());
    if (error.name || error.value) errors[row.id] = error;
    else attributes.push({ name, value });
  }
  return { attributes, errors };
}

/** Черновик → тело API; ошибки — у полей, понятным текстом. */
export function productBody(draft: ProductDraft): {
  body: ProductBody | null;
  errors: ProductErrors;
  attributeErrors: AttributeErrors;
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
  const { attributes, errors: attributeErrors } = attributesBody(draft.attributes);
  const firstBad = Object.values(attributeErrors)[0];
  if (firstBad) errors.attributes = firstBad.name ?? firstBad.value;
  else if (attributes.length > PRODUCTS.attributesMax)
    errors.attributes = t.products.attributes.max(PRODUCTS.attributesMax);
  if (Object.keys(errors).length > 0) return { body: null, errors, attributeErrors };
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
      // Всегда целиком: при замене без поля сервер оставил бы прежние.
      attributes,
      categoryId: draft.categoryId,
    },
    errors,
    attributeErrors,
  };
}

const BODY_FIELD: Record<string, keyof ProductDraft> = {
  title: "title",
  priceKop: "price",
  sku: "sku",
  barcode: "barcode",
  description: "description",
  categoryId: "categoryId",
};

/** Ошибки сервера (400, 409) — к полям; поле не из формы — общей строкой. */
export function productServerErrors(details: unknown, message: string): ProductErrors {
  if (!Array.isArray(details)) return {};
  const errors: ProductErrors = {};
  for (const item of details as Array<{ field?: unknown }>) {
    const key = typeof item.field === "string" ? item.field.replace(/^body\./, "") : "";
    const field = key.startsWith("attributes") ? "attributes" : BODY_FIELD[key];
    if (field === undefined) errors._general ??= t.products.validation.general;
    else
      errors[field] ??=
        field === "sku" || field === "categoryId" ? message : t.products.validation.field;
  }
  return errors;
}
