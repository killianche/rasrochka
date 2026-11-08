// Правила, которые проверяет база. runMigrations после миграций записывает их
// в функцию public.app_rules() (apps/api/src/db/migrate.ts), функции и
// политики SQL читают app_rule('путь'). Поменяли правило здесь — после
// следующего db:migrate (выкладка делает его всегда) база следует за ним.
import { ACCOUNT_DELETION } from "./account";
import { BUSINESS_TIME } from "./business-time";
import { CLIENT, CLIENT_ACTIONS } from "./client";
import { CLIENT_LETTER, CLIENT_STOP } from "./client-mark";
import { COLLECTIONS } from "./collections";
import { CONTRACTS } from "./contracts";
import {
  DELINQUENCY,
  DELINQUENCY_MARKS,
  HARDSHIP,
  HARDSHIP_DECISIONS,
  HARDSHIP_DECLINE_REASONS,
  HARDSHIP_REASONS,
} from "./hardship";
import { ADMIN_STEP, CLIENTS, PERSON_LOOKUP, PRODUCTS, REGISTRATION, REVIEW } from "./limits";
import { OFFLINE } from "./offline";
import { CONTRACT_OPS, OPERATION_ACTION, OPERATION_REASONS } from "./operations";
import { ORG_STATUS_RULES } from "./org-status";
import { CASH, PAYMENTS, PAYOFF_CERTIFICATE } from "./payments";
import { ORG_ACTION_NEEDS, ORG_ACTIONS, PLATFORM_ACTIONS } from "./permissions";
import { REMINDER_CHANNELS, REMINDERS } from "./reminders";
import { STAFF } from "./staff";

export function sqlRules() {
  return {
    orgStatus: ORG_STATUS_RULES,
    orgActions: ORG_ACTIONS,
    orgActionNeeds: ORG_ACTION_NEEDS,
    platformActions: PLATFORM_ACTIONS,
    personLookup: PERSON_LOOKUP,
    registration: REGISTRATION,
    products: { photosPerProduct: PRODUCTS.photosPerProduct },
    adminStep: { ttlHours: ADMIN_STEP.ttlHours },
    clients: CLIENTS,
    review: REVIEW,
    contracts: CONTRACTS,
    payments: PAYMENTS,
    offline: OFFLINE,
    cash: CASH,
    payoffCertificate: PAYOFF_CERTIFICATE,
    client: CLIENT,
    clientActions: CLIENT_ACTIONS,
    businessTime: BUSINESS_TIME,
    staff: STAFF,
    collections: COLLECTIONS,
    operations: { ...CONTRACT_OPS, reasons: OPERATION_REASONS, action: OPERATION_ACTION },
    hardship: {
      ...HARDSHIP,
      reasons: HARDSHIP_REASONS,
      declineReasons: HARDSHIP_DECLINE_REASONS,
      decisions: HARDSHIP_DECISIONS,
    },
    delinquency: { ...DELINQUENCY, marks: DELINQUENCY_MARKS },
    reminders: { ...REMINDERS, channels: REMINDER_CHANNELS },
    accountDeletion: ACCOUNT_DELETION,
    clientMark: { letter: CLIENT_LETTER, stop: CLIENT_STOP },
  };
}
