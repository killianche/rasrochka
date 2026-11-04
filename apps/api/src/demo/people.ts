// Демо-люди и магазины — один список на сид (scripts/demo-seed.ts) и вход по
// ссылке (/v1/auth/demo-login, только DEMO_LOGIN=1). Всё выдумано: номера
// +7 900 000-00-0N никуда не звонят. Сид каждую ночь создаёт тех же людей с
// теми же номерами — поэтому ссылки входа постоянные.
import type { DemoLogin } from "@rasrochka/contracts";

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
} satisfies Record<string, DemoPerson>;

export const DEMO_STORES = {
  electronics: "Электроника Назрань",
  furniture: "Мебель Магас",
  home: "Дом и уют Карабулак",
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
};

/** Новый человек: +7 999 и семь случайных цифр (выдуманный, никуда не звонит). */
export function freshDemoPhone(random: () => number = Math.random): string {
  const tail = String(Math.floor(random() * 10_000_000)).padStart(7, "0");
  return `+7999${tail}`;
}
