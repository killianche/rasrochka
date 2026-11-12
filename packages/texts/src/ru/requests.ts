// Заявка в магазин (витрина «итог», этап 2; D-105, D-107, D-111): карточка
// товара, экран заявки, «Заявка отправлена», «Мои заявки» в приложении
// покупателя и «Заявки» в кабинете магазина. Статусов покупателю нет —
// магазин звонит или пишет в WhatsApp сам.
import { count } from "../format";

export const requests = {
  /** Ошибки API (t.requests.api.*). */
  api: {
    notFound: "Товар больше не продаётся в рассрочку",
    requestNotFound: "Заявки нет",
    already: "Заявка на этот товар уже у магазина — он свяжется с вами",
    tooMany: (n: number) =>
      `За сутки можно отправить не больше ${count(n, "заявки", "заявок", "заявок")}`,
    keyOther: "Этот ключ повтора уже у другой заявки",
    phoneInvalid: "Нужен мобильный номер России: +7 9XX XXX-XX-XX",
    termInvalid: "Такого срока у магазина нет",
    downInvalid: "Взнос должен быть меньше цены товара",
    cancelled: "Покупатель отменил заявку — отмечать её не нужно",
    idempotencyRequired: "Нужен заголовок Idempotency-Key (UUID)",
  },

  /** Карточка товара покупателя (cat-x-product). */
  product: {
    /** «от 5 249 ₽/мес»: «от» мелко, сумма крупно. */
    from: "от",
    perMonth: "/мес",
    /** «62 990 ₽ · можно без взноса» */
    zeroDown: "можно без взноса",
    terms: "Сроки у этого магазина",
    exactLater: "Точный платёж магазин назовёт, когда рассмотрит заявку",
    apply: "Подать заявку",
  },

  /** Экран заявки (cat-x-apply). */
  apply: {
    title: "Заявка в магазин",
    back: "Назад",
    term: "Удобный срок",
    /** Чип срока: «12 мес» */
    termChip: (months: number) => `${months} мес`,
    termLabel: (months: number) => `На ${count(months, "месяц", "месяца", "месяцев")}`,
    down: "Первый взнос",
    downNone: "Без взноса",
    downPart: "Внесу часть",
    downAmount: "Сколько готовы внести, ₽",
    downAmountHint: "Можно не указывать",
    downTooBig: "Взнос должен быть меньше цены товара",
    phone: "Телефон для связи",
    phoneInvalid: "Нужен мобильный номер: +7 9XX XXX-XX-XX",
    comment: "Комментарий, если нужно",
    commentPlaceholder: "Например: удобно звонить после 18:00",
    note: "Магазин позвонит или напишет в WhatsApp",
    send: "Отправить заявку",
    sending: "Отправляем…",
  },

  /** «Заявка отправлена» (cat-x-sent): без статуса «ждём ответа» (D-107). */
  sent: {
    title: "Заявка отправлена",
    text: (store: string) =>
      `${store} свяжется с вами. Можно не ждать — напишите или позвоните сами.`,
    close: "Закрыть",
    product: "Товар",
    term: "Удобный срок",
    mine: "Мои заявки",
  },

  /** Удобный срок и взнос одной строкой: «12 мес · без взноса». */
  wish: {
    term: (months: number) => `${months} мес`,
    noTerm: "срок обсудим",
    none: "без взноса",
    part: "внесу часть",
    partAmount: (amount: string) => `внесу ${amount}`,
    join: (term: string, down: string) => `${term} · ${down}`,
  },

  /** «Мои заявки» покупателя (до этапа 3 — экран из «Профиля»). */
  mine: {
    title: "Мои заявки",
    entry: "Мои заявки",
    back: "Профиль",
    emptyTitle: "Заявок пока нет",
    emptyText: "Подайте заявку из карточки товара — магазин позвонит или напишет в WhatsApp.",
    /** «Электроника Назрань · 12 ноября» */
    meta: (store: string, date: string) => `${store} · ${date}`,
    cancelled: "отменена",
    archived: "в архиве",
    call: "Позвонить",
    callLabel: (store: string) => `Позвонить в магазин ${store}`,
    whatsappLabel: (store: string) => `WhatsApp магазина ${store}`,
  },

  /** «Заявки» в кабинете магазина (D-107). */
  cabinet: {
    filterNew: "Необработанные",
    filterAll: "Все",
    filterLabel: "Какие заявки показать",
    emptyNewTitle: "Новых заявок нет",
    emptyNewText: "Все заявки обработаны. Новые появятся здесь сразу.",
    product: "Товар",
    buyer: "Покупатель",
    phone: "Телефон",
    wish: "Пожелание",
    comment: "Комментарий",
    date: "Когда",
    /** Покупатель не клиент магазина — имени нет, только номер. */
    noName: "Покупатель с витрины",
    phoneErased: "Номер удалён",
    call: (phone: string) => `Позвонить ${phone}`,
    whatsapp: "WhatsApp",
    whatsappLabel: (phone: string) => `Написать в WhatsApp ${phone}`,
    handle: "Обработана",
    handled: "Обработана",
    unhandle: "Снять отметку",
    handleLabel: (title: string) => `Отметить обработанной: ${title}`,
    unhandleLabel: (title: string) => `Снять отметку «обработана»: ${title}`,
    cancelled: "Отменена покупателем",
    /** Счётчик у пункта меню: «3 новые заявки» для диктора. */
    badge: (n: number) => count(n, "новая заявка", "новые заявки", "новых заявок"),
    handleError: "Не удалось сохранить отметку. Попробуйте ещё раз.",
    more: "Показать ещё",
  },
} as const;
