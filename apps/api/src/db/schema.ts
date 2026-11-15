// Схема Drizzle для таблиц, с которыми работает API. Источник истины — SQL-миграции
// (db/migrations, первая — docs/spec/schema.sql 1:1). Здесь — столбцы, типы,
// умолчания, первичные ключи и уникальность, чтобы запросы были типизированы.
// CHECK, внешние ключи, индексы, триггеры и политики RLS живут только в SQL:
// Drizzle их не создаёт и не меняет. Совпадение со столбцами и списками
// значений базы проверяет test/drizzle-schema.test.ts.
//
// Деньги — bigint в копейках, режим "bigint": в коде это BigInt, не number.
// Бизнес-даты — строки YYYY-MM-DD (mode "string"), без сдвига часовых поясов.
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  customType,
  date,
  doublePrecision,
  inet,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

/** tsvector — поисковый индекс названия и описания товара (вычисляется базой). */
const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

/** bytea — зашифрованные паспорт, TOTP и HMAC для поиска дублей. */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

const money = (name: string) => bigint(name, { mode: "bigint" });
// Умолчание 0 копеек — SQL-литералом: drizzle-kit не умеет сохранять BigInt в снимок.
const zeroKop = sql`0`;
const tstz = (name: string) => timestamp(name, { withTimezone: true });
const businessDate = (name: string) => date(name, { mode: "string" });
const createdAt = () => tstz("created_at").notNull().defaultNow();

type Json = Record<string, unknown>;
/** Строка характеристик товара (0053). */
export interface ProductAttribute {
  name: string;
  value: string;
}

// ---------------------------------------------------------------- вход

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  // У удалённого аккаунта номера нет (0036, D-089): тем же номером можно войти снова.
  phone: text("phone").unique("users_phone_key"),
  phoneVerifiedAt: tstz("phone_verified_at"),
  passwordHash: text("password_hash"),
  displayName: text("display_name"),
  platformRole: text("platform_role", { enum: ["superadmin", "moderator", "support", "finance"] }),
  totpSecretEnc: bytea("totp_secret_enc"),
  /** Шаг (30 с) последнего принятого кода TOTP: повтор кода не проходит. */
  totpLastStep: bigint("totp_last_step", { mode: "bigint" }),
  /** Когда выпущен текущий секрет TOTP (команда admin-totp). */
  totpIssuedAt: tstz("totp_issued_at"),
  status: text("status", { enum: ["active", "blocked", "deleted"] })
    .notNull()
    .default("active"),
  createdAt: createdAt(),
  lastLoginAt: tstz("last_login_at"),
  deletedAt: tstz("deleted_at"),
});

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  app: text("app", { enum: ["client", "business", "admin"] }).notNull(),
  refreshTokenHash: text("refresh_token_hash").notNull().unique("sessions_refresh_token_hash_key"),
  deviceId: uuid("device_id"),
  ip: inet("ip"),
  userAgent: text("user_agent"),
  createdAt: createdAt(),
  lastUsedAt: tstz("last_used_at").notNull().defaultNow(),
  expiresAt: tstz("expires_at").notNull(),
  revokedAt: tstz("revoked_at"),
  /** Второй шаг (TOTP) админа пройден в этой сессии. */
  totpVerifiedAt: tstz("totp_verified_at"),
  /** Личность подтверждена в этой сессии приложения покупателя (D-079, 0019). */
  identityVerifiedAt: tstz("identity_verified_at"),
  /**
   * Refresh, заменённый последней ротацией (SHA-256 секрета), и когда это было:
   * ответ с новым мог не дойти — старый принимается недолго (SESSION, D-078).
   */
  prevRefreshTokenHash: text("prev_refresh_token_hash"),
  rotatedAt: tstz("rotated_at"),
});

/** Попытки второго шага входа админа: лимит и журнал входа (0010). */
export const adminTotpAttempts = pgTable("admin_totp_attempts", {
  // bigserial в базе: тип bigint и умолчание из последовательности.
  id: bigint("id", { mode: "bigint" })
    .primaryKey()
    .default(sql`nextval('admin_totp_attempts_id_seq')`),
  userId: uuid("user_id").notNull(),
  sessionId: uuid("session_id").notNull(),
  ok: boolean("ok").notNull(),
  ip: inet("ip"),
  createdAt: createdAt(),
});

export const devices = pgTable(
  "devices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    app: text("app", { enum: ["client", "business"] }).notNull(),
    platform: text("platform", { enum: ["ios", "android", "web"] }).notNull(),
    pushProvider: text("push_provider", { enum: ["apns", "fcm", "rustore", "webpush"] }),
    pushToken: text("push_token"),
    appVersion: text("app_version"),
    osVersion: text("os_version"),
    lastSeenAt: tstz("last_seen_at").notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [unique("devices_push_provider_push_token_key").on(t.pushProvider, t.pushToken)],
);

export const otpCodes = pgTable("otp_codes", {
  id: uuid("id").primaryKey().defaultRandom(),
  phone: text("phone").notNull(),
  purpose: text("purpose", {
    enum: ["login", "contract_confirm", "lookup", "guarantor_confirm", "account_delete"],
  }).notNull(),
  codeHash: text("code_hash").notNull(),
  attempts: smallint("attempts").notNull().default(0),
  context: jsonb("context").$type<Json>().notNull().default({}),
  ip: inet("ip"),
  expiresAt: tstz("expires_at").notNull(),
  consumedAt: tstz("consumed_at"),
  createdAt: createdAt(),
});

// ---------------------------------------------------------------- люди (глобально)

export const persons = pgTable("persons", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").unique("persons_user_id_key"),
  lastName: text("last_name").notNull(),
  firstName: text("first_name").notNull(),
  middleName: text("middle_name"),
  birthDate: businessDate("birth_date"),
  passportEnc: bytea("passport_enc"),
  passportHash: bytea("passport_hash").unique("persons_passport_hash_key"),
  /** 4 последние цифры номера паспорта — для маскировки (0014, D-074). */
  passportTail: text("passport_tail"),
  registrationAddress: text("registration_address"),
  actualAddress: text("actual_address"),
  cityId: smallint("city_id"),
  status: text("status", { enum: ["active", "deceased", "merged"] })
    .notNull()
    .default("active"),
  mergedInto: uuid("merged_into"),
  createdByOrgId: uuid("created_by_org_id"),
  createdAt: createdAt(),
  updatedAt: tstz("updated_at").notNull().defaultNow(),
});

export const personPhones = pgTable(
  "person_phones",
  {
    personId: uuid("person_id").notNull(),
    phone: text("phone").notNull(),
    isPrimary: boolean("is_primary").notNull().default(false),
    verifiedAt: tstz("verified_at"),
    addedByOrgId: uuid("added_by_org_id"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ name: "person_phones_pkey", columns: [t.personId, t.phone] })],
);

// ---------------------------------------------------------------- магазины

export const orgs = pgTable("orgs", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: text("kind", { enum: ["store", "installment_company"] }).notNull(),
  name: text("name").notNull(),
  legalName: text("legal_name"),
  inn: text("inn"),
  cityId: smallint("city_id"),
  address: text("address"),
  phone: text("phone"),
  whatsapp: text("whatsapp"),
  logoFileId: uuid("logo_file_id"),
  slug: text("slug").unique("orgs_slug_key"),
  description: text("description"),
  lat: doublePrecision("lat"),
  lon: doublePrecision("lon"),
  hours: jsonb("hours").$type<Json>(),
  /** Флаг витрины магазина (D-130): товары видны покупателям; меняет админка. */
  isListed: boolean("is_listed").notNull().default(true),
  /** Проверенный магазин (D-129): новые товары видны до проверки площадки. */
  showcaseTrusted: boolean("showcase_trusted").notNull().default(false),
  /** Логотип на проверке площадки (D-129); показан — logoFileId. */
  logoPendingFileId: uuid("logo_pending_file_id"),
  /** Причина отказа в логотипе — её видит владелец. */
  logoNote: text("logo_note"),
  status: text("status", { enum: ["pending", "active", "suspended", "blocked", "rejected"] })
    .notNull()
    .default("pending"),
  verifiedAt: tstz("verified_at"),
  verifiedBy: uuid("verified_by"),
  settings: jsonb("settings").$type<Json>().notNull().default({}),
  shariaProfile: text("sharia_profile", { enum: ["shafii", "aaoifi", "dum_chr_2026"] })
    .notNull()
    .default("shafii"),
  shariaAdvisor: text("sharia_advisor"),
  shariaCertificate: jsonb("sharia_certificate").$type<Json>(),
  createdAt: createdAt(),
  /** Причина последнего решения админа (отказ, блокировка) — её видит владелец. */
  reviewNote: text("review_note"),
  reviewedAt: tstz("reviewed_at"),
  reviewedBy: uuid("reviewed_by"),
});

export const orgMembers = pgTable(
  "org_members",
  {
    orgId: uuid("org_id").notNull(),
    userId: uuid("user_id").notNull(),
    role: text("role", { enum: ["owner", "manager", "cashier", "viewer"] }).notNull(),
    branchId: uuid("branch_id"),
    status: text("status", { enum: ["invited", "active", "disabled"] })
      .notNull()
      .default("invited"),
    invitedBy: uuid("invited_by"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ name: "org_members_pkey", columns: [t.orgId, t.userId] })],
);

// ---------------------------------------------------------------- тарифы

/** Тариф магазина (04 §3, D-043): условия рассрочки. Суммы — копейки, доли — bp. */
export const tariffs = pgTable("tariffs", {
  id: uuid("id").primaryKey().defaultRandom(),
  orgId: uuid("org_id").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  isActive: boolean("is_active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
  priceMin: money("price_min").notNull(),
  priceMax: money("price_max").notNull(),
  terms: smallint("terms").array().notNull(),
  markupMode: text("markup_mode", {
    enum: ["table", "per_month", "linear", "price_ranges", "fixed"],
  }).notNull(),
  /** {"3": 1000, "6": 1800} — срок → bp за весь срок. */
  markupTable: jsonb("markup_table").$type<Record<string, number>>(),
  markupPerMonthBp: integer("markup_per_month_bp"),
  /** {"base_bp": 900, "per_month_bp": 300}. */
  markupLinear: jsonb("markup_linear").$type<{ base_bp: number; per_month_bp: number }>(),
  /** [{"from": 100, "to": 2000000, "amounts": {"3": 200000}}] — копейки. */
  markupRanges:
    jsonb("markup_ranges").$type<
      Array<{ from: number; to: number; amounts: Record<string, number> }>
    >(),
  minMarkup: money("min_markup").notNull().default(zeroKop),
  markupBase: text("markup_base", { enum: ["financed", "price"] })
    .notNull()
    .default("financed"),
  downMinBp: integer("down_min_bp").notNull(),
  downMaxBp: integer("down_max_bp").notNull(),
  allowZeroDown: boolean("allow_zero_down").notNull().default(false),
  paymentRound: money("payment_round").notNull().default(sql`5000`),
  equalPayments: boolean("equal_payments").notNull().default(false),
  graceDays: smallint("grace_days").notNull().default(3),
  guarantorsRequired: smallint("guarantors_required").notNull().default(0),
  guarantorRules: jsonb("guarantor_rules").$type<Json>().notNull().default({}),
  eligibility: jsonb("eligibility").$type<Json>().notNull().default({}),
  minAge: smallint("min_age"),
  maxAge: smallint("max_age"),
  requiredDocuments: jsonb("required_documents").$type<unknown[]>().notNull().default([]),
  maxActivePerClient: smallint("max_active_per_client"),
  allocationOrder: text("allocation_order", { enum: ["fifo", "from_end"] })
    .notNull()
    .default("fifo"),
  charityPenalty: jsonb("charity_penalty").$type<Json>(),
  createdAt: createdAt(),
  updatedAt: tstz("updated_at").notNull().defaultNow(),
  /** «Для всех товаров» или «для выбранных» (tariff_products, D-068). */
  appliesTo: text("applies_to", { enum: ["all", "selected"] })
    .notNull()
    .default("all"),
});

/** Товары особых условий: у них считаются только эти условия (D-068). */
export const tariffProducts = pgTable(
  "tariff_products",
  {
    tariffId: uuid("tariff_id").notNull(),
    productId: uuid("product_id").notNull(),
    orgId: uuid("org_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.tariffId, t.productId] })],
);

// ---------------------------------------------------------------- файлы и каталог

/** Файл в хранилище (фото товаров и др.); байты — в хранилище, здесь — учёт. */
export const files = pgTable(
  "files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bucket: text("bucket").notNull(),
    key: text("key").notNull(),
    mime: text("mime").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "bigint" }).notNull(),
    sha256: text("sha256").notNull(),
    visibility: text("visibility", { enum: ["private", "public"] }).notNull(),
    ownerUserId: uuid("owner_user_id"),
    orgId: uuid("org_id"),
    createdAt: createdAt(),
    deletedAt: tstz("deleted_at"),
    /** Откуда скачали фото (загрузка из Excel): по той же ссылке не качаем снова. */
    sourceUrl: text("source_url"),
  },
  (t) => [unique("files_bucket_key_key").on(t.bucket, t.key)],
);

/** Товар магазина (D-053, D-057, D-060, D-061). Цена — копейки. */
export const products = pgTable("products", {
  id: uuid("id").primaryKey().defaultRandom(),
  orgId: uuid("org_id").notNull(),
  /** Раздел витрины (дерево categories, 0055): подобран по названию или выбран магазином. */
  categoryId: integer("category_id"),
  /** true — раздел подбирает база по словам названия; false — выбрал магазин (0055). */
  categoryAuto: boolean("category_auto").notNull().default(true),
  title: text("title").notNull(),
  description: text("description"),
  price: money("price").notNull(),
  /** Жизнь товара в магазине; показ клиентам — listing. */
  status: text("status", { enum: ["active", "hidden"] })
    .notNull()
    .default("active"),
  stockStatus: text("stock_status", { enum: ["in_stock", "on_order", "out"] })
    .notNull()
    .default("in_stock"),
  installmentEnabled: boolean("installment_enabled").notNull().default(true),
  /** Характеристики: [{ name, value }], до PRODUCTS.attributesMax (0053). */
  attributes: jsonb("attributes").$type<ProductAttribute[]>().notNull().default([]),
  /** Вычисляет база (0000): название — вес A, описание — C. Не пишем. */
  search: tsvector("search").generatedAlwaysAs(
    sql`setweight(to_tsvector('russian', coalesce(title,'')), 'A') || setweight(to_tsvector('russian', coalesce(description,'')), 'C')`,
  ),
  createdAt: createdAt(),
  updatedAt: tstz("updated_at").notNull().defaultNow(),
  /** Артикул: пустой — присваивает база («Т-000001»). */
  sku: text("sku"),
  barcode: text("barcode"),
  archivedAt: tstz("archived_at"),
  listing: text("listing", { enum: ["off", "pending", "listed", "rejected"] })
    .notNull()
    .default("pending"),
  listingNote: text("listing_note"),
  createdBy: uuid("created_by"),
  source: text("source", { enum: ["manual", "contract", "import", "feed"] })
    .notNull()
    .default("manual"),
});

export const productPhotos = pgTable(
  "product_photos",
  {
    productId: uuid("product_id").notNull(),
    fileId: uuid("file_id").notNull(),
    sort: smallint("sort").notNull().default(0),
    /** Малое фото для списка (320 px). */
    thumbFileId: uuid("thumb_file_id"),
  },
  (t) => [primaryKey({ columns: [t.productId, t.fileId] })],
);

/** «Снять телефоном»: ссылка на 15 минут для одного товара; в базе — sha256 (D-059). */
export const photoLinks = pgTable("photo_links", {
  id: uuid("id").primaryKey().defaultRandom(),
  orgId: uuid("org_id").notNull(),
  productId: uuid("product_id").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  createdBy: uuid("created_by").notNull(),
  createdAt: createdAt(),
  expiresAt: tstz("expires_at").notNull(),
  revokedAt: tstz("revoked_at"),
  uploads: smallint("uploads").notNull().default(0),
});

// ---------------------------------------------------------------- загрузка из файла

/** Загрузка файла: товары (строки — import_rows) и перенос клиентов из тетради (0065). */
export const imports = pgTable("imports", {
  id: uuid("id").primaryKey().defaultRandom(),
  orgId: uuid("org_id").notNull(),
  /** Без файла — перенос клиентов (kind = 'contracts', 0065): в файле паспорта. */
  fileId: uuid("file_id"),
  status: text("status", {
    enum: ["uploaded", "mapped", "validating", "ready", "importing", "done", "failed"],
  })
    .notNull()
    .default("uploaded"),
  mapping: jsonb("mapping").$type<Json>(),
  stats: jsonb("stats").$type<Json>(),
  errors: jsonb("errors").$type<Json>(),
  createdBy: uuid("created_by").notNull(),
  createdAt: createdAt(),
  kind: text("kind", { enum: ["contracts", "products"] })
    .notNull()
    .default("contracts"),
  fileName: text("file_name"),
  startedAt: tstz("started_at"),
  finishedAt: tstz("finished_at"),
  undoneAt: tstz("undone_at"),
  undoneBy: uuid("undone_by"),
});

/** Строка файла: что с ней сделаем, что было и что стало (для отмены). */
export const importRows = pgTable(
  "import_rows",
  {
    importId: uuid("import_id").notNull(),
    orgId: uuid("org_id").notNull(),
    rowNo: integer("row_no").notNull(),
    action: text("action", {
      enum: ["create", "update", "unchanged", "skip", "error"],
    }).notNull(),
    productId: uuid("product_id"),
    raw: jsonb("raw").$type<string[]>().notNull().default([]),
    after: jsonb("after").$type<Json>(),
    before: jsonb("before").$type<Json>(),
    issues: jsonb("issues").$type<unknown[]>().notNull().default([]),
    appliedAt: tstz("applied_at"),
  },
  (t) => [primaryKey({ columns: [t.importId, t.rowNo] })],
);

/** Очередь фото по ссылкам из файла (скачиваются в фоне). */
export const importPhotos = pgTable("import_photos", {
  // bigserial в базе: тип bigint и умолчание из последовательности.
  id: bigint("id", { mode: "bigint" }).primaryKey().default(sql`nextval('import_photos_id_seq')`),
  importId: uuid("import_id").notNull(),
  orgId: uuid("org_id").notNull(),
  productId: uuid("product_id").notNull(),
  url: text("url").notNull(),
  sort: smallint("sort").notNull(),
  status: text("status", { enum: ["pending", "working", "done", "failed", "skipped"] })
    .notNull()
    .default("pending"),
  error: text("error"),
  attempts: smallint("attempts").notNull().default(0),
  lockedAt: tstz("locked_at"),
  updatedAt: tstz("updated_at").notNull().defaultNow(),
});

// ---------------------------------------------------------------- договоры и деньги

export const contracts = pgTable(
  "contracts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id").notNull(),
    branchId: uuid("branch_id"),
    number: text("number").notNull(),
    personId: uuid("person_id").notNull(),
    createdBy: uuid("created_by").notNull(),
    source: text("source", { enum: ["store", "marketplace", "import"] })
      .notNull()
      .default("store"),
    applicationId: uuid("application_id"),
    status: text("status", {
      enum: [
        "draft",
        "awaiting_signature",
        "active",
        "completed",
        "cancelled",
        "returned",
        "written_off",
      ],
    })
      .notNull()
      .default("draft"),
    dealType: text("deal_type", { enum: ["store_sale", "murabaha", "murabaha_agent"] })
      .notNull()
      .default("store_sale"),
    costPrice: money("cost_price"),
    delinquencyStatus: text("delinquency_status", {
      enum: ["none", "hardship", "force_majeure", "procrastinator"],
    })
      .notNull()
      .default("none"),
    delinquencyReason: text("delinquency_reason"),
    delinquencySetAt: tstz("delinquency_set_at"),
    /** Версия согласия на обработку данных на странице PDF договора (0037). */
    pdConsentVersion: text("pd_consent_version"),
    clauses: jsonb("clauses").$type<Json>().notNull().default({}),
    goodsInspectedAt: tstz("goods_inspected_at"),
    riskTransferredAt: tstz("risk_transferred_at"),
    tariffId: uuid("tariff_id"),
    tariffSnapshot: jsonb("tariff_snapshot").$type<Json>().notNull(),
    cashPrice: money("cash_price").notNull(),
    downPayment: money("down_payment").notNull().default(zeroKop),
    financedAmount: money("financed_amount").notNull(),
    markupAmount: money("markup_amount").notNull(),
    totalPrice: money("total_price").notNull(),
    installmentsTotal: money("installments_total").notNull(),
    termMonths: smallint("term_months").notNull(),
    paymentDay: smallint("payment_day").notNull(),
    firstDueDate: businessDate("first_due_date").notNull(),
    /** Вид графика (D-139): каждый месяц, раз в 2 недели, свой. */
    scheduleKind: text("schedule_kind", { enum: ["monthly", "biweekly", "custom"] })
      .notNull()
      .default("monthly"),
    signedOn: businessDate("signed_on"),
    activatedAt: tstz("activated_at"),
    closedAt: tstz("closed_at"),
    confirmedByClient: boolean("confirmed_by_client").notNull().default(false),
    clientConfirmedAt: tstz("client_confirmed_at"),
    confirmationMethod: text("confirmation_method", { enum: ["otp", "in_app", "paper"] }),
    // «Это не я» в приложении покупателя (0023, D-081).
    clientDisputedAt: tstz("client_disputed_at"),
    clientDisputeReason: text("client_dispute_reason"),
    clientDisputeComment: text("client_dispute_comment"),
    inCollection: boolean("in_collection").notNull().default(false),
    // Денормализация: remaining_total = installments_total − paid_total − waived_total.
    paidTotal: money("paid_total").notNull().default(zeroKop),
    waivedTotal: money("waived_total").notNull().default(zeroKop),
    remainingTotal: money("remaining_total").notNull(),
    overdueAmount: money("overdue_amount").notNull().default(zeroKop),
    overdueDays: integer("overdue_days").notNull().default(0),
    nextDueDate: businessDate("next_due_date"),
    nextDueAmount: money("next_due_amount"),
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: tstz("updated_at").notNull().defaultNow(),
    // Перенос из тетради (0065, D-121): загрузка и ключ строки (уникален в магазине).
    importId: uuid("import_id"),
    importRef: text("import_ref"),
  },
  (t) => [unique("contracts_org_id_number_key").on(t.orgId, t.number)],
).enableRLS();

export const installments = pgTable("installments", {
  id: uuid("id").primaryKey().defaultRandom(),
  contractId: uuid("contract_id").notNull(),
  seq: smallint("seq").notNull(),
  version: smallint("version").notNull().default(1),
  dueDate: businessDate("due_date").notNull(),
  amount: money("amount").notNull(),
  paidAmount: money("paid_amount").notNull().default(zeroKop),
  // Списано магазином: подписанная цена не меняется, уменьшение долга живёт здесь.
  waivedAmount: money("waived_amount").notNull().default(zeroKop),
  status: text("status", {
    enum: ["upcoming", "due", "partial", "paid", "overdue", "waived", "cancelled"],
  })
    .notNull()
    .default("upcoming"),
  paidAt: tstz("paid_at"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
}).enableRLS();

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  orgId: uuid("org_id").notNull(),
  contractId: uuid("contract_id").notNull(),
  amount: money("amount").notNull(),
  paidOn: businessDate("paid_on").notNull(),
  method: text("method", {
    enum: ["cash", "card_transfer", "bank_transfer", "terminal", "online", "other"],
  }).notNull(),
  source: text("source", { enum: ["merchant", "client_report", "online", "import"] }).notNull(),
  status: text("status", { enum: ["pending", "confirmed", "rejected", "reversed"] }).notNull(),
  receivedBy: uuid("received_by"),
  reportedByUserId: uuid("reported_by_user_id"),
  evidenceFileId: uuid("evidence_file_id"),
  comment: text("comment"),
  rejectReason: text("reject_reason"),
  reversedAt: tstz("reversed_at"),
  reversedBy: uuid("reversed_by"),
  reversalReason: text("reversal_reason"),
  /** Код причины сторно — PAYMENTS.reverse.reasons (0017). */
  reversalCode: text("reversal_code"),
  /** Когда деньги приняты в кассу (0017): касса за день, срок сторно своим. */
  confirmedAt: tstz("confirmed_at"),
  // Ключ создаёт устройство: повтор из офлайн-очереди не задваивает платёж.
  idempotencyKey: uuid("idempotency_key").notNull().unique("payments_idempotency_key_key"),
  deviceRecordedAt: tstz("device_recorded_at"),
  createdAt: createdAt(),
  // Первый взнос — не по графику (0015).
  kind: text("kind", { enum: ["regular", "down_payment"] })
    .notNull()
    .default("regular"),
  // Приём без сети (0044, D-092): телефон, на котором приняли.
  deviceId: uuid("device_id"),
  // Похожий приём (D-092): тот же договор, сумма и день — владелец проверит.
  similarTo: uuid("similar_to"),
  similarStatus: text("similar_status", { enum: ["open", "different"] }),
  similarNote: text("similar_note"),
  similarBy: uuid("similar_by"),
  similarAt: tstz("similar_at"),
}).enableRLS();
