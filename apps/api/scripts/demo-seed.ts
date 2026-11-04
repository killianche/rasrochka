// Демо-данные (deploy/demo/reset.sh): три магазина Ингушетии, сотрудники по
// ролям, условия рассрочки, товары с фото. Всё выдумано: номера вида
// +7 900 000-00-0N никуда не звонят (провайдер кода dev), названия, адреса и
// ИНН — придуманы. Запись — через настоящий API, как человек в кабинете (вход
// по коду, регистрация магазина, условия, загрузка Excel, товары, фото); чего
// у API ещё нет (сотрудники, выпуск кода второго шага админа — он только
// командой на сервере), — SQL владельцем схемы. Магазины проверяет админ
// платформы через API админки, как в кабинете.
//   DEMO_API=http://127.0.0.1:3210 DEMO_PHOTOS=… MIGRATION_DATABASE_URL=… \
//     tsx scripts/demo-seed.ts
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { businessToday, daysBetween, defaultFirstDue } from "@rasrochka/rules";
import pg from "pg";
import sharp from "sharp";
import * as XLSX from "xlsx";
import { parseDataKey, SecretBox } from "../src/crypto/secret-box";
import { DEMO_BUYERS, DEMO_PEOPLE, DEMO_STORES, type DemoPerson } from "../src/demo/people";
import { enrollAdmin } from "./admin-totp";

const API = process.env.DEMO_API ?? "http://127.0.0.1:3210";
const PHOTOS = process.env.DEMO_PHOTOS ?? "";
const ADMIN_URL = process.env.MIGRATION_DATABASE_URL;
if (ADMIN_URL === undefined) throw new Error("нужен MIGRATION_DATABASE_URL");

// ---------------------------------------------------------------- люди

type Person = DemoPerson;

const PEOPLE = DEMO_PEOPLE;

// ---------------------------------------------------------------- HTTP

async function call<T>(
  method: string,
  path: string,
  body?: unknown,
  token?: string,
  extra?: Record<string, string>,
): Promise<T> {
  const headers: Record<string, string> = { ...extra };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${API}/v1${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${text.slice(0, 600)}`);
  return (text === "" ? null : JSON.parse(text)) as T;
}

async function login(person: Person): Promise<string> {
  const start = await call<{ otpId: string; devCode?: string }>("POST", "/auth/otp/start", {
    phone: person.phone,
  });
  if (!start.devCode) throw new Error("нет devCode: API должен работать с NODE_ENV=development");
  const verified = await call<{ accessToken: string }>("POST", "/auth/otp/verify", {
    otpId: start.otpId,
    code: start.devCode,
    app: "business",
  });
  return verified.accessToken;
}

async function asOrg(token: string, orgId: string): Promise<string> {
  const res = await call<{ accessToken: string }>("POST", "/auth/switch-org", { orgId }, token);
  return res.accessToken;
}

// ---------------------------------------------------------------- фото

const photoCache = new Map<string, { image: string; thumb: string } | null>();

/** Фото товара так же, как готовит браузер: до 1600 px и малое 320 px. */
async function photo(name: string) {
  if (photoCache.has(name)) return photoCache.get(name) ?? null;
  const file = join(PHOTOS, `${name}.jpg`);
  if (!existsSync(file)) {
    console.warn(`  фото ${name}.jpg нет — товар без фото`);
    photoCache.set(name, null);
    return null;
  }
  const source = readFileSync(file);
  const image = await sharp(source)
    .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toBuffer();
  const thumb = await sharp(source)
    .resize(320, 320, { fit: "cover" })
    .jpeg({ quality: 78 })
    .toBuffer();
  const ready = { image: image.toString("base64"), thumb: thumb.toString("base64") };
  photoCache.set(name, ready);
  return ready;
}

// ---------------------------------------------------------------- каталог

type Stock = "in_stock" | "on_order" | "out";

interface Item {
  title: string;
  rub: number;
  photo?: string;
  sku?: string;
  barcode?: string;
  description?: string;
  stock?: Stock;
  installment?: boolean;
  hidden?: boolean;
  archived?: boolean;
  /** В особые условия магазина (ключ условий). */
  special?: string;
}

const ELECTRONICS: Item[] = [
  {
    title: "Samsung Galaxy A55 8/256 ГБ, тёмно-синий",
    rub: 38_990,
    photo: "phone-galaxy-a55",
    sku: "ЭН-0101",
    barcode: "8806095467924",
    description: "Экран 6,6″ Super AMOLED, камера 50 Мп, защита от воды IP67. Гарантия 1 год.",
    special: "phones",
  },
  {
    title: "Samsung Galaxy S24 8/256 ГБ, серый",
    rub: 74_990,
    photo: "phone-galaxy-s24",
    sku: "ЭН-0102",
    description: "Флагман: экран 6,2″, камера 50 Мп с трёхкратным зумом.",
    special: "phones",
  },
  {
    title: "Apple iPhone 15 128 ГБ, чёрный",
    rub: 79_990,
    photo: "phone-iphone-15",
    sku: "ЭН-0103",
    barcode: "0195949035364",
    special: "phones",
  },
  {
    title: "Apple iPhone 13 128 ГБ, белый",
    rub: 52_990,
    photo: "phone-iphone-13",
    sku: "ЭН-0104",
    special: "phones",
  },
  {
    title: "Xiaomi Redmi Note 13 8/256 ГБ",
    rub: 21_990,
    photo: "phone-xiaomi",
    sku: "ЭН-0105",
    special: "phones",
  },
  {
    title: "Samsung Galaxy A54 8/128 ГБ",
    rub: 29_990,
    photo: "phone-galaxy-a54",
    sku: "ЭН-0099",
    description: "Снят с продажи — пришла новая модель.",
    archived: true,
  },
  {
    title: "Планшет Samsung Galaxy Tab A9+ 64 ГБ",
    rub: 19_990,
    photo: "tablet-galaxy-tab",
    sku: "ЭН-0201",
  },
  {
    title: "Ноутбук Lenovo IdeaPad Slim 3, 15,6″, 16/512 ГБ",
    rub: 62_990,
    photo: "laptop",
    sku: "ЭН-0202",
  },
  {
    title: "Телевизор LG 55″ 4K Smart TV",
    rub: 49_990,
    photo: "tv-lg",
    sku: "ЭН-0301",
    description: "Диагональ 139 см, 4K, голосовое управление, настенное крепление в комплекте.",
  },
  {
    title: "Телевизор Haier 43″ Smart TV",
    rub: 27_990,
    photo: "tv-haier",
    sku: "ЭН-0302",
    stock: "on_order",
  },
  {
    title: "Холодильник Atlant ХМ-4024, двухкамерный",
    rub: 41_990,
    photo: "fridge-atlant",
    sku: "ЭН-0401",
    barcode: "4810834011553",
  },
  { title: "Холодильник LG GA-B509, No Frost", rub: 64_990, photo: "fridge-lg", sku: "ЭН-0402" },
  {
    title: "Холодильник Side-by-Side Haier HRF-541",
    rub: 119_990,
    photo: "fridge-sbs",
    sku: "ЭН-0403",
  },
  { title: "Стиральная машина LG F2J3, 6 кг", rub: 32_990, photo: "washer-lg", sku: "ЭН-0501" },
  {
    title: "Стиральная машина Indesit, 7 кг",
    rub: 24_990,
    photo: "washer-indesit",
    sku: "ЭН-0502",
    stock: "out",
  },
  {
    title: "Сплит-система Ballu, до 25 м²",
    rub: 28_990,
    photo: "aircon",
    sku: "ЭН-0601",
    description: "Цена с установкой по Назрани.",
  },
  { title: "Сплит-система Haier, до 35 м²", rub: 39_990, photo: "aircon-haier", sku: "ЭН-0602" },
  {
    title: "Микроволновая печь Samsung, 23 л",
    rub: 9_990,
    photo: "microwave-samsung",
    sku: "ЭН-0701",
  },
  { title: "Пылесос Dyson V12, беспроводной", rub: 54_990, photo: "vacuum-dyson", sku: "ЭН-0702" },
  { title: "Пылесос Samsung с контейнером", rub: 12_990, photo: "vacuum-samsung", sku: "ЭН-0703" },
  {
    title: "Газовая плита Gefest, 4 конфорки",
    rub: 26_990,
    photo: "cooker-gefest",
    sku: "ЭН-0801",
  },
  {
    title: "Водонагреватель Ariston, 80 л",
    rub: 18_990,
    photo: "water-heater-ariston",
    sku: "ЭН-0802",
  },
  {
    title: "Наушники Apple AirPods Pro 2",
    rub: 22_990,
    photo: "airpods-pro",
    sku: "ЭН-0901",
    hidden: true,
    description: "Скрыты, пока не придёт новая партия.",
  },
  {
    title: "Электрочайник Xiaomi",
    rub: 2_990,
    photo: "kettle-xiaomi",
    sku: "ЭН-0902",
    installment: false,
  },
  { title: "Кабель HDMI, 2 м", rub: 690, photo: "hdmi-cable", sku: "ЭН-0903", installment: false },
];

const FURNITURE: Item[] = [
  {
    title: "Диван угловой «Мадрид»",
    rub: 89_900,
    photo: "sofa-corner",
    description: "Спальное место 160×220, ящик для белья. Ткань — велюр, 12 цветов на выбор.",
  },
  { title: "Диван прямой «Лондон», трёхместный", rub: 54_900, photo: "sofa" },
  { title: "Кресло «Честер»", rub: 24_900, photo: "armchair-chester" },
  { title: "Кровать «Амира» 160×200, подъёмный механизм", rub: 46_900, photo: "bed" },
  {
    title: "Спальный гарнитур «Мадина»: кровать, шкаф, две тумбы",
    rub: 159_000,
    photo: "bedroom-set",
  },
  { title: "Шкаф-купе «Гранд», 180 см", rub: 52_900, photo: "wardrobe-sliding" },
  {
    title: "Кухня «Альба», 2,4 м",
    rub: 129_000,
    photo: "kitchen",
    description: "По вашим размерам: замер бесплатно, срок изготовления — 3 недели.",
    special: "kitchens",
  },
  {
    title: "Кухня «Сканди», угловая 3 × 1,8 м",
    rub: 189_000,
    photo: "kitchen-corner",
    special: "kitchens",
  },
  { title: "Обеденная группа «Ривьера»: стол и 4 стула", rub: 39_900, photo: "dining" },
  { title: "Стул «Ньютон», 2 шт.", rub: 9_800, photo: "chair-modern" },
  { title: "Комод «Лайт», 4 ящика", rub: 14_900, photo: "dresser-modern" },
  { title: "Матрас ортопедический 160×200", rub: 27_900, photo: "mattress" },
  { title: "Детская кровать-чердак «Юниор»", rub: 34_900, photo: "kids-bed", stock: "on_order" },
  { title: "Тумба под телевизор «Лофт»", rub: 12_900 },
];

const HOME: Item[] = [
  { title: "Ковёр «Кашан», 2 × 3 м", rub: 18_900, photo: "carpet" },
  { title: "Ковёр «Персия», 3 × 4 м", rub: 34_900, photo: "carpet-persia" },
  { title: "Набор посуды, 12 предметов", rub: 8_900, photo: "cookware-set" },
  { title: "Швейная машина Janome", rub: 16_900, photo: "sewing-janome" },
  { title: "Блендер погружной", rub: 4_900, photo: "blender-hand" },
  { title: "Утюг с парогенератором", rub: 7_900, photo: "iron" },
  { title: "Водонагреватель, 50 л", rub: 14_900, photo: "water-heater" },
  { title: "Газовая плита, 4 конфорки", rub: 21_900, photo: "cooker-gas" },
];

// ---------------------------------------------------------------- условия

const kop = (rub: number) => rub * 100;

type TariffInput = Record<string, unknown> & { name: string };

const ELECTRONICS_TARIFFS: Record<string, TariffInput> = {
  main: {
    name: "Основные",
    description: "Для всей техники: от 3 до 12 месяцев",
    terms: [3, 6, 10, 12],
    markup: { mode: "table", table: { 3: 600, 6: 1200, 10: 1900, 12: 2300 } },
    priceMinKop: kop(3_000),
    priceMaxKop: kop(500_000),
    downMinBp: 1000,
    downMaxBp: 9000,
    paymentRoundKop: 10_000,
  },
  phones: {
    name: "Смартфоны: 3 месяца без наценки",
    description: "Только для смартфонов из списка",
    terms: [3, 6],
    markup: { mode: "table", table: { 3: 0, 6: 900 } },
    priceMinKop: kop(10_000),
    priceMaxKop: kop(200_000),
    downMinBp: 2000,
    downMaxBp: 9000,
    paymentRoundKop: 10_000,
    appliesTo: "selected",
  },
  holiday: {
    name: "К Ураза-байраму",
    description: "Включаем на праздники",
    terms: [3, 6],
    markup: { mode: "table", table: { 3: 300, 6: 800 } },
    priceMinKop: kop(5_000),
    priceMaxKop: kop(300_000),
    downMinBp: 1000,
    downMaxBp: 9000,
    paymentRoundKop: 10_000,
    isActive: false,
  },
};

const FURNITURE_TARIFFS: Record<string, TariffInput> = {
  main: {
    name: "Мебель",
    description: "Вся мебель — до 2 лет",
    terms: [6, 12, 18, 24],
    markup: { mode: "per_month", perMonthBp: 150 },
    priceMinKop: kop(5_000),
    priceMaxKop: kop(1_000_000),
    downMinBp: 2000,
    downMaxBp: 9000,
    paymentRoundKop: 10_000,
  },
  kitchens: {
    name: "Кухни на заказ",
    description: "Первый взнос побольше: с него начинаем изготовление",
    terms: [6, 12, 18],
    markup: { mode: "linear", baseBp: 500, perMonthBp: 120 },
    priceMinKop: kop(50_000),
    priceMaxKop: kop(1_000_000),
    downMinBp: 3000,
    downMaxBp: 9000,
    paymentRoundKop: 10_000,
    appliesTo: "selected",
  },
};

const HOME_TARIFFS: Record<string, TariffInput> = {
  main: {
    name: "Основные",
    description: "Наценка — твёрдой суммой, зависит от цены",
    terms: [3, 6],
    markup: {
      mode: "price_ranges",
      ranges: [
        { fromKop: kop(3_000), toKop: kop(20_000), amountsKop: { 3: kop(1_000), 6: kop(2_000) } },
        { fromKop: kop(20_001), toKop: kop(60_000), amountsKop: { 3: kop(3_000), 6: kop(5_500) } },
      ],
    },
    priceMinKop: kop(3_000),
    priceMaxKop: kop(60_000),
    downMinBp: 1000,
    downMaxBp: 9000,
    paymentRoundKop: 5_000,
  },
};

// ---------------------------------------------------------------- магазин

interface Store {
  owner: Person;
  name: string;
  inn: string;
  address: string;
  phone: string;
  tariffs: Record<string, TariffInput>;
  items: Item[];
  /** Товары — загрузкой из Excel (видна «История загрузок»), иначе по одному. */
  viaExcel: boolean;
}

interface Product {
  id: string;
  title: string;
  priceKop: number;
}

async function createTariffs(token: string, tariffs: Record<string, TariffInput>) {
  const ids: Record<string, string> = {};
  for (const [key, body] of Object.entries(tariffs)) {
    const created = await call<{ id: string }>("POST", "/org/tariffs", body, token);
    ids[key] = created.id;
  }
  return ids;
}

async function importExcel(token: string, items: Item[]): Promise<void> {
  const rows = [
    ["Название", "Цена", "Артикул", "Наличие", "Рассрочка", "Штрихкод", "Описание"],
    ...items.map((i) => [
      i.title,
      i.rub,
      i.sku ?? "",
      { in_stock: "в наличии", on_order: "под заказ", out: "нет" }[i.stock ?? "in_stock"],
      i.installment === false ? "нет" : "да",
      i.barcode ?? "",
      i.description ?? "",
    ]),
  ];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), "Товары");
  const bytes = XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;
  const uploaded = await call<{ id: string; needsMapping: boolean; stats: { create: number } }>(
    "POST",
    "/org/imports",
    { fileName: "Прайс Электроника Назрань.xlsx", contentBase64: bytes.toString("base64") },
    token,
  );
  if (uploaded.needsMapping) throw new Error("загрузка: колонки не узнаны");
  let state = await call<{ status: string }>(
    "POST",
    `/org/imports/${uploaded.id}/apply`,
    { includePriceJumps: false, includeSameTitle: false },
    token,
  );
  for (let i = 0; i < 60 && state.status === "importing"; i++) {
    await new Promise((r) => setTimeout(r, 500));
    state = await call("GET", `/org/imports/${uploaded.id}`, undefined, token);
  }
  if (state.status !== "done") throw new Error(`загрузка не завершилась: ${state.status}`);
  console.log(`  из Excel: ${uploaded.stats.create} товаров`);
}

async function listProducts(token: string): Promise<Product[]> {
  const res = await call<{ items: Product[] }>(
    "GET",
    "/org/products?filter=all&limit=200",
    undefined,
    token,
  );
  return res.items;
}

async function seedStore(store: Store, db: pg.Client) {
  console.log(`== ${store.name}`);
  const bare = await login(store.owner);
  const { org } = await call<{ org: { id: string } }>(
    "POST",
    "/orgs",
    { kind: "store", name: store.name, inn: store.inn, address: store.address, phone: store.phone },
    bare,
  );
  const token = await asOrg(bare, org.id);
  const tariffIds = await createTariffs(token, store.tariffs);
  console.log(`  условий: ${Object.keys(tariffIds).length}`);

  const byTitle = new Map<string, string>();
  if (store.viaExcel) {
    await importExcel(token, store.items);
    for (const p of await listProducts(token)) byTitle.set(p.title, p.id);
  } else {
    for (const item of store.items) {
      const created = await call<Product>(
        "POST",
        "/org/products",
        {
          title: item.title,
          priceKop: kop(item.rub),
          sku: item.sku ?? null,
          barcode: item.barcode ?? null,
          description: item.description ?? null,
          stockStatus: item.stock ?? "in_stock",
          installmentEnabled: item.installment ?? true,
        },
        token,
      );
      byTitle.set(item.title, created.id);
    }
    console.log(`  товаров по одному: ${store.items.length}`);
  }
  const idOf = (item: Item) => {
    const id = byTitle.get(item.title);
    if (id === undefined) throw new Error(`товар не найден: ${item.title}`);
    return id;
  };

  let photos = 0;
  for (const item of store.items) {
    if (!item.photo) continue;
    const ready = await photo(item.photo);
    if (ready === null) continue;
    await call("POST", `/org/products/${idOf(item)}/photos`, ready, token);
    photos++;
  }
  console.log(`  фото: ${photos}`);

  for (const [key, tariffId] of Object.entries(tariffIds)) {
    const ids = store.items.filter((i) => i.special === key).map(idOf);
    if (ids.length > 0) {
      await call("PUT", `/org/tariffs/${tariffId}/products`, { productIds: ids }, token);
      console.log(`  в особых условиях «${store.tariffs[key]?.name}»: ${ids.length}`);
    }
  }

  const hidden = store.items.filter((i) => i.hidden).map(idOf);
  if (hidden.length > 0) {
    await call("POST", "/org/products/bulk", { ids: hidden, action: { kind: "hide" } }, token);
  }
  const archived = store.items.filter((i) => i.archived).map(idOf);
  if (archived.length > 0) {
    await call("POST", "/org/products/bulk", { ids: archived, action: { kind: "archive" } }, token);
  }

  await db.query("update users set display_name = $2 where phone = $1", [
    store.owner.phone,
    store.owner.name,
  ]);
  return { id: org.id, token };
}

// ---------------------------------------------------------------- клиенты (E1.3)

interface ClientSeed {
  lastName: string;
  firstName: string;
  middleName?: string;
  birthDate?: string;
  phone: string;
  /** Выдуманный паспорт: серия 0000 не выдаётся, номера 1001xx — подряд. */
  passport?: { series: string; number: string };
  address?: string;
  note?: string;
}

const CLIENTS_ELECTRO: ClientSeed[] = [
  {
    lastName: DEMO_BUYERS.kotiev.lastName,
    firstName: DEMO_BUYERS.kotiev.firstName,
    middleName: "Магомедович",
    birthDate: "1990-05-01",
    phone: DEMO_BUYERS.kotiev.phone,
    passport: DEMO_BUYERS.kotiev.passport,
    address: "Назрань, ул. Выдуманная, 1",
    note: "Платит наличными по пятницам",
  },
  {
    lastName: DEMO_BUYERS.evloeva.lastName,
    firstName: DEMO_BUYERS.evloeva.firstName,
    middleName: "Ахмедовна",
    phone: DEMO_BUYERS.evloeva.phone,
    passport: DEMO_BUYERS.evloeva.passport,
  },
  { lastName: "Галаев", firstName: "Руслан", phone: "+79380000103" },
  {
    lastName: DEMO_BUYERS.gazikov.lastName,
    firstName: DEMO_BUYERS.gazikov.firstName,
    phone: DEMO_BUYERS.gazikov.phone,
    passport: DEMO_BUYERS.gazikov.passport,
    note: "Фамилия с палочкой — ищется и как «Гiазиков», и как «Г1азиков»",
  },
  { lastName: "Мальсагова", firstName: "Лейла", phone: "+79380000105" },
  {
    lastName: DEMO_BUYERS.akhilgova.lastName,
    firstName: DEMO_BUYERS.akhilgova.firstName,
    middleName: "Ахмедовна",
    birthDate: "1993-07-14",
    phone: DEMO_BUYERS.akhilgova.phone,
    passport: DEMO_BUYERS.akhilgova.passport,
    note: "Договор ждёт её подтверждения в приложении",
  },
];

const CLIENTS_FURNITURE: ClientSeed[] = [
  {
    lastName: DEMO_BUYERS.barakhoev.lastName,
    firstName: DEMO_BUYERS.barakhoev.firstName,
    birthDate: "1985-11-20",
    phone: DEMO_BUYERS.barakhoev.phone,
    passport: DEMO_BUYERS.barakhoev.passport,
    address: "Магас, ул. Придуманная, 7",
  },
  { lastName: "Хамхоева", firstName: "Мадина", phone: "+79380000202" },
];

const CLIENTS_HOME: ClientSeed[] = [
  { lastName: "Аушев", firstName: "Ибрагим", phone: "+79380000301", note: "Ждёт диван под заказ" },
];

async function seedClients(token: string, clients: ClientSeed[]) {
  for (const c of clients) {
    await call("POST", "/org/clients", c, token);
  }
}

// ---------------------------------------------------------------- договоры (E1.4)

/** Клиент с просрочкой в «Электронике»: старый договор «из тетради», платёж 40 дней назад. */
const OVERDUE_CLIENT: ClientSeed = {
  lastName: "Цечоев",
  firstName: "Беслан",
  phone: "+79380000106",
  passport: { series: "0000", number: "100106" },
  note: "Старый договор из тетради — платёж просрочен",
};

/** Первый платёж — по правилу CONTRACTS.firstDue (04 §5). */
function firstDue(): string {
  return defaultFirstDue(businessToday());
}

/**
 * Оформление договоров через API, как в кабинете: черновик по первым
 * условиям магазина, «клиент видел товар», подтверждение кодом (провайдер
 * dev), взнос наличными. Общие для договоров «Электроники» и «Мебели».
 */
async function contractTools(token: string) {
  const tariffs = await call<{ items: { id: string; isActive: boolean; terms: number[] }[] }>(
    "GET",
    "/org/tariffs",
    undefined,
    token,
  );
  const tariff = tariffs.items.find((x) => x.isActive && x.terms.includes(6)) ?? tariffs.items[0];
  if (!tariff) throw new Error("нет условий рассрочки для договоров");
  const clients = await call<{ items: { id: string; lastName: string }[] }>(
    "GET",
    "/org/clients",
    undefined,
    token,
  );
  const byName = (last: string) => {
    const c = clients.items.find((x) => x.lastName === last);
    if (!c) throw new Error(`нет клиента ${last}`);
    return c.id;
  };
  const products = await listProducts(token);
  const goods = (title: string) => {
    const p = products.find((x) => x.title.startsWith(title)) ?? products[0];
    if (!p) throw new Error("нет товаров");
    return { productId: p.id, name: p.title, qty: 1, unitPriceKop: p.priceKop };
  };
  const draft = async (personId: string, item: ReturnType<typeof goods>, term = 6) => {
    const q = await call<{ options: { ok: boolean; quote?: { downKop: number } }[] }>(
      "POST",
      `/org/tariffs/${tariff.id}/quote`,
      { priceKop: item.unitPriceKop, termMonths: term },
      token,
    );
    const downKop = q.options[0]?.quote?.downKop ?? 0;
    return call<{ id: string; number: string }>(
      "POST",
      "/org/contracts",
      {
        personId,
        tariffId: tariff.id,
        items: [item],
        termMonths: term,
        downKop,
        firstDueDate: firstDue(),
        clauses: [],
      },
      token,
    );
  };
  const freeze = async (id: string) => {
    await call("POST", `/org/contracts/${id}/goods-inspected`, undefined, token);
    await call("POST", `/org/contracts/${id}/sign/start`, undefined, token);
  };

  /** Клиент подтвердил кодом (провайдер dev), взнос наличными — договор действует. */
  const activate = async (id: string) => {
    await freeze(id);
    const start = await call<{ otpId: string; devCode?: string }>(
      "POST",
      `/org/contracts/${id}/confirm/start`,
      undefined,
      token,
    );
    if (!start.devCode)
      throw new Error("нет devCode подтверждения: API должен работать с NODE_ENV=development");
    await call(
      "POST",
      `/org/contracts/${id}/confirm/verify`,
      { otpId: start.otpId, code: start.devCode },
      token,
    );
    await call("POST", `/org/contracts/${id}/activate`, { downPaymentMethod: "cash" }, token, {
      "idempotency-key": crypto.randomUUID(),
    });
  };

  return { draft, activate, freeze, byName, goods, tariff };
}

/**
 * Договоры «Электроники» в разных состояниях — через API, как в кабинете:
 * черновик, ждёт подтверждения, действует (взнос наличными), отменён; плюс
 * просроченный договор из тетради (SQL, как будущий импорт) — у клиента в
 * мастере видна плашка «просрочка».
 */
async function seedContracts(token: string, orgId: string, db: pg.Client) {
  const { draft, activate, freeze, byName, goods, tariff } = await contractTools(token);
  // Действует: клиент подтвердил кодом, взнос наличными.
  const active = await draft(byName("ГӀазиков"), goods("Samsung"));
  await activate(active.id);
  // Ждёт подтверждения: условия зафиксированы, PDF готов.
  const waiting = await draft(byName("Евлоева"), goods("Xiaomi"), tariff.terms[0]);
  await freeze(waiting.id);
  // Ждёт подтверждения в приложении (E1.6г): вход /demo/buyer-confirm → «Подтверждаю».
  const forApp = await draft(byName("Ахильгова"), goods("Samsung"));
  await freeze(forApp.id);
  // Черновик.
  await draft(byName("Котиев"), goods("Apple"), tariff.terms.at(-1));
  // Отменён: клиент передумал.
  const cancelled = await draft(byName("Евлоева"), goods("Холодильник"));
  await call(
    "POST",
    `/org/contracts/${cancelled.id}/cancel`,
    { reason: "Клиент передумал" },
    token,
  );

  // Просрочка: клиент и договор из тетради (платёж 40 дней назад не оплачен).
  await call("POST", "/org/clients", OVERDUE_CLIENT, token);
  const owner = await db.query<{ user_id: string }>(
    "select user_id from org_members where org_id = $1 and role = 'owner'",
    [orgId],
  );
  const overdueClient = await db.query<{ id: string }>(
    "select person_id as id from org_clients where org_id = $1 and phone = $2",
    [orgId, OVERDUE_CLIENT.phone],
  );
  await db.query("begin");
  await db.query(
    `with c as (
       insert into contracts (org_id, number, person_id, created_by, source, status, tariff_snapshot,
         cash_price, down_payment, financed_amount, markup_amount, total_price, installments_total,
         term_months, payment_day, first_due_date, remaining_total, activated_at, signed_on)
       values ($1, 'Т-000017', $2, $3, 'import', 'active', '{}', 2000000, 400000, 1600000, 200000,
         2200000, 1800000, 3, 5, $4::date - 40, 1800000, now() - interval '70 days', $4::date - 70)
       returning id)
     -- direct-write: демо — договор «из тетради» (как будущий импорт), в той же транзакции
     insert into installments (contract_id, seq, due_date, amount)
     select c.id, s.seq, $4::date - 40 + (s.seq - 1) * 30, 600000 from c, generate_series(1, 3) as s(seq)`,
    // Сегодня — бизнес-день (BUSINESS_TIME), а не день сервера в США.
    [orgId, overdueClient.rows[0]?.id, owner.rows[0]?.user_id, businessToday()],
  );
  await db.query("commit");
  console.log("== договоры: действует, ждёт подтверждения, черновик, отменён; Цечоев — просрочка");

  // Платежи (E1.5): договор с платежом сегодня, частичная оплата и просрочка,
  // «я оплатил» со скриншотом, касса двух сотрудников.
  const dueToday = await draft(byName("Котиев"), goods("Холодильник"));
  await activate(dueToday.id);
  const partial = await draft(byName("Евлоева"), goods("Apple"));
  await activate(partial.id);
  // График «сегодня»: первый платёж — сегодня по бизнес-поясу.
  const days = daysBetween(businessToday(), firstDue());
  await shiftSchedule(db, dueToday.id, -days);
  // Кассир принял часть первого платежа, потом прошло 40 дней — частичная просрочка.
  // Кассир уже входил в этом сиде: лимит «код раз в минуту» сиду не нужен.
  await db.query("delete from otp_codes where phone = $1", [PEOPLE.cashier.phone]);
  const cashier = await asOrg(await login(PEOPLE.cashier), orgId);
  await call(
    "POST",
    `/org/contracts/${partial.id}/payments`,
    { amountKop: 300_000, method: "cash" },
    cashier,
    {
      "idempotency-key": crypto.randomUUID(),
    },
  );
  await shiftSchedule(db, partial.id, -days - 40);
  // Владелец принял платёж по договору из тетради (Цечоев): просрочка меньше, но есть.
  const imported = await db.query<{ id: string }>(
    "select id from contracts where org_id = $1 and number = 'Т-000017'",
    [orgId],
  );
  await call(
    "POST",
    `/org/contracts/${imported.rows[0]?.id}/payments`,
    { amountKop: 600_000, method: "card_transfer" },
    token,
    { "idempotency-key": crypto.randomUUID() },
  );
  // «Я оплатил»: ГӀазиков вошёл в приложение клиента и прислал скриншот перевода.
  const buyer = CLIENTS_ELECTRO.find((c) => c.lastName === "ГӀазиков");
  if (!buyer) throw new Error("нет ГӀазикова");
  const buyerToken = await loginClient(DEMO_BUYERS.gazikov);
  const card = await call<{ schedule: { amountKop: number }[] }>(
    "GET",
    `/org/contracts/${active.id}`,
    undefined,
    token,
  );
  await call(
    "POST",
    `/me/contracts/${active.id}/payment-claims`,
    {
      amountKop: card.schedule[0]?.amountKop ?? 100_000,
      method: "card_transfer",
      paidOn: businessToday(),
      comment: "Перевёл с карты жены",
      screenshot: (await transferScreenshot()).toString("base64"),
    },
    buyerToken,
    { "idempotency-key": crypto.randomUUID() },
  );
  await db.query("select public.app_overdue_nightly()");
  console.log(
    "== платежи: Котиев — платёж сегодня, Евлоева — частично и просрочка, ГӀазиков — «я оплатил», касса владельца и кассира",
  );
}

/**
 * «Мебель Магас» (E1.6): у Котиева рассрочка и здесь — в приложении покупателя
 * две рассрочки в двух магазинах; Барахоев оплатил свою полностью — закрытая.
 */
async function seedFurnitureContracts(token: string, db: pg.Client) {
  const { draft, activate, byName, goods } = await contractTools(token);
  const kotiev = await draft(byName(DEMO_BUYERS.kotiev.lastName), goods("Диван"));
  await activate(kotiev.id);
  const closed = await draft(byName(DEMO_BUYERS.barakhoev.lastName), goods("Обеденная"));
  await activate(closed.id);
  const card = await call<{ remainingKop: number }>(
    "GET",
    `/org/contracts/${closed.id}`,
    undefined,
    token,
  );
  // Принял весь остаток сразу (можно больше очередного платежа, но не больше остатка).
  await call(
    "POST",
    `/org/contracts/${closed.id}/payments`,
    { amountKop: card.remainingKop, method: "cash" },
    token,
    { "idempotency-key": crypto.randomUUID() },
  );
  await db.query("select public.app_overdue_nightly()");
  console.log("== Мебель Магас: Котиев — вторая рассрочка, Барахоев — оплачена полностью");
}

/** Реквизиты для оплаты (E1.6): покупатель видит их в «Как оплатить». */
async function seedPaymentDetails(electroToken: string, furnitureToken: string) {
  await call(
    "PUT",
    "/org/payment-details",
    {
      sbpPhone: PEOPLE.electroOwner.phone,
      sbpBank: "Т-Банк",
      recipient: "Ибрагим М.",
      cardNumber: "2200000000001234",
      cashAddress: null,
      cashHours: "9:00–19:00, без выходных",
      note: "В комментарии к переводу укажите номер договора и фамилию",
    },
    electroToken,
  );
  await call(
    "PUT",
    "/org/payment-details",
    {
      sbpPhone: PEOPLE.furnitureOwner.phone,
      sbpBank: "Сбербанк",
      recipient: "Магомед Ц.",
      cardNumber: null,
      cashAddress: null,
      cashHours: "10:00–18:00, кроме пятницы",
      note: null,
    },
    furnitureToken,
  );
  console.log("== реквизиты для оплаты: Электроника Назрань, Мебель Магас");
}

/** Сдвинуть график договора на days дней (демо: «прошло время»), мимо заморозки. */
async function shiftSchedule(db: pg.Client, contractId: string, days: number) {
  await db.query("begin");
  await db.query("set local session_replication_role = replica");
  // direct-write: демо — «прошло время», мимо заморозки графика; только база демо.
  await db.query("update installments set due_date = due_date + $2::int where contract_id = $1", [
    contractId,
    days,
  ]);
  await db.query("update contracts set first_due_date = first_due_date + $2::int where id = $1", [
    contractId,
    days,
  ]);
  await db.query("commit");
}

/**
 * Вход в приложение покупателя (код dev) и подтверждение личности на этом
 * входе — 4 последние цифры паспорта (D-079), как сделал бы человек.
 */
async function loginClient(buyer: {
  phone: string;
  passport: { number: string };
}): Promise<string> {
  const phone = buyer.phone;
  const start = await call<{ otpId: string; devCode?: string }>("POST", "/auth/otp/start", {
    phone,
  });
  if (!start.devCode) throw new Error("нет devCode: API должен работать с NODE_ENV=development");
  const verified = await call<{ accessToken: string }>("POST", "/auth/otp/verify", {
    otpId: start.otpId,
    code: start.devCode,
    app: "client",
  });
  await call(
    "POST",
    "/me/identity",
    { passportTail: buyer.passport.number.slice(-4) },
    verified.accessToken,
  );
  return verified.accessToken;
}

/** «Скриншот перевода» — выдуманная картинка: зелёная плашка с суммой. */
async function transferScreenshot(): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="640">
    <rect width="360" height="640" fill="#f4f4f4"/>
    <rect x="24" y="200" width="312" height="200" rx="24" fill="#007a5c"/>
    <text x="180" y="290" font-size="28" fill="#fff" text-anchor="middle" font-family="sans-serif">Перевод выполнен</text>
    <text x="180" y="340" font-size="20" fill="#fff" text-anchor="middle" font-family="sans-serif">Демо: выдуманный скриншот</text>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 70 }).toBuffer();
}

// ---------------------------------------------------------------- запуск

const db = new pg.Client({ connectionString: ADMIN_URL });
await db.connect();
try {
  const electroStore = await seedStore(
    {
      owner: PEOPLE.electroOwner,
      name: DEMO_STORES.electronics,
      inn: "0608000001",
      address: "Назрань, пр. Базоркина, 12",
      phone: "+79000001001",
      tariffs: ELECTRONICS_TARIFFS,
      items: ELECTRONICS,
      viaExcel: true,
    },
    db,
  );
  const furnitureStore = await seedStore(
    {
      owner: PEOPLE.furnitureOwner,
      name: DEMO_STORES.furniture,
      inn: "0606000002",
      address: "Магас, ул. Зязикова, 8",
      phone: "+79000001002",
      tariffs: FURNITURE_TARIFFS,
      items: FURNITURE,
      viaExcel: false,
    },
    db,
  );
  const homeStore = await seedStore(
    {
      owner: PEOPLE.homeOwner,
      name: DEMO_STORES.home,
      inn: "0605000003",
      address: "Карабулак, ул. Джабагиева, 21",
      phone: "+79000001003",
      tariffs: HOME_TARIFFS,
      items: HOME,
      viaExcel: false,
    },
    db,
  );

  const electro = electroStore.id;
  const furniture = furnitureStore.id;
  const home = homeStore.id;

  // Сотрудники: войти один раз (так появляется пользователь), роль — SQL.
  const staff: [Person, string, string][] = [
    [PEOPLE.seller, electro, "manager"],
    [PEOPLE.seller, furniture, "manager"],
    [PEOPLE.cashier, electro, "cashier"],
    [PEOPLE.viewer, electro, "viewer"],
  ];
  for (const person of new Set(staff.map(([p]) => p))) {
    await login(person);
    await db.query("update users set display_name = $2 where phone = $1", [
      person.phone,
      person.name,
    ]);
  }
  for (const [person, orgId, role] of staff) {
    await db.query(
      `insert into org_members (org_id, user_id, role, status, invited_by)
       select $1, u.id, $3, 'active', (select m.user_id from org_members m where m.org_id = $1 and m.role = 'owner')
         from users u where u.phone = $2`,
      [orgId, person.phone, role],
    );
  }
  console.log(`== сотрудники: ${staff.length}`);

  // Админ платформы: роль и секрет второго шага — как команда admin-totp на
  // сервере; дальше — настоящий вход: код SMS, код из приложения (в демо
  // сервер показывает его на экране), решения через API админки.
  // «Дом и уют Карабулак» остаётся «На проверке» — его подтверждают в демо.
  const box = new SecretBox(parseDataKey(process.env.DATA_ENCRYPTION_KEY ?? ""));
  const pool = new pg.Pool({ connectionString: ADMIN_URL, max: 1 });
  try {
    await enrollAdmin(pool, box, PEOPLE.admin.phone, "superadmin");
  } finally {
    await pool.end();
  }
  await db.query("update users set display_name = $2 where phone = $1", [
    PEOPLE.admin.phone,
    PEOPLE.admin.name,
  ]);
  const adminToken = await login(PEOPLE.admin);
  const { code } = await call<{ code: string }>(
    "GET",
    "/auth/second-step/demo-code",
    undefined,
    adminToken,
  );
  await call("POST", "/auth/second-step", { code }, adminToken);
  for (const orgId of [electro, furniture]) {
    await call("POST", `/admin/orgs/${orgId}/review`, { action: "approve" }, adminToken);
  }
  console.log(
    `== админ ${PEOPLE.admin.phone}; проверены: Электроника Назрань, Мебель Магас; на проверке — ${home ? "Дом и уют Карабулак" : ""}`,
  );

  // Клиенты: у каждого магазина свои; Котиев — клиент двух магазинов (Мебель
  // Магас добавила его по паспорту и фамилии, как в кабинете).
  await seedClients(electroStore.token, CLIENTS_ELECTRO);
  await seedClients(furnitureStore.token, CLIENTS_FURNITURE);
  await seedClients(homeStore.token, CLIENTS_HOME);
  await call(
    "POST",
    "/org/clients/link",
    {
      phone: DEMO_BUYERS.kotiev.phone,
      lastName: DEMO_BUYERS.kotiev.lastName,
      passport: DEMO_BUYERS.kotiev.passport,
    },
    furnitureStore.token,
  );
  console.log(
    `== клиенты: ${CLIENTS_ELECTRO.length + CLIENTS_FURNITURE.length + CLIENTS_HOME.length}, Котиев — у двух магазинов`,
  );

  await seedContracts(electroStore.token, electro, db);
  await seedFurnitureContracts(furnitureStore.token, db);
  await seedPaymentDetails(electroStore.token, furnitureStore.token);
  // Приглашение, которое ждёт ответа (E1.8): /demo/invited → «Вас пригласили» → «Принять».
  await call(
    "POST",
    "/org/staff/invites",
    { phone: PEOPLE.invited.phone, role: "cashier", name: PEOPLE.invited.name },
    electroStore.token,
  );
  console.log("== приглашение: Амина Гагиева — кассиром в «Электронику»");
} finally {
  await db.end();
}
