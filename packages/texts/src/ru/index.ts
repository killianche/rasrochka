// Русский каталог целиком: все разделы в одном объекте. Отдельно от
// index.ts, чтобы модули пакета (screens.ts) брали каталог без круга импортов.
import { account } from "./account";
import { admin } from "./admin";
import { api } from "./api";
import { auth } from "./auth";
import { business } from "./business";
import { buyer } from "./buyer";
import { calculator } from "./calculator";
import { clientImport } from "./clientImport";
import { clientMark } from "./clientMark";
import { clientQr } from "./clientQr";
import { clients } from "./clients";
import { common } from "./common";
import { contracts } from "./contracts";
import { core } from "./core";
import { delinquency } from "./delinquency";
import { domain } from "./domain";
import { errors } from "./errors";
import { guarantees } from "./guarantees";
import { history } from "./history";
import { imports } from "./imports";
import { legal } from "./legal";
import { native } from "./native";
import { network } from "./network";
import { notifications } from "./notifications";
import { onlinePay } from "./online-pay";
import { operations } from "./operations";
import { org } from "./org";
import { cash, payments, today } from "./payments";
import { phonePhoto } from "./phonePhoto";
import { photos } from "./photos";
import { products } from "./products";
import { rating } from "./rating";
import { reminders } from "./reminders";
import { reports } from "./reports";
import { requests } from "./requests";
import { screens } from "./screens";
import { sections } from "./sections";
import { shell } from "./shell";
import { site } from "./site";
import { staff } from "./staff";
import { states } from "./states";
import { status } from "./status";
import { tariffs } from "./tariffs";
import { visual } from "./visual";

export const ru = {
  clientImport,
  clientMark,
  clientQr,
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
  onlinePay,
  operations,
  delinquency,
  history,
  guarantees,
  rating,
  reminders,
  requests,
  notifications,
  reports,
  staff,
  today,
  cash,
  native,
  buyer,
  core,
  screens,
} as const;
