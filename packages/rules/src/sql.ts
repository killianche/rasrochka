// Правила, которые проверяет база. runMigrations после миграций записывает их
// в функцию public.app_rules() (apps/api/src/db/migrate.ts), функции и
// политики SQL читают app_rule('путь'). Поменяли правило здесь — после
// следующего db:migrate (выкладка делает его всегда) база следует за ним.

import { ACCOUNT_DELETION } from "./account";
import { BUSINESS_TIME } from "./business-time";
import { CLIENT, CLIENT_ACTIONS } from "./client";
import { CLIENT_LETTER, CLIENT_STOP } from "./client-mark";
import { CLIENT_QR } from "./client-qr";
import { COLLECTIONS } from "./collections";
import { CONTRACTS } from "./contracts";
import { DELINQUENCY, DELINQUENCY_MARKS } from "./delinquency";
import { HISTORY } from "./history";
import {
  ADMIN_STEP,
  CLIENT_IMPORT,
  CLIENTS,
  PERSON_LOOKUP,
  PRODUCTS,
  REGISTRATION,
  REVIEW,
} from "./limits";
import { MARKETPLACE, MODERATION } from "./marketplace";
import { BUYER_REMINDERS, NOTIFICATIONS } from "./notifications";
import { OFFLINE } from "./offline";
import { ONLINE_PAY } from "./online-pay";
import { CONTRACT_OPS, OPERATION_ACTION, OPERATION_REASONS } from "./operations";
import { ORG_STATUS_RULES } from "./org-status";
import { CASH, PAYMENTS, PAYOFF_CERTIFICATE } from "./payments";
import { ORG_ACTION_NEEDS, ORG_ACTIONS, PLATFORM_ACTIONS } from "./permissions";
import { RATING } from "./rating";
import { REMINDER_CHANNELS, REMINDERS } from "./reminders";
import { PRODUCT_REQUESTS } from "./requests";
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
    clientImport: CLIENT_IMPORT,
    review: REVIEW,
    contracts: CONTRACTS,
    payments: PAYMENTS,
    offline: OFFLINE,
    onlinePay: {
      minKop: ONLINE_PAY.minKop,
      startsPerHour: ONLINE_PAY.startsPerHour,
      reconcileDays: ONLINE_PAY.reconcile.days,
    },
    cash: CASH,
    payoffCertificate: PAYOFF_CERTIFICATE,
    client: CLIENT,
    clientActions: CLIENT_ACTIONS,
    businessTime: BUSINESS_TIME,
    staff: STAFF,
    collections: COLLECTIONS,
    operations: { ...CONTRACT_OPS, reasons: OPERATION_REASONS, action: OPERATION_ACTION },
    // Заявления «трудно платить» убраны (D-097); таблица и функции базы (0031)
    // остались со старыми записями. Пустой contractStatuses — выключатель:
    // app_hardship_block отвечает «not_active» любому договору, новое заявление
    // база не примет. perContractWindow база читает в той же функции (план
    // запроса вычисляет его и при пустом списке) — без него падали «Рассрочки».
    // messageKeepDays — ночной пересчёт (app_hardship_erase) по-прежнему
    // стирает объяснения в старых записях.
    hardship: {
      contractStatuses: [],
      perContractWindow: { days: 30, max: 3 },
      messageKeepDays: 30,
    },
    // «Злостная — не при открытом заявлении» больше не действует (D-097): пустой
    // список выключает эту проверку в contract_delinquency_set (0033).
    delinquency: { ...DELINQUENCY, marks: DELINQUENCY_MARKS, blockedByOpenHardship: [] },
    reminders: { ...REMINDERS, channels: REMINDER_CHANNELS },
    productRequests: PRODUCT_REQUESTS,
    marketplace: {
      favoritesMax: MARKETPLACE.favoritesMax,
      priceBins: MARKETPLACE.priceBins,
      filterValuesMax: MARKETPLACE.filterValuesMax,
      attrFiltersMax: MARKETPLACE.attrFiltersMax,
      attrValuesMax: MARKETPLACE.attrValuesMax,
      attrTextMax: MARKETPLACE.attrTextMax,
      searchFuzzyMin: MARKETPLACE.searchFuzzyMin,
    },
    moderation: MODERATION,
    accountDeletion: ACCOUNT_DELETION,
    clientMark: { letter: CLIENT_LETTER, stop: CLIENT_STOP },
    history: HISTORY,
    clientQr: CLIENT_QR,
    rating: RATING,
    notifications: NOTIFICATIONS,
    buyerReminders: BUYER_REMINDERS,
  };
}
