/// <reference path="../assets.d.ts" />
// Синтетические данные галереи — те же, что в макете «Премиум»
// (docs/prototype/variants/revolut-premium). Люди и магазины выдуманы.

import fridgeAtlant from "../../assets/fridge-atlant.jpg";
import fridgeLg from "../../assets/fridge-lg.jpg";
import phone from "../../assets/phone.jpg";
import sofa from "../../assets/sofa.jpg";
import type { ScheduleItem } from "../rasrochka/ScheduleList";

const NB = " ";

/** Фото товаров с Wikimedia Commons; авторы и лицензии — assets/SOURCES.md. */
export const PHOTOS = { phone, sofa, fridgeAtlant, fridgeLg };

export const PHOTO_CREDITS =
  "Фото товаров: Wikimedia Commons — PantheraLeo1359531 (CC BY 4.0), Maria4940, Mr.ちゅらさん, Matti Blume (CC BY-SA 4.0). Подробно — assets/SOURCES.md.";

export const CONTRACTS = [
  {
    key: "a55",
    title: "Samsung Galaxy A55",
    store: "Электроника Назрань",
    photo: PHOTOS.phone,
    remainingKop: 2826800n,
    next: { date: `5${NB}дек`, amountKop: 710000n },
  },
  {
    key: "sofa",
    title: "Диван угловой «Марсель»",
    store: "Мебель Магас",
    photo: PHOTOS.sofa,
    remainingKop: 3900000n,
    next: { date: `10${NB}дек`, amountKop: 1300000n },
  },
  {
    key: "atlant",
    title: "Холодильник Atlant",
    store: "Бытовая техника Сунжа",
    photo: PHOTOS.fridgeAtlant,
    remainingKop: 1770000n,
    overdue: true,
  },
] as const;

/** График Samsung Galaxy A55: 7 100 ₽ × 5 и последний 6 968 ₽. */
export const SCHEDULE: readonly ScheduleItem[] = [
  { key: "oct", date: `5${NB}октября`, amountKop: 710000n, status: "paid" },
  { key: "nov", date: `5${NB}ноября`, amountKop: 710000n, status: "paid" },
  {
    key: "dec",
    date: `5${NB}декабря`,
    amountKop: 710000n,
    status: "next",
    note: `через 3${NB}дня`,
  },
  { key: "jan", date: `5${NB}января`, amountKop: 710000n, status: "future" },
  { key: "feb", date: `5${NB}февраля`, amountKop: 710000n, status: "future" },
  { key: "mar", date: `5${NB}марта`, amountKop: 696800n, status: "future" },
];

/** Холодильник Atlant: просрочка и частичная оплата. */
export const SCHEDULE_LATE: readonly ScheduleItem[] = [
  { key: "oct", date: `29${NB}октября`, amountKop: 590000n, status: "paid" },
  {
    key: "nov",
    date: `29${NB}ноября`,
    amountKop: 590000n,
    status: "overdue",
    note: `Просрочка 3${NB}дня`,
  },
  { key: "dec", date: `29${NB}декабря`, amountKop: 590000n, status: "partial", paidKop: 300000n },
  { key: "jan", date: `29${NB}января`, amountKop: 590000n, status: "future" },
];

export const PRICE = {
  productKop: 4599000n,
  markupKop: 647800n,
  totalKop: 5246800n,
  downKop: 1000000n,
  paidKop: 1420000n,
  financedKop: 4246800n,
  remainingKop: 2826800n,
};
