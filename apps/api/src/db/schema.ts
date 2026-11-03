// Схема Drizzle для таблиц фазы 0. Источник истины — SQL-миграции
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

// ---------------------------------------------------------------- вход

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  phone: text("phone").notNull().unique("users_phone_key"),
  phoneVerifiedAt: tstz("phone_verified_at"),
  passwordHash: text("password_hash"),
  displayName: text("display_name"),
  platformRole: text("platform_role", { enum: ["superadmin", "moderator", "support", "finance"] }),
  totpSecretEnc: bytea("totp_secret_enc"),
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
    enum: ["login", "contract_confirm", "lookup", "guarantor_confirm"],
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
  isListed: boolean("is_listed").notNull().default(false),
  status: text("status", { enum: ["pending", "active", "suspended", "blocked"] })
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
    signedOn: businessDate("signed_on"),
    activatedAt: tstz("activated_at"),
    closedAt: tstz("closed_at"),
    confirmedByClient: boolean("confirmed_by_client").notNull().default(false),
    clientConfirmedAt: tstz("client_confirmed_at"),
    confirmationMethod: text("confirmation_method", { enum: ["otp", "in_app", "paper"] }),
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
  // Ключ создаёт устройство: повтор из офлайн-очереди не задваивает платёж.
  idempotencyKey: uuid("idempotency_key").notNull().unique("payments_idempotency_key_key"),
  deviceRecordedAt: tstz("device_recorded_at"),
  createdAt: createdAt(),
}).enableRLS();
