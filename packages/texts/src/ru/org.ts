// Тексты: регистрация магазина.

import { plural } from "../format";
import { common } from "./common";

/** «120 символов», «21 символа» — после «до», «длиннее». */
const charsGenitive = (n: number) => `${n} ${plural(n, "символа", "символов", "символов")}`;

export const org = {
  register: {
    title: "Регистрация магазина",
    lead: "Мы проверим магазин — обычно это звонок владельцу. Настраивать его можно сразу.",
    kindLegend: "Кто вы",
    kindHint: {
      store: "Продаёте свой товар в рассрочку",
      installment_company: "Покупаете товар под клиента и продаёте ему",
    },
    nameHint: "Так магазин увидят клиенты",
    ownerName: "Ваше имя",
    ownerNameHint: "Так вас увидят сотрудники, касса и журнал договора: «Руслан К.»",
    optional: common.optional,
    submitting: "Регистрируем",
    submit: "Зарегистрировать",
  },
  /** WhatsApp магазина для покупателей (D-101) — пункт меню у имени, только владельцу. */
  whatsapp: {
    menu: "WhatsApp магазина",
    label: "Номер WhatsApp",
  },
  validation: {
    hiddenChars: "Есть служебные символы — наберите заново, без копирования",
    nameRequired: "Введите название магазина",
    /** «Название — хотя бы 2 буквы» */
    nameMin: (n: number) => `Название — хотя бы ${n} ${plural(n, "буква", "буквы", "букв")}`,
    /** «Не длиннее 120 символов» */
    maxChars: (n: number) => `Не длиннее ${charsGenitive(n)}`,
    /** «Название — от 2 до 120 символов» */
    nameRange: (min: number, max: number) => `Название — от ${min} до ${charsGenitive(max)}`,
    inn: "ИНН — 10 цифр у организации или 12 у ИП",
  },
} as const;
