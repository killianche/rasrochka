// Каталог текстов (D-073). Один на язык; сейчас язык один — русский. Экран,
// маршрут API и приложение берут текст отсюда: t.common.retry,
// t.domain.role.viewer, t.api.products.notFound. Русский текст в коде вне
// каталога не пропустит проверка scripts/check-texts.mjs (pnpm check).
import { account } from "./ru/account";
import { admin } from "./ru/admin";
import { api } from "./ru/api";
import { auth } from "./ru/auth";
import { business } from "./ru/business";
import { buyer } from "./ru/buyer";
import { calculator } from "./ru/calculator";
import { clientMark } from "./ru/clientMark";
import { clients } from "./ru/clients";
import { common } from "./ru/common";
import { contracts } from "./ru/contracts";
import { core } from "./ru/core";
import { delinquency } from "./ru/delinquency";
import { domain } from "./ru/domain";
import { errors } from "./ru/errors";
import { imports } from "./ru/imports";
import { legal } from "./ru/legal";
import { native } from "./ru/native";
import { network } from "./ru/network";
import { operations } from "./ru/operations";
import { org } from "./ru/org";
import { cash, payments, today } from "./ru/payments";
import { phonePhoto } from "./ru/phonePhoto";
import { photos } from "./ru/photos";
import { products } from "./ru/products";
import { reminders } from "./ru/reminders";
import { reports } from "./ru/reports";
import { requests } from "./ru/requests";
import { screens } from "./ru/screens";
import { sections } from "./ru/sections";
import { shell } from "./ru/shell";
import { site } from "./ru/site";
import { staff } from "./ru/staff";
import { states } from "./ru/states";
import { status } from "./ru/status";
import { tariffs } from "./ru/tariffs";
import { visual } from "./ru/visual";

export const ru = {
  clientMark,
  visual,
  common,
  account,
  legal,
  site,
  domain,
  sections,
  errors,
  api,
  auth,
  shell,
  admin,
  org,
  calculator,
  products,
  imports,
  photos,
  phonePhoto,
  tariffs,
  states,
  network,
  business,
  status,
  clients,
  contracts,
  payments,
  operations,
  delinquency,
  reminders,
  requests,
  reports,
  staff,
  today,
  cash,
  native,
  buyer,
  core,
  screens,
} as const;

/** Форма каталога: второй язык обязан повторить все ключи и параметры. */
export type Catalog = typeof ru;

/** Тексты текущего языка. */
export const t: Catalog = ru;

export * from "./format";
export type { LegalDoc, LegalDocName, LegalSection } from "./ru/legal";
export type { ChangePeriod } from "./ru/visual";
export { screenTitle } from "./screens";
