// Форма регистрации магазина: значения, проверка до отправки и ошибки сервера
// у полей. Правила — те же, что у API (orgRegisterBodySchema) и у функции
// базы register_org: ошибка видна у поля сразу, а не после запроса.
import type { StoreRegistration } from "@/api/adapter";
import { ApiFailure } from "@/api/errors";
import { isMobileNational, toE164 } from "@/lib/phone";

export type RegisterField = "name" | "inn" | "address" | "phone";

export interface RegisterValues {
  kind: StoreRegistration["kind"];
  name: string;
  inn: string;
  address: string;
  /** 10 национальных цифр, как отдаёт PhoneField; пусто — не указан. */
  phone: string;
}

export type FieldErrors = Partial<Record<RegisterField, string>>;

export const EMPTY_VALUES: RegisterValues = {
  kind: "store",
  name: "",
  inn: "",
  address: "",
  phone: "",
};

export const LIMITS = { nameMin: 2, nameMax: 120, addressMax: 300 } as const;

/** Порядок полей на экране: к первому неверному переводим фокус. */
export const FIELD_ORDER: RegisterField[] = ["name", "inn", "address", "phone"];

/** Управляющие и невидимые символы — их отклоняют и API, и база. */
const HIDDEN_CHARS = /[\p{Cc}\p{Cf}]/u;
const HIDDEN_TEXT = "Есть служебные символы — наберите заново, без копирования";

/** Длина в символах, как считают API и база, а не в UTF-16. */
const charLength = (value: string) => [...value].length;

/** Ошибки полей до отправки; пустой объект — можно отправлять. */
export function validate(values: RegisterValues): FieldErrors {
  const errors: FieldErrors = {};
  const name = values.name.trim();
  if (name.length === 0) errors.name = "Введите название магазина";
  else if (HIDDEN_CHARS.test(name)) errors.name = HIDDEN_TEXT;
  else if (charLength(name) < LIMITS.nameMin) errors.name = "Название — хотя бы 2 буквы";
  else if (charLength(name) > LIMITS.nameMax) {
    errors.name = `Не длиннее ${LIMITS.nameMax} символов`;
  }

  const inn = values.inn.trim();
  if (inn !== "" && !/^\d{10}(\d{2})?$/.test(inn)) {
    errors.inn = "ИНН — 10 цифр у организации или 12 у ИП";
  }

  const address = values.address.trim();
  if (HIDDEN_CHARS.test(address)) errors.address = HIDDEN_TEXT;
  else if (charLength(address) > LIMITS.addressMax) {
    errors.address = `Не длиннее ${LIMITS.addressMax} символов`;
  }

  if (values.phone !== "") {
    if (values.phone.length < 10) errors.phone = "Введите номер полностью: 10 цифр после +7";
    else if (!isMobileNational(values.phone))
      errors.phone = "Нужен мобильный номер — он начинается с 9";
  }
  return errors;
}

/** Значения формы → тело запроса: пустые необязательные поля не отправляем. */
export function toRequest(values: RegisterValues): StoreRegistration {
  const inn = values.inn.trim();
  const address = values.address.trim();
  return {
    kind: values.kind,
    name: values.name.trim(),
    ...(inn === "" ? {} : { inn }),
    ...(address === "" ? {} : { address }),
    ...(values.phone === "" ? {} : { phone: toE164(values.phone) }),
  };
}

const SERVER_FIELDS: Record<string, RegisterField> = {
  "body.name": "name",
  "body.inn": "inn",
  "body.address": "address",
  "body.phone": "phone",
};

/** Ошибки полей из ответа 400 (details: [{ field: "body.name", … }]). */
export function serverFieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof ApiFailure) || !Array.isArray(error.details)) return {};
  const errors: FieldErrors = {};
  for (const item of error.details as Array<{ field?: unknown }>) {
    const field = typeof item.field === "string" ? SERVER_FIELDS[item.field] : undefined;
    if (field !== undefined) errors[field] = FIELD_MESSAGES[field];
  }
  return errors;
}

/** Текст сервера для полей — технический («неверное значение»); показываем свой. */
const FIELD_MESSAGES: Record<RegisterField, string> = {
  name: "Название — от 2 до 120 символов",
  inn: "ИНН — 10 цифр у организации или 12 у ИП",
  address: "Не длиннее 300 символов",
  phone: "Нужен мобильный номер — он начинается с 9",
};
