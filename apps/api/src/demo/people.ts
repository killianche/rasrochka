// Демо-люди и магазины — один список на сид (scripts/demo-seed.ts) и вход по
// ссылке (/v1/auth/demo-login, только DEMO_LOGIN=1). Всё выдумано: номера
// +7 900 000-00-0N никуда не звонят. Сид каждую ночь создаёт тех же людей с
// теми же номерами — поэтому ссылки входа постоянные.
import type { DemoBuyerLogin, DemoLogin } from "@rasrochka/contracts";

export interface DemoPerson {
  phone: string;
  name: string;
}

export const DEMO_PEOPLE = {
  electroOwner: { phone: "+79000000001", name: "Ибрагим Мальсагов" },
  seller: { phone: "+79000000002", name: "Тимур Арчаков" },
  cashier: { phone: "+79000000003", name: "Хадижат Белхароева" },
  viewer: { phone: "+79000000004", name: "Лейла Доскиева" },
  furnitureOwner: { phone: "+79000000005", name: "Магомед Цороев" },
  homeOwner: { phone: "+79000000006", name: "Зарема Куштова" },
  admin: { phone: "+79000000007", name: "Ахмед Оздоев" },
  /** Приглашена кассиром в «Электронику» и ещё не ответила (E1.8). */
  invited: { phone: "+79000000008", name: "Амина Гагиева" },
  /** «Большой магазин» (цикл 7): владелец, продавец и кассир — три человека в смене. */
  bigOwner: { phone: "+79000000009", name: "Руслан Хамхоев" },
  bigSeller: { phone: "+79000000010", name: "Ильяс Картоев" },
  bigCashier: { phone: "+79000000011", name: "Седа Костоева" },
} satisfies Record<string, DemoPerson>;

export const DEMO_STORES = {
  electronics: "Электроника Назрань",
  furniture: "Мебель Магас",
  home: "Дом и уют Карабулак",
  /** Через три месяца работы: 150 договоров, 20 просрочек, «я оплатил» ждут (цикл 7). */
  big: "Большой магазин",
} as const;

export interface DemoLoginTarget {
  /** null — новый человек: каждый раз свой выдуманный номер. */
  person: DemoPerson | null;
  /** Магазин сразу выбран; null — кабинет покажет выбор магазина. */
  store: string | null;
  /** Админ платформы: второй шаг входа отмечен пройденным. */
  admin?: true;
}

export const DEMO_LOGIN_TARGETS: Record<DemoLogin, DemoLoginTarget> = {
  "owner-electronics": { person: DEMO_PEOPLE.electroOwner, store: DEMO_STORES.electronics },
  seller: { person: DEMO_PEOPLE.seller, store: null },
  cashier: { person: DEMO_PEOPLE.cashier, store: DEMO_STORES.electronics },
  viewer: { person: DEMO_PEOPLE.viewer, store: DEMO_STORES.electronics },
  "owner-furniture": { person: DEMO_PEOPLE.furnitureOwner, store: DEMO_STORES.furniture },
  "owner-review": { person: DEMO_PEOPLE.homeOwner, store: DEMO_STORES.home },
  new: { person: null, store: null },
  admin: { person: DEMO_PEOPLE.admin, store: null, admin: true },
  invited: { person: DEMO_PEOPLE.invited, store: null },
  "owner-big": { person: DEMO_PEOPLE.bigOwner, store: DEMO_STORES.big },
};

/**
 * Покупатели (E1.6): те же люди, что сид заводит клиентами магазинов, с теми
 * же номерами и паспортами — поэтому ссылки переживают ночной сброс.
 * Паспорт выдуман: серия 0000 не выдаётся.
 */
export interface DemoBuyer extends DemoPerson {
  lastName: string;
  firstName: string;
  passport: { series: string; number: string };
}

export const DEMO_BUYERS = {
  /** Одна рассрочка без долгов (и «я оплатил» на проверке). */
  gazikov: {
    phone: "+79380000104",
    name: "Адам ГӀазиков",
    lastName: "ГӀазиков",
    firstName: "Адам",
    passport: { series: "0000", number: "100104" },
  },
  /** Частичная оплата и просрочка. */
  evloeva: {
    phone: "+79380000102",
    name: "Зарема Евлоева",
    lastName: "Евлоева",
    firstName: "Зарема",
    passport: { series: "0000", number: "100102" },
  },
  /** Рассрочки в двух магазинах: «Электроника Назрань» и «Мебель Магас». */
  kotiev: {
    phone: "+79380000101",
    name: "Ислам Котиев",
    lastName: "Котиев",
    firstName: "Ислам",
    passport: { series: "0000", number: "100101" },
  },
  /** Закрытая рассрочка: оплачена полностью. */
  barakhoev: {
    phone: "+79380000201",
    name: "Тимур Барахоев",
    lastName: "Барахоев",
    firstName: "Тимур",
    passport: { series: "0000", number: "100201" },
  },
  /** Договор ждёт её подтверждения в приложении (E1.6г, D-081). */
  akhilgova: {
    phone: "+79380000107",
    name: "Мадина Ахильгова",
    lastName: "Ахильгова",
    firstName: "Мадина",
    passport: { series: "0000", number: "100107" },
  },
  /** Можно удалить аккаунт (1.22, D-089): одна рассрочка с долгом в «Электронике». */
  dzeitov: {
    phone: "+79380000108",
    name: "Ахмед Дзейтов",
    lastName: "Дзейтов",
    firstName: "Ахмед",
    passport: { series: "0000", number: "100108" },
  },
} satisfies Record<string, DemoBuyer>;

export interface DemoBuyerTarget {
  /** null — новый человек без договоров: каждый раз свой номер. */
  buyer: DemoBuyer | null;
}

export const DEMO_BUYER_TARGETS: Record<DemoBuyerLogin, DemoBuyerTarget> = {
  buyer: { buyer: DEMO_BUYERS.gazikov },
  "buyer-overdue": { buyer: DEMO_BUYERS.evloeva },
  "buyer-two-stores": { buyer: DEMO_BUYERS.kotiev },
  "buyer-closed": { buyer: DEMO_BUYERS.barakhoev },
  "buyer-confirm": { buyer: DEMO_BUYERS.akhilgova },
  "buyer-delete": { buyer: DEMO_BUYERS.dzeitov },
  "buyer-new": { buyer: null },
};

/** Новый человек: +7 999 и семь случайных цифр (выдуманный, никуда не звонит). */
export function freshDemoPhone(random: () => number = Math.random): string {
  const tail = String(Math.floor(random() * 10_000_000)).padStart(7, "0");
  return `+7999${tail}`;
}
