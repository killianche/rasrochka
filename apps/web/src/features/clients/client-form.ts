// Форма клиента: проверка полей до отправки (те же правила, что у сервера —
// packages/contracts/src/clients.ts, длины — CLIENTS из @rasrochka/rules).
import { CLIENTS } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import type { ClientCreateBody } from "@/api/adapter";
import { isMobileNational, toE164 } from "@/lib/phone";

export interface ClientValues {
  lastName: string;
  firstName: string;
  middleName: string;
  birthDate: string;
  series: string;
  number: string;
  issuedBy: string;
  issuedAt: string;
  divisionCode: string;
  address: string;
  note: string;
  /** WhatsApp (D-101): 10 национальных цифр или пусто — необязательный. */
  whatsapp: string;
}

export type ClientField = keyof ClientValues;
export type ClientErrors = Partial<Record<ClientField, string>>;

export const EMPTY_CLIENT: ClientValues = {
  lastName: "",
  firstName: "",
  middleName: "",
  birthDate: "",
  series: "",
  number: "",
  issuedBy: "",
  issuedAt: "",
  divisionCode: "",
  address: "",
  note: "",
  whatsapp: "",
};

const digits = (v: string) => v.replace(/\D/g, "");

/** Дата из поля «Дата» (DateInput) — «ГГГГ-ММ-ДД», не позже сегодня. */
function dateOk(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const at = new Date(`${iso}T00:00:00`);
  return !Number.isNaN(at.getTime()) && at <= new Date() && at.getFullYear() >= 1900;
}

/** Серия и номер паспорта — для формы «добавить по паспорту» и новой карточки. */
export function passportErrors(series: string, number: string): ClientErrors {
  const errors: ClientErrors = {};
  if (digits(series).length !== 4) errors.series = t.clients.passport.seriesInvalid;
  if (digits(number).length !== 6) errors.number = t.clients.passport.numberInvalid;
  return errors;
}

/** Ошибки полей и тело запроса, если ошибок нет. */
export function buildClient(
  v: ClientValues,
  phone: string,
): { errors: ClientErrors; body: ClientCreateBody | null } {
  const errors: ClientErrors = {};
  const need = (field: "lastName" | "firstName") => {
    const value = v[field].trim();
    if (value === "") errors[field] = t.clients.form.required;
    else if (value.length > CLIENTS.nameMax)
      errors[field] = t.clients.form.tooLong(CLIENTS.nameMax);
  };
  need("lastName");
  need("firstName");
  if (v.middleName.trim().length > CLIENTS.nameMax) {
    errors.middleName = t.clients.form.tooLong(CLIENTS.nameMax);
  }
  if (v.birthDate !== "" && !dateOk(v.birthDate)) errors.birthDate = t.clients.form.badDate;
  if (v.address.trim().length > CLIENTS.addressMax) {
    errors.address = t.clients.form.tooLong(CLIENTS.addressMax);
  }
  if (v.note.trim().length > CLIENTS.noteMax) errors.note = t.clients.form.tooLong(CLIENTS.noteMax);
  if (v.whatsapp !== "" && !isMobileNational(v.whatsapp)) {
    errors.whatsapp = v.whatsapp.length < 10 ? t.auth.phone.incomplete : t.auth.phone.notMobile;
  }

  const hasPassport = [v.series, v.number, v.issuedBy, v.issuedAt, v.divisionCode].some(
    (x) => x.trim() !== "",
  );
  if (hasPassport) {
    if (v.series.trim() === "" || v.number.trim() === "") {
      errors[v.series.trim() === "" ? "series" : "number"] = t.clients.passport.bothNeeded;
    } else Object.assign(errors, passportErrors(v.series, v.number));
    if (v.divisionCode !== "" && digits(v.divisionCode).length !== 6) {
      errors.divisionCode = t.clients.passport.divisionInvalid;
    }
    if (v.issuedAt !== "" && !dateOk(v.issuedAt)) errors.issuedAt = t.clients.form.badDate;
  }
  if (Object.keys(errors).length > 0) return { errors, body: null };

  const opt = (s: string) => (s.trim() === "" ? null : s.trim());
  const code = digits(v.divisionCode);
  return {
    errors,
    body: {
      lastName: v.lastName.trim(),
      firstName: v.firstName.trim(),
      middleName: opt(v.middleName),
      birthDate: opt(v.birthDate),
      phone,
      passport: hasPassport
        ? {
            series: digits(v.series),
            number: digits(v.number),
            issuedBy: opt(v.issuedBy),
            issuedAt: opt(v.issuedAt),
            divisionCode: code === "" ? null : `${code.slice(0, 3)}-${code.slice(3)}`,
          }
        : null,
      address: opt(v.address),
      note: opt(v.note),
      ...(v.whatsapp === "" ? {} : { whatsapp: toE164(v.whatsapp) }),
    },
  };
}

/** «Кокоев Мурад Ахмедович». */
export const fullName = (c: { lastName: string; firstName: string; middleName: string | null }) =>
  [c.lastName, c.firstName, c.middleName].filter(Boolean).join(" ");

/** Инициалы вместо фото (D-049): «КМ». */
export const initials = (c: { lastName: string; firstName: string }) =>
  `${c.lastName.charAt(0)}${c.firstName.charAt(0)}`.toUpperCase();

/**
 * Что набрали в поиске договора — в новую карточку: цифры — номер (как в поле
 * телефона), слова — фамилия, имя, отчество. Нажатий у прилавка меньше.
 */
export function prefillFromQuery(query: string): { phone: string; values: ClientValues } {
  const phoneDigits = digits(query);
  // Дефис внутри слова — часть фамилии (Абдул-Керимов), остатки номера — мусор.
  const words = query
    .replace(/[\d+()]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^-+|-+$/g, ""))
    .filter(Boolean);
  const [lastName = "", firstName = "", middleName = ""] = words;
  let phone = phoneDigits.length >= 10 ? phoneDigits : "";
  if (phone.length === 11 && /^[78]/.test(phone)) phone = phone.slice(1);
  return {
    phone: phone.slice(0, 10),
    values: {
      ...EMPTY_CLIENT,
      lastName: lastName.slice(0, CLIENTS.nameMax),
      firstName: firstName.slice(0, CLIENTS.nameMax),
      middleName: middleName.slice(0, CLIENTS.nameMax),
    },
  };
}
