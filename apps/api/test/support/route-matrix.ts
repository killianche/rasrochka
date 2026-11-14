// Матрица изоляции: каждый маршрут OpenAPI — одна строка (разбор
// 2026-11-04-client-app-and-isolation, угол 1). Строка говорит, КТО зовёт
// маршрут (guard) и какие чужие объекты подставить в путь и тело. Что должно
// получиться у каждой роли магазина и каждого статуса — не здесь: это выводит
// тест из @rasrochka/rules (canOrg + ORG_ACTION_NEEDS + orgCan) и действия
// маршрута (config.action). Новый маршрут без строки валит тест
// isolation-matrix.test.ts — как таблица без политики валит rls-coverage.

/** Кто вправе звать маршрут. */
export type Guard =
  /** Без входа: вход по коду, здоровье. */
  | "public"
  /** Без входа, право — подпись или одноразовый токен в ссылке. */
  | "signed"
  /** Любой вошедший — только о себе (профиль, выбор своего магазина). */
  | "session"
  /** Сотрудник магазина: действие — config.action маршрута, ожидание — из rules. */
  | "org"
  /** Админ платформы после второго шага: действие — config.action. */
  | "platform"
  /** Покупатель (приложение покупателя): только своё. */
  | "client";

/** Чужие объекты: магазина A (seedBase + seedEveryTable) или чужого покупателя. */
export type Foreign =
  | "orgA"
  | "contractA"
  | "draftA"
  | "personA"
  | "productA"
  | "tariffA"
  | "paymentA"
  | "fileA"
  | "importA"
  | "documentA"
  | "clientDocA"
  | "rejectionA"
  | "staffUserA"
  | "inviteA"
  | "requestA"
  | "lookupA"
  | "onlinePaymentA";

/** Свои объекты магазина B — для проверки «свой в пути, чужой в теле». */
export type Own = "draftB" | "productB" | "tariffB" | "photoB";

export interface RouteRow {
  guard: Guard;
  /** Параметры пути → чужой объект (проверка «чужое не видно и не пишется»). */
  params?: Record<string, Foreign>;
  /**
   * Тело, с которым обработчик дойдёт до проверки, чей объект. Строка вида
   * "@contractA" — подставить id чужого объекта.
   */
  body?: unknown;
  /**
   * Свой объект в пути и чужой — во втором параметре или в теле (ревью
   * безопасности угла 1, п. 2): обработчик обязан проверить каждый id.
   */
  own?: { params: Record<string, Own | Foreign>; body?: unknown };
  /** Запрос с чужими id в фильтрах (списки): ответ без чужих данных. */
  query?: Record<string, string>;
  /**
   * Что маршрут показывает чужому магазину (или чужому покупателю — витрина)
   * сознательно (по решению): эти строки из MARKERS в его ответе — не утечка.
   * «@productA» — id чужого объекта. С причиной в note.
   */
  shows?: string[];
  /** Маршрут покупателя без подтверждения личности (D-079): сам вход в проверку. */
  beforeIdentity?: true;
  /** Почему маршрут без входа безопасен; заметка к ревью. */
  note?: string;
}

/** Почти пустая PNG 1×1 — проходит проверку «это картинка». */
export const PNG_1PX =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

/** 5-е число следующего месяца: первый платёж в пределах 60 дней (04 §5). */
const nextFifth = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 5))
    .toISOString()
    .slice(0, 10);
};

const draftBody = {
  personId: "@personA",
  tariffId: "@tariffA",
  items: [{ productId: null, name: "Товар Б", qty: 1, unitPriceKop: 4_599_000 }],
  termMonths: 6,
  downKop: 1_000_000,
  firstDueDate: nextFifth(),
};

const tariffBody = {
  name: "Тариф Б",
  description: null,
  terms: [6],
  markup: { mode: "per_month", perMonthBp: 300 },
  markupBase: "financed",
  minMarkupKop: 0,
  priceMinKop: 100_000,
  priceMaxKop: 100_000_000,
  downMinBp: 2_000,
  downMaxBp: 8_000,
  allowZeroDown: false,
  paymentRoundKop: 100,
  equalPayments: false,
  graceDays: 0,
  allocationOrder: "fifo",
  guarantorsRequired: 0,
  isActive: true,
  appliesTo: "all",
};

const productBody = {
  title: "Товар Б",
  priceKop: 100_000,
  sku: null,
  barcode: null,
  description: null,
  stockStatus: "in_stock",
  status: "active",
  installmentEnabled: true,
};

export const ROUTE_MATRIX: Record<string, RouteRow> = {
  // ------------------------------------------------------------ без входа
  "GET /v1/health": { guard: "public" },
  "POST /v1/auth/otp/start": { guard: "public", note: "лимиты частоты по номеру и адресу" },
  "POST /v1/auth/otp/verify": { guard: "public" },
  "POST /v1/auth/refresh": { guard: "public", note: "право — refresh-токен" },
  "POST /v1/auth/logout": { guard: "public", note: "чужой refresh — молча ничего" },
  "GET /v1/files/{id}": {
    guard: "signed",
    params: { id: "fileA" },
    note: "подпись HMAC на id и срок; без подписи — 404",
  },
  "GET /v1/contract-documents/{docId}": {
    guard: "signed",
    params: { docId: "documentA" },
    note: "подпись на id документа, 5 минут",
  },
  "GET /v1/payoff-certificates/{code}": {
    guard: "public",
    note: "проверка справки «Долга нет»: код 80 бит; в ответе — магазин, номер и даты, без имени и сумм",
  },
  "GET /v1/photo-link": { guard: "signed", note: "одноразовый токен QR в заголовке" },
  "POST /v1/photo-link/photos": { guard: "signed", note: "одноразовый токен QR в заголовке" },
  "POST /v1/auth/demo-login": {
    guard: "public",
    note: "только демо: DEMO_LOGIN=1, в production сервер не стартует",
  },

  // ------------------------------------------------------------ любой вошедший — о себе
  "GET /v1/me": { guard: "session" },
  // Правила и политика (цикл 9): любой вошедший — о себе.
  "GET /v1/me/legal": { guard: "session" },
  "POST /v1/me/legal": { guard: "session" },
  "POST /v1/me/devices": { guard: "session" },
  "GET /v1/me/notification-prefs": { guard: "session" },
  "PUT /v1/me/notification-prefs/{code}": { guard: "session", body: { enabled: true } },
  "POST /v1/me/notifications/opened": { guard: "client" },
  "POST /v1/orgs": { guard: "session", note: "регистрация своего магазина" },
  // WhatsApp магазина (D-101): только свой магазин (app_org), владелец.
  "GET /v1/org/contacts": { guard: "org" },
  "PUT /v1/org/contacts/whatsapp": { guard: "org", body: { whatsapp: "+79280009998" } },
  // Город магазина (D-125): только свой магазин (app_org), владелец.
  "PUT /v1/org/contacts/city": { guard: "org", body: { cityId: 2 } },
  // SMS-напоминания магазина (E1.7, D-134): только свой магазин, владелец.
  "GET /v1/org/reminder-sms": { guard: "org" },
  // Онлайн-оплата (D-135): настройка своего магазина, только владелец.
  "GET /v1/org/online-pay": { guard: "org" },
  "PUT /v1/org/online-pay": { guard: "org", body: { provider: "fake", shopId: "demo" } },
  "DELETE /v1/org/online-pay": { guard: "org" },
  // Покупатель платит только свой договор и видит только свою попытку.
  "POST /v1/me/contracts/{id}/online-payments": {
    guard: "client",
    params: { id: "contractA" },
    body: { amountKop: 10000 },
  },
  "GET /v1/me/online-payments/{id}": { guard: "client", params: { id: "onlinePaymentA" } },
  "POST /v1/webhooks/payments/{provider}": {
    guard: "public",
    note: "уведомление провайдера: ЮKassa — только с её адресов, статус и сумма — повторным запросом в ЮKassa ключом магазина; чужой id — ok: false",
  },
  "PUT /v1/org/reminder-sms": { guard: "org", body: { enabled: false } },
  // Логотип магазина (E3.1, D-128): только свой магазин (app_org), владелец.
  "GET /v1/org/showcase": { guard: "org" },
  "PUT /v1/org/showcase/logo": { guard: "org", body: { image: "iVBORw0KGgo=" } },
  "DELETE /v1/org/showcase/logo": { guard: "org" },
  "POST /v1/auth/switch-org": { guard: "session", body: { orgId: "@orgA" } },
  "POST /v1/auth/second-step": { guard: "session", note: "только у кого выпущен TOTP" },
  "GET /v1/auth/second-step/demo-code": {
    guard: "session",
    note: "только демо: TOTP_DEMO_ON_SCREEN=1",
  },

  // ------------------------------------------------------------ покупатель (E1.6)
  // Удаление аккаунта (1.22, D-089): без подтверждённой личности тоже — аккаунт свой.
  "GET /v1/me/deletion": { guard: "client", beforeIdentity: true },
  "POST /v1/me/deletion/code": { guard: "client", beforeIdentity: true },
  "DELETE /v1/me": { guard: "client", beforeIdentity: true },
  "GET /v1/me/identity": { guard: "client", beforeIdentity: true },
  "POST /v1/me/identity": { guard: "client", beforeIdentity: true },
  "GET /v1/me/contracts": { guard: "client" },
  // Запросы истории (0061, D-116): только свои; чужой запрос — 404, как нет.
  "GET /v1/me/lookups": { guard: "client" },
  "POST /v1/me/lookups/{id}/approve": { guard: "client", params: { id: "lookupA" } },
  "POST /v1/me/lookups/{id}/deny": { guard: "client", params: { id: "lookupA" } },
  "POST /v1/me/lookups/{id}/revoke": { guard: "client", params: { id: "lookupA" } },
  "POST /v1/me/lookups/{id}/reopen": { guard: "client", params: { id: "lookupA" } },
  // Поручитель (0064, D-120): только своё приглашение; чужой договор, договор
  // покупателя и запись «на бумаге» — 404, как нет.
  "GET /v1/me/guarantees": { guard: "client" },
  "GET /v1/me/guarantees/{contractId}": { guard: "client", params: { contractId: "contractA" } },
  "POST /v1/me/guarantees/{contractId}/confirm": {
    guard: "client",
    params: { contractId: "contractA" },
    body: { documentSha256: "0".repeat(64) },
  },
  "POST /v1/me/guarantees/{contractId}/decline": {
    guard: "client",
    params: { contractId: "contractA" },
  },
  // QR клиента (0067, D-123): свой код; чужой id — 404, как нет.
  "POST /v1/me/qr": { guard: "client" },
  "GET /v1/me/qr/{id}": { guard: "client", params: { id: "lookupA" } },
  "GET /v1/me/contracts/{id}": { guard: "client", params: { id: "contractA" } },
  "GET /v1/me/contracts/{id}/documents/{docId}": {
    guard: "client",
    params: { id: "contractA", docId: "documentA" },
  },
  "GET /v1/me/payments": { guard: "client" },
  // «Как вы платите» (цикл 10): только своя буква.
  "GET /v1/me/marks": { guard: "client" },
  // E1.6г, D-081: подтвердить договор и «Это не я» — только свой (покупатель).
  "POST /v1/me/contracts/{id}/confirm": {
    guard: "client",
    params: { id: "contractA" },
    body: { documentSha256: "0".repeat(64) },
  },
  "POST /v1/me/contracts/{id}/payoff-certificate": { guard: "client", params: { id: "contractA" } },
  // Витрина площадки (фаза 3, 0050): товары всех работающих магазинов видны
  // любому покупателю — и без подтверждённой личности (витрина не о нём).
  "GET /v1/buyer/catalog": {
    guard: "client",
    beforeIdentity: true,
    shows: ["Смартфон", "Электроника Назрань", "@productA", "@fileA", "@orgA"],
    note: "витрина: название, цена, малые фото (подписанные ссылки), магазин (id и название) — публичны",
  },
  // Итерация 2 (0053): счётчики ленты и витрина магазина — тоже общие.
  "GET /v1/buyer/catalog/facets": {
    guard: "client",
    beforeIdentity: true,
    shows: ["Электроника Назрань", "@orgA"],
    note: "счётчики витрины: сколько найдено, цены, магазины (id, название, число товаров)",
  },
  // Дерево разделов (0055, D-110): общее для всех, данных магазинов в нём нет.
  "GET /v1/buyer/catalog/categories": {
    guard: "client",
    beforeIdentity: true,
    // «Смартфон» — метка товара магазина A и часть названия раздела «Смартфоны и гаджеты».
    shows: ["Смартфон"],
    note: "дерево разделов витрины: id, родитель, название, иконка — общие для площадки",
  },
  "GET /v1/buyer/catalog/stores/{id}": {
    guard: "client",
    beforeIdentity: true,
    note: "витрина магазина по id: публичный профиль работающего магазина; служебных полей нет",
  },
  "GET /v1/buyer/catalog/{id}": {
    guard: "client",
    beforeIdentity: true,
    note: "товар витрины по id; чужой магазин здесь — не чужой: витрина общая; служебных полей нет",
  },
  // Избранное (0059, D-113): сердечко — на товар витрины, список — свой вход.
  "GET /v1/buyer/favorites": { guard: "client", beforeIdentity: true },
  "PUT /v1/buyer/favorites/{id}": {
    guard: "client",
    beforeIdentity: true,
    body: { favorite: true },
    note: "товар витрины по id (витрина общая, как GET /v1/buyer/catalog/{id}); запись — своё избранное входа",
  },
  // Заявка в магазин (0056, D-105): подать можно и без подтверждённой личности
  // (как витрина); список — только свои заявки входа (user_id).
  "POST /v1/buyer/requests": {
    guard: "client",
    beforeIdentity: true,
    note: "товар или магазин — в теле (витрина общая); запись — своя заявка покупателя; без ключа и тела — 400",
  },
  "GET /v1/buyer/requests": { guard: "client", beforeIdentity: true },
  // Действия со своей заявкой (0057, D-108, D-109): чужая — 404, как нет.
  "PUT /v1/buyer/requests/{id}/archived": {
    guard: "client",
    beforeIdentity: true,
    params: { id: "requestA" },
    body: { archived: true },
  },
  "POST /v1/buyer/requests/{id}/cancel": {
    guard: "client",
    beforeIdentity: true,
    params: { id: "requestA" },
    body: { reason: null },
  },
  "DELETE /v1/buyer/requests/{id}": {
    guard: "client",
    beforeIdentity: true,
    params: { id: "requestA" },
  },
  "POST /v1/me/contracts/{id}/dispute": {
    guard: "client",
    params: { id: "contractA" },
    body: { reason: "not_me", comment: null },
  },
  // «Напомнить со своего телефона» (E1.11): только свой договор.
  "GET /v1/org/contracts/{id}/reminder": { guard: "org", params: { id: "contractA" } },
  "POST /v1/org/contracts/{id}/reminder": {
    guard: "org",
    params: { id: "contractA" },
    body: { channel: "sms" },
  },
  // Отметка просрочки (E1.10): только свой договор.
  "POST /v1/org/contracts/{id}/delinquency": {
    guard: "org",
    params: { id: "contractA" },
    body: { status: "hardship", reason: "Проверка изоляции" },
  },

  // ------------------------------------------------------------ сотрудники (E1.8)
  // Заявки покупателей (0056, D-107): только своего магазина.
  "GET /v1/org/requests": { guard: "org" },
  "GET /v1/org/requests/summary": { guard: "org" },
  "GET /v1/org/requests/{id}": { guard: "org", params: { id: "requestA" } },
  // Статус заявки (0068, D-124): только своей; чужая — 404, как нет.
  "PUT /v1/org/requests/{id}/status": {
    guard: "org",
    params: { id: "requestA" },
    body: { status: "contacted", reason: null },
  },
  "GET /v1/org/staff": { guard: "org" },
  "POST /v1/org/staff/invites": { guard: "org", body: { phone: "+79280007777", role: "cashier" } },
  "DELETE /v1/org/staff/invites/{id}": { guard: "org", params: { id: "inviteA" } },
  "PUT /v1/org/staff/{userId}/role": {
    guard: "org",
    params: { userId: "staffUserA" },
    body: { role: "viewer" },
  },
  "POST /v1/org/staff/{userId}/disable": { guard: "org", params: { userId: "staffUserA" } },
  // Приглашения себе: кабинет без магазина; чужое приглашение (другой номер) — 404.
  "GET /v1/me/invites": { guard: "session" },
  "POST /v1/me/invites/{id}/accept": { guard: "session", params: { id: "inviteA" } },
  "POST /v1/me/invites/{id}/decline": { guard: "session", params: { id: "inviteA" } },

  // ------------------------------------------------------------ админка
  "GET /v1/admin/overview": { guard: "platform" },
  "GET /v1/admin/orgs": { guard: "platform" },
  "GET /v1/admin/orgs/{id}": { guard: "platform" },
  "POST /v1/admin/orgs/{id}/review": { guard: "platform" },
  "GET /v1/admin/audit": { guard: "platform" },
  // Журнал отправок и праздники (E1.7, D-134): только админка платформы.
  "GET /v1/admin/notifications": { guard: "platform" },
  "GET /v1/admin/notifications/sms-usage": { guard: "platform" },
  "GET /v1/admin/holidays": { guard: "platform" },
  "POST /v1/admin/holidays": { guard: "platform", body: { day: "2031-01-01", name: "Проверка" } },
  "DELETE /v1/admin/holidays/{day}": { guard: "platform" },
  // Проверка витрины (E3.3, D-129): только админка платформы.
  "GET /v1/admin/moderation": { guard: "platform" },
  "POST /v1/admin/moderation/products/{id}": { guard: "platform" },
  "POST /v1/admin/moderation/logos/{id}": { guard: "platform" },
  "POST /v1/admin/orgs/{id}/showcase": { guard: "platform" },
  // «Люди» (03 1.20, цикл 8): только админка платформы со вторым шагом.
  "GET /v1/admin/people": { guard: "platform", query: { q: "Евлоева" } },
  "GET /v1/admin/people/{id}": { guard: "platform" },

  // ------------------------------------------------------------ магазин: люди и клиенты
  "POST /v1/org/persons/lookup": {
    guard: "org",
    body: { phone: "+79280000003" },
    shows: ["Murad"],
    note: "D-072: «есть ли человек» — имя и первая буква фамилии, лимит в сутки, аудит",
  },
  "GET /v1/org/clients": { guard: "org", query: { q: "Albakov" } },
  "POST /v1/org/clients": { guard: "org" },
  "POST /v1/org/clients/link": {
    guard: "org",
    body: {
      phone: "+79280000003",
      lastName: "Albakov",
      passport: { series: "2600", number: "000001" },
    },
  },
  "POST /v1/org/clients/qr": { guard: "org", body: { code: `rq1.${"A".repeat(43)}` } },
  "GET /v1/org/clients/{personId}": { guard: "org", params: { personId: "personA" } },
  "PATCH /v1/org/clients/{personId}": {
    guard: "org",
    params: { personId: "personA" },
    body: { note: "чужая заметка" },
  },
  "POST /v1/org/clients/{personId}/passport": { guard: "org", params: { personId: "personA" } },
  // История с согласия (0061, D-116): только свой клиент; чужой — 404, как нет.
  "GET /v1/org/clients/{personId}/history": { guard: "org", params: { personId: "personA" } },
  "POST /v1/org/clients/{personId}/history": { guard: "org", params: { personId: "personA" } },
  "GET /v1/org/clients/{personId}/history/summary": {
    guard: "org",
    params: { personId: "personA" },
  },
  // WhatsApp клиента (D-101): только свой клиент.
  "PUT /v1/org/clients/{personId}/whatsapp": {
    guard: "org",
    params: { personId: "personA" },
    body: { whatsapp: "+79280009999" },
  },
  // «Не оформлять» (цикл 10, D-091): только свой клиент.
  "PUT /v1/org/clients/{personId}/stop": {
    guard: "org",
    params: { personId: "personA" },
    body: { reason: "other", comment: "чужая отметка" },
  },
  "DELETE /v1/org/clients/{personId}/stop": { guard: "org", params: { personId: "personA" } },
  // Фото документов клиента (E1.3б, D-049): только свой клиент и свой снимок.
  "GET /v1/org/clients/{personId}/documents": { guard: "org", params: { personId: "personA" } },
  "POST /v1/org/clients/{personId}/documents": {
    guard: "org",
    params: { personId: "personA" },
    body: { image: PNG_1PX },
  },
  "POST /v1/org/clients/{personId}/documents/{documentId}/view": {
    guard: "org",
    params: { personId: "personA", documentId: "clientDocA" },
  },
  "DELETE /v1/org/clients/{personId}/documents/{documentId}": {
    guard: "org",
    params: { personId: "personA", documentId: "clientDocA" },
  },

  // ------------------------------------------------------------ магазин: условия рассрочки
  "GET /v1/org/tariffs": { guard: "org" },
  "POST /v1/org/tariffs": { guard: "org" },
  "GET /v1/org/tariffs/{id}": { guard: "org", params: { id: "tariffA" } },
  "PUT /v1/org/tariffs/{id}": { guard: "org", params: { id: "tariffA" }, body: tariffBody },
  "GET /v1/org/tariffs/{id}/products": { guard: "org", params: { id: "tariffA" } },
  "PUT /v1/org/tariffs/{id}/products": {
    guard: "org",
    params: { id: "tariffA" },
    body: { productIds: ["@productA"] },
    own: { params: { id: "tariffB" }, body: { productIds: ["@productA"] } },
  },
  "POST /v1/org/tariffs/{id}/quote": {
    guard: "org",
    params: { id: "tariffA" },
    body: { priceKop: 4_599_000 },
  },

  // ------------------------------------------------------------ магазин: договоры
  "GET /v1/org/contracts": { guard: "org", query: { personId: "@personA", q: "А-000001" } },
  "POST /v1/org/contracts": { guard: "org", body: draftBody },
  "GET /v1/org/contracts/{id}": { guard: "org", params: { id: "contractA" } },
  "PUT /v1/org/contracts/{id}": {
    guard: "org",
    params: { id: "draftA" },
    body: draftBody,
    own: { params: { id: "draftB" }, body: draftBody },
  },
  "PUT /v1/org/contracts/{id}/guarantors/{personId}": {
    guard: "org",
    params: { id: "draftA", personId: "personA" },
    body: { relation: null },
    own: { params: { id: "draftB", personId: "personA" }, body: { relation: null } },
  },
  "DELETE /v1/org/contracts/{id}/guarantors/{personId}": {
    guard: "org",
    params: { id: "draftA", personId: "personA" },
  },
  "POST /v1/org/contracts/{id}/goods-inspected": { guard: "org", params: { id: "draftA" } },
  "POST /v1/org/contracts/{id}/sign/start": { guard: "org", params: { id: "draftA" } },
  "POST /v1/org/contracts/{id}/confirm/start": { guard: "org", params: { id: "draftA" } },
  "POST /v1/org/contracts/{id}/confirm/verify": {
    guard: "org",
    params: { id: "draftA" },
    body: { otpId: "@random", code: "1234" },
  },
  "POST /v1/org/contracts/{id}/sign/paper": {
    guard: "org",
    params: { id: "draftA" },
    body: { image: PNG_1PX },
  },
  "POST /v1/org/contracts/{id}/activate": {
    guard: "org",
    params: { id: "draftA" },
    body: { downPaymentMethod: "cash" },
  },
  "POST /v1/org/contracts/{id}/cancel": {
    guard: "org",
    params: { id: "contractA" },
    body: { reason: "чужой" },
  },
  "GET /v1/org/contracts/{id}/documents/{docId}": {
    guard: "org",
    params: { id: "contractA", docId: "documentA" },
  },
  "POST /v1/org/contracts/{id}/payoff-certificate": { guard: "org", params: { id: "contractA" } },

  // ------------------------------------------------------------ магазин: операции (E1.9)
  "POST /v1/org/contracts/{id}/operations/preview": {
    guard: "org",
    params: { id: "contractA" },
    body: { kind: "forgive", amountKop: 100_000, reason: "goodwill" },
  },
  "POST /v1/org/contracts/{id}/early-payoff": {
    guard: "org",
    params: { id: "contractA" },
    body: { kind: "early_payoff", method: "cash", expectedRemainingKop: 0 },
  },
  "POST /v1/org/contracts/{id}/forgive": {
    guard: "org",
    params: { id: "contractA" },
    body: { kind: "forgive", amountKop: 100_000, reason: "goodwill", expectedRemainingKop: 0 },
  },
  "POST /v1/org/contracts/{id}/return": {
    guard: "org",
    params: { id: "contractA" },
    body: { kind: "return_full", reason: "defect", expectedRemainingKop: 0 },
  },

  // ------------------------------------------------------------ магазин: деньги
  "GET /v1/org/contracts/{id}/payments": { guard: "org", params: { id: "contractA" } },
  "POST /v1/org/contracts/{id}/payments": {
    guard: "org",
    params: { id: "contractA" },
    body: { amountKop: 100_000, method: "cash" },
  },
  "POST /v1/org/payments/{paymentId}/reverse": {
    guard: "org",
    params: { paymentId: "paymentA" },
    body: { reason: "duplicate" },
  },
  "GET /v1/org/members": { guard: "org" },
  // «Проверьте» (D-092): похожий приём и приём без сети, который сервер не принял.
  "POST /v1/org/payments/{paymentId}/similar": {
    guard: "org",
    params: { paymentId: "paymentA" },
    body: { note: "проверил" },
  },
  "POST /v1/org/payment-rejections/{id}/resolve": {
    guard: "org",
    params: { id: "rejectionA" },
    body: { note: "проверил" },
  },
  "GET /v1/org/today": { guard: "org" },
  // Поток: в тесте матрицы живёт доли секунды (startApp live.streamMaxSec).
  "GET /v1/org/events": { guard: "org" },
  "GET /v1/org/collections": { guard: "org" },
  "GET /v1/org/collections/rows": { guard: "org", query: { from: "@today", to: "@today" } },
  "GET /v1/org/cash": { guard: "org" },
  "GET /v1/org/cash/export": { guard: "org", query: { month: "@month" } },
  "GET /v1/org/reports": { guard: "org" },

  // ------------------------------------------------------------ магазин: товары и фото
  "GET /v1/org/products": { guard: "org", query: { q: "Смартфон" } },
  // Разделы витрины для карточки товара (D-110): общий справочник площадки.
  "GET /v1/categories": {
    guard: "org",
    shows: ["Смартфон"],
    note: "справочник разделов площадки; «Смартфон» — из названия раздела, а не товар магазина A",
  },
  "POST /v1/org/products": { guard: "org" },
  "GET /v1/org/products/{id}": { guard: "org", params: { id: "productA" } },
  "PUT /v1/org/products/{id}": { guard: "org", params: { id: "productA" }, body: productBody },
  "POST /v1/org/products/{id}/archive": { guard: "org", params: { id: "productA" } },
  "POST /v1/org/products/{id}/restore": { guard: "org", params: { id: "productA" } },
  "POST /v1/org/products/bulk": {
    guard: "org",
    body: { ids: ["@productA"], action: { kind: "archive" } },
  },
  "POST /v1/org/products/{id}/photos": {
    guard: "org",
    params: { id: "productA" },
    body: { image: PNG_1PX, thumb: PNG_1PX },
  },
  "DELETE /v1/org/products/{id}/photos/{fileId}": {
    guard: "org",
    params: { id: "productA", fileId: "fileA" },
    own: { params: { id: "productB", fileId: "fileA" } },
  },
  "PUT /v1/org/products/{id}/photos/order": {
    guard: "org",
    params: { id: "productA" },
    body: { fileIds: ["@fileA"] },
    own: { params: { id: "productB" }, body: { fileIds: ["@fileA", "@photoB"] } },
  },
  "POST /v1/org/products/{id}/photo-link": { guard: "org", params: { id: "productA" } },
  "DELETE /v1/org/products/{id}/photo-link": { guard: "org", params: { id: "productA" } },
  "GET /v1/org/products/template": { guard: "org" },
  "GET /v1/org/products/export": { guard: "org" },
  "POST /v1/org/products/lookup": { guard: "org", body: { skus: ["SKU-A"] } },

  // ------------------------------------------------------------ магазин: загрузка Excel
  "GET /v1/org/imports": { guard: "org" },
  "POST /v1/org/imports": { guard: "org" },
  "GET /v1/org/imports/{id}": { guard: "org", params: { id: "importA" } },
  "PUT /v1/org/imports/{id}/mapping": {
    guard: "org",
    params: { id: "importA" },
    body: { columns: [{ index: 0, field: "title" }] },
  },
  "POST /v1/org/imports/{id}/apply": { guard: "org", params: { id: "importA" }, body: {} },
  "POST /v1/org/imports/{id}/undo": { guard: "org", params: { id: "importA" } },
  "GET /v1/org/imports/{id}/errors": { guard: "org", params: { id: "importA" } },

  // ------------------------------------------------------------ магазин: перенос из тетради (E2.5)
  "GET /v1/org/client-imports": { guard: "org" },
  "GET /v1/org/client-imports/template": { guard: "org" },
  "POST /v1/org/client-imports/check": {
    guard: "org",
    body: { fileName: "x.csv", contentBase64: "" },
  },
  "POST /v1/org/client-imports": {
    guard: "org",
    body: { fileName: "x.csv", contentBase64: "", columns: [] },
  },
};
