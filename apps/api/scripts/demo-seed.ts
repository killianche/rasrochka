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
import { businessToday, contractNumber, daysBetween, defaultFirstDue } from "@rasrochka/rules";
import pg from "pg";
import sharp from "sharp";
import * as XLSX from "xlsx";
import { sampleBook } from "../src/client-import/sample";
import { parseDataKey, SecretBox } from "../src/crypto/secret-box";
import { DEMO_BUYERS, DEMO_PEOPLE, DEMO_STORES, type DemoPerson } from "../src/demo/people";
import { enrollAdmin } from "./admin-totp";
import { BIG_CONTRACTS, bigClients, bigPlan } from "./demo-big-store";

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

/**
 * Вход сида — не попытка человека: убираем код из счёта лимитов сразу (как шаг 6
 * reset.sh в конце). Иначе сид упирается в лимит 10 входов в час с одного адреса
 * (IP_LIMITS): с сотрудниками «Большого магазина» входов стало больше десяти.
 */
async function forgetOtp(otpId: string) {
  await db.query("delete from otp_codes where id = $1 and purpose = 'login'", [otpId]);
}

async function login(person: Person, app: "business" | "client" = "business"): Promise<string> {
  const start = await call<{ otpId: string; devCode?: string }>("POST", "/auth/otp/start", {
    phone: person.phone,
  });
  if (!start.devCode) throw new Error("нет devCode: API должен работать с NODE_ENV=development");
  const verified = await call<{ accessToken: string }>("POST", "/auth/otp/verify", {
    otpId: start.otpId,
    code: start.devCode,
    app,
  });
  await forgetOtp(start.otpId);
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

/** Бренд из названия — фильтр «Бренд» витрины (D-114) ищет его в характеристиках. */
const BRANDS = [
  "Samsung",
  "Apple",
  "Xiaomi",
  "Lenovo",
  "LG",
  "Haier",
  "Atlant",
  "Indesit",
  "Ballu",
  "Dyson",
  "Gefest",
  "Ariston",
  "Janome",
];

function attributesOf(title: string): { name: string; value: string }[] {
  const brand = BRANDS.find((b) => new RegExp(`(^|\\s)${b}(\\s|,|$)`).test(title));
  const rows = (ATTRS[title] ?? []).map(([name, value]) => ({ name, value }));
  return brand ? [{ name: "Бренд", value: brand }, ...rows] : rows;
}

/** Характеристики демо-товаров (итерация 2 витрины, 0053): название → строки. */
const ATTRS: Record<string, [string, string][]> = {
  "Samsung Galaxy A55 8/256 ГБ, тёмно-синий": [
    ["Память", "256 ГБ"],
    ["Оперативная память", "8 ГБ"],
    ["Экран", "6,6″, Super AMOLED, 120 Гц"],
    ["Камера", "50 + 12 + 5 Мп"],
    ["Аккумулятор", "5000 мА·ч"],
    ["Защита", "IP67"],
    ["Цвет", "тёмно-синий"],
    ["Гарантия", "1 год"],
  ],
  "Samsung Galaxy S24 8/256 ГБ, серый": [
    ["Память", "256 ГБ"],
    ["Оперативная память", "8 ГБ"],
    ["Экран", "6,2″, Dynamic AMOLED 2X"],
    ["Камера", "50 + 12 + 10 Мп, зум ×3"],
    ["Аккумулятор", "4000 мА·ч"],
    ["Цвет", "серый"],
    ["Гарантия", "1 год"],
  ],
  "Apple iPhone 15 128 ГБ, чёрный": [
    ["Память", "128 ГБ"],
    ["Экран", "6,1″, Super Retina XDR"],
    ["Камера", "48 + 12 Мп"],
    ["Разъём", "USB-C"],
    ["Цвет", "чёрный"],
    ["Гарантия", "1 год"],
  ],
  "Apple iPhone 13 128 ГБ, белый": [
    ["Память", "128 ГБ"],
    ["Экран", "6,1″, OLED"],
    ["Камера", "12 + 12 Мп"],
    ["Цвет", "белый"],
    ["Гарантия", "1 год"],
  ],
  "Xiaomi Redmi Note 13 8/256 ГБ": [
    ["Память", "256 ГБ"],
    ["Оперативная память", "8 ГБ"],
    ["Экран", "6,67″, AMOLED, 120 Гц"],
    ["Камера", "108 Мп"],
    ["Аккумулятор", "5000 мА·ч"],
    ["Гарантия", "1 год"],
  ],
  "Samsung Galaxy A54 8/128 ГБ": [
    ["Память", "128 ГБ"],
    ["Оперативная память", "8 ГБ"],
    ["Экран", "6,4″, Super AMOLED"],
    ["Камера", "50 Мп"],
    ["Гарантия", "1 год"],
  ],
  "Планшет Samsung Galaxy Tab A9+ 64 ГБ": [
    ["Память", "64 ГБ"],
    ["Экран", "11″, 90 Гц"],
    ["Связь", "Wi-Fi"],
    ["Аккумулятор", "7040 мА·ч"],
    ["Гарантия", "1 год"],
  ],
  "Ноутбук Lenovo IdeaPad Slim 3, 15,6″, 16/512 ГБ": [
    ["Экран", "15,6″, Full HD"],
    ["Процессор", "AMD Ryzen 5 7520U"],
    ["Оперативная память", "16 ГБ"],
    ["Накопитель", "SSD 512 ГБ"],
    ["Вес", "1,6 кг"],
    ["Гарантия", "1 год"],
  ],
  "Телевизор LG 55″ 4K Smart TV": [
    ["Диагональ", "55″ (139 см)"],
    ["Разрешение", "4K UHD"],
    ["Smart TV", "webOS"],
    ["Голосовое управление", "есть"],
    ["Крепление", "настенное в комплекте"],
    ["Гарантия", "1 год"],
  ],
  "Телевизор Haier 43″ Smart TV": [
    ["Диагональ", "43″ (109 см)"],
    ["Разрешение", "Full HD"],
    ["Smart TV", "Android TV"],
    ["Гарантия", "1 год"],
  ],
  "Холодильник Atlant ХМ-4024, двухкамерный": [
    ["Объём", "320 л"],
    ["Камеры", "две"],
    ["Система разморозки", "Капельная"],
    ["Высота", "186 см"],
    ["Класс энергопотребления", "A"],
    ["Гарантия", "3 года"],
  ],
  "Холодильник LG GA-B509, No Frost": [
    ["Объём", "419 л"],
    ["Система разморозки", "No Frost"],
    ["Высота", "203 см"],
    ["Класс энергопотребления", "A+"],
    ["Цвет", "белый"],
    ["Гарантия", "1 год"],
  ],
  "Холодильник Side-by-Side Haier HRF-541": [
    ["Объём", "541 л"],
    ["Двери", "четыре"],
    ["Система разморозки", "No Frost"],
    ["Класс энергопотребления", "A+"],
    ["Гарантия", "1 год"],
  ],
  "Стиральная машина LG F2J3, 6 кг": [
    ["Загрузка", "6 кг"],
    ["Отжим", "до 1200 об/мин"],
    ["Двигатель", "инверторный, прямой привод"],
    ["Глубина", "44 см"],
    ["Гарантия", "10 лет на двигатель"],
  ],
  "Стиральная машина Indesit, 7 кг": [
    ["Загрузка", "7 кг"],
    ["Отжим", "до 1000 об/мин"],
    ["Глубина", "54 см"],
    ["Гарантия", "1 год"],
  ],
  "Сплит-система Ballu, до 25 м²": [
    ["Площадь", "до 25 м²"],
    ["Режимы", "охлаждение, обогрев"],
    ["Шум", "24 дБ"],
    ["Гарантия", "3 года"],
  ],
  "Микроволновая печь Samsung, 23 л": [
    ["Объём", "23 л"],
    ["Мощность", "800 Вт"],
    ["Гриль", "есть"],
    ["Гарантия", "1 год"],
  ],
  "Пылесос Dyson V12, беспроводной": [
    ["Тип", "беспроводной, вертикальный"],
    ["Работа от батареи", "до 60 минут"],
    ["Контейнер", "0,35 л"],
    ["Вес", "2,2 кг"],
    ["Гарантия", "2 года"],
  ],
  "Газовая плита Gefest, 4 конфорки": [
    ["Конфорки", "4 газовые"],
    ["Духовка", "газовая, 52 л"],
    ["Ширина", "50 см"],
    ["Гарантия", "2 года"],
  ],
  "Водонагреватель Ariston, 80 л": [
    ["Объём", "80 л"],
    ["Мощность", "1,5 кВт"],
    ["Монтаж", "вертикальный"],
    ["Гарантия", "5 лет на бак"],
  ],
  "Наушники Apple AirPods Pro 2": [
    ["Тип", "беспроводные, внутриканальные"],
    ["Шумоподавление", "активное"],
    ["Работа от батареи", "до 6 часов, с кейсом до 30"],
    ["Разъём", "USB-C"],
    ["Гарантия", "1 год"],
  ],
  "Диван угловой «Мадрид»": [
    ["Материал обивки", "велюр"],
    ["Размеры", "280 × 180 см"],
    ["Спальное место", "200 × 150 см"],
    ["Механизм", "еврокнижка"],
    ["Цвет", "серо-бежевый"],
    ["Гарантия", "18 месяцев"],
  ],
  "Диван прямой «Лондон», трёхместный": [
    ["Материал обивки", "рогожка"],
    ["Размеры", "230 × 95 см"],
    ["Спальное место", "190 × 140 см"],
    ["Гарантия", "18 месяцев"],
  ],
  "Кровать «Амира» 160×200, подъёмный механизм": [
    ["Спальное место", "160 × 200 см"],
    ["Механизм", "подъёмный, с ящиком"],
    ["Материал", "ЛДСП, экокожа"],
    ["Гарантия", "18 месяцев"],
  ],
  "Шкаф-купе «Гранд», 180 см": [
    ["Ширина", "180 см"],
    ["Высота", "240 см"],
    ["Двери", "две, с зеркалом"],
    ["Материал", "ЛДСП"],
    ["Гарантия", "18 месяцев"],
  ],
  "Кухня «Альба», 2,4 м": [
    ["Длина", "2,4 м"],
    ["Фасады", "МДФ, матовые"],
    ["Столешница", "28 мм"],
    ["Гарантия", "2 года"],
  ],
  "Обеденная группа «Ривьера»: стол и 4 стула": [
    ["Стол", "120 × 80 см, раскладной"],
    ["Стулья", "4 шт., мягкие"],
    ["Материал", "массив бука"],
    ["Гарантия", "18 месяцев"],
  ],
  "Матрас ортопедический 160×200": [
    ["Размер", "160 × 200 см"],
    ["Высота", "22 см"],
    ["Пружины", "независимые"],
    ["Жёсткость", "средняя"],
    ["Гарантия", "5 лет"],
  ],
  "Ковёр «Кашан», 2 × 3 м": [
    ["Размер", "2 × 3 м"],
    ["Материал", "полипропилен"],
    ["Ворс", "средний"],
    ["Страна", "Турция"],
  ],
  "Ковёр «Персия», 3 × 4 м": [
    ["Размер", "3 × 4 м"],
    ["Материал", "шерсть"],
    ["Ворс", "средний"],
    ["Страна", "Иран"],
  ],
  "Швейная машина Janome": [
    ["Операции", "15"],
    ["Петля", "полуавтомат"],
    ["Мощность", "45 Вт"],
    ["Гарантия", "2 года"],
  ],
};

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
    name: "Основной",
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
  promo: {
    name: "Акция выходного дня",
    description: "Включаем на время акций",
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
    // Кухни — с поручителем: в фильтре «Без поручителей» (D-125) их нет.
    guarantorsRequired: 1,
  },
};

const HOME_TARIFFS: Record<string, TariffInput> = {
  main: {
    name: "Основной",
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
  sku: string | null;
  barcode: string | null;
  description: string | null;
  stockStatus: string;
  status: string;
  installmentEnabled: boolean;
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
  // WhatsApp магазина (D-101) — тот же номер: покупатель видит кнопку рядом со звонком.
  await call("PUT", "/org/contacts/whatsapp", { whatsapp: store.phone }, token);
  // Город магазина (D-125) — первое слово адреса: фильтр «Город» на витрине.
  const { cities } = await call<{ cities: { id: number; name: string }[] }>(
    "GET",
    "/org/contacts",
    undefined,
    token,
  );
  const city = cities.find((c) => store.address.startsWith(c.name));
  if (city) await call("PUT", "/org/contacts/city", { cityId: city.id }, token);
  const tariffIds = await createTariffs(token, store.tariffs);
  console.log(`  условий: ${Object.keys(tariffIds).length}`);

  const byTitle = new Map<string, string>();
  if (store.viaExcel) {
    await importExcel(token, store.items);
    for (const p of await listProducts(token)) {
      byTitle.set(p.title, p.id);
      // Excel не несёт характеристик — дописываем их, иначе фильтры витрины (D-114) пустые.
      const attributes = attributesOf(p.title);
      if (attributes.length === 0) continue;
      const { id, title, priceKop, sku, barcode, description, stockStatus, status } = p;
      const { installmentEnabled } = p;
      await call(
        "PUT",
        `/org/products/${id}`,
        {
          title,
          priceKop,
          sku,
          barcode,
          description,
          stockStatus,
          status,
          installmentEnabled,
          attributes,
        },
        token,
      );
    }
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
          attributes: attributesOf(item.title),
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
  /** WhatsApp (D-101): у части клиентов — кнопка рядом со звонком. */
  whatsapp?: string;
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
    whatsapp: DEMO_BUYERS.kotiev.phone,
  },
  {
    lastName: DEMO_BUYERS.evloeva.lastName,
    firstName: DEMO_BUYERS.evloeva.firstName,
    middleName: "Ахмедовна",
    phone: DEMO_BUYERS.evloeva.phone,
    passport: DEMO_BUYERS.evloeva.passport,
  },
  // Договоры под возврат и отмену (E1.9): без паспорта договор не оформить (D-075).
  {
    lastName: "Галаев",
    firstName: "Руслан",
    phone: "+79380000103",
    whatsapp: "+79380000193",
    passport: { series: "0000", number: "100103" },
  },
  {
    lastName: DEMO_BUYERS.gazikov.lastName,
    firstName: DEMO_BUYERS.gazikov.firstName,
    phone: DEMO_BUYERS.gazikov.phone,
    passport: DEMO_BUYERS.gazikov.passport,
    note: "Фамилия с палочкой — ищется и как «Гiазиков», и как «Г1азиков»",
  },
  {
    lastName: "Мальсагова",
    firstName: "Лейла",
    phone: "+79380000105",
    passport: { series: "0000", number: "100105" },
  },
  {
    lastName: DEMO_BUYERS.akhilgova.lastName,
    firstName: DEMO_BUYERS.akhilgova.firstName,
    middleName: "Ахмедовна",
    birthDate: "1993-07-14",
    phone: DEMO_BUYERS.akhilgova.phone,
    passport: DEMO_BUYERS.akhilgova.passport,
    note: "Договор ждёт её подтверждения в приложении",
  },
  {
    lastName: DEMO_BUYERS.dzeitov.lastName,
    firstName: DEMO_BUYERS.dzeitov.firstName,
    phone: DEMO_BUYERS.dzeitov.phone,
    passport: DEMO_BUYERS.dzeitov.passport,
    note: "Демо удаления аккаунта: /demo/buyer-delete",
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
  { lastName: "Хамхоева", firstName: "Мадина", phone: "+79380000202", whatsapp: "+79380000202" },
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
  whatsapp: "+79380000106",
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
  // Удалит свой аккаунт (1.22, D-089): /demo/buyer-delete → Профиль → «Удалить аккаунт»;
  // договор и долг остаются у магазина. Ночной сброс возвращает его.
  const deletable = await draft(byName(DEMO_BUYERS.dzeitov.lastName), goods("Xiaomi"));
  await activate(deletable.id);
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
  // Взнос по тетради — тоже платёж (как у «Большого магазина»): иначе «оплачено»
  // на взнос меньше и цена ≠ оплачено + остаток.
  await db.query(
    `insert into payments (org_id, contract_id, amount, paid_on, method, source, status, received_by,
       idempotency_key, kind, confirmed_at, created_at)
     select c.org_id, c.id, c.down_payment, c.signed_on, 'cash', 'import', 'confirmed', c.created_by,
       gen_random_uuid(), 'down_payment', c.activated_at, c.activated_at
       from contracts c where c.org_id = $1 and c.number = 'Т-000017'`,
    [orgId],
  );
  await db.query("commit");
  console.log("== договоры: действует, ждёт подтверждения, черновик, отменён; Цечоев — просрочка");

  // Платежи (E1.5): договор с платежом сегодня, частичная оплата и просрочка,
  // касса двух сотрудников.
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
  // Операции над договором (E1.9): под каждую — свой договор. Галаев — возврат после двух платежей
  // и свежий договор для отмены (первые сутки, без платежей); Мальсагова — простить часть.
  const forReturn = await draft(byName("Галаев"), goods("Стиральная машина LG"));
  await activate(forReturn.id);
  const returnCard = await call<{ schedule: { amountKop: number }[] }>(
    "GET",
    `/org/contracts/${forReturn.id}`,
    undefined,
    token,
  );
  await call(
    "POST",
    `/org/contracts/${forReturn.id}/payments`,
    {
      amountKop:
        (returnCard.schedule[0]?.amountKop ?? 0) + (returnCard.schedule[1]?.amountKop ?? 0),
      method: "cash",
    },
    token,
    { "idempotency-key": crypto.randomUUID() },
  );
  const forForgive = await draft(byName("Мальсагова"), goods("Пылесос Dyson"));
  await activate(forForgive.id);
  const forCancel = await draft(byName("Галаев"), goods("Микроволновая"));
  await activate(forCancel.id);
  await db.query("select public.app_overdue_nightly()");
  console.log(
    "== платежи: Котиев — платёж сегодня, Евлоева — частично и просрочка, касса владельца и кассира",
  );
  console.log(
    "== операции: Галаев — возврат (2 платежа) и отмена (свежий), Мальсагова — простить часть",
  );
}

// ---------------------------------------------------------------- буквы и «Не оформлять» (цикл 10)

/**
 * Клиенты под буквы, которых в магазине не хватило: А — первый платёж сегодня и
 * оплачен в срок, Б — просрочка 12 дн., В — 45 дн., Н — договоров ещё нет.
 */
const MARK_CLIENTS = {
  A: { lastName: "Хамхоева", firstName: "Залина", phone: "+79380000304", number: "100304" },
  B: { lastName: "Мутальева", firstName: "Хадижат", phone: "+79380000301", number: "100301" },
  V: { lastName: "Озиев", firstName: "Магомед", phone: "+79380000302", number: "100302" },
  N: { lastName: "Тумгоев", firstName: "Ислам", phone: "+79380000303", number: "100303" },
} as const;

/** Кому «Не оформлять» в каждом магазине (D-091): видно только сотрудникам магазина. */
const STOPS: Record<string, { lastName: string | null; reason: string; comment: string }> = {
  [DEMO_STORES.electronics]: {
    lastName: "Галаев",
    reason: "documents",
    comment: "Принёс паспорт брата, 2 ноября. Договоры — только с владельцем",
  },
  [DEMO_STORES.furniture]: {
    lastName: MARK_CLIENTS.V.lastName,
    reason: "unpaid",
    comment: "Не платит с сентября, на звонки не отвечает",
  },
  // В «Большом магазине» — первому клиенту с «В».
  [DEMO_STORES.big]: {
    lastName: null,
    reason: "unpaid",
    comment: "Долг 3 месяца, обещания не выполняет",
  },
};

type Letters = { A: number; B: number; V: number; N: number; stop: number };

/**
 * В каждом работающем демо-магазине — клиенты всех вариантов: А, Б, В, Н и ■
 * (цикл 10). Чего не хватило после сида магазина — доводим здесь: клиент,
 * договор через API и «прошло время» (сдвиг графика, как у Цечоева).
 */
async function seedMarks(store: string, token: string, db: pg.Client, offset: number) {
  const list = () =>
    call<{ items: { id: string; lastName: string; mark: { letter: string } }[]; letters: Letters }>(
      "GET",
      "/org/clients",
      undefined,
      token,
    );
  const { letters } = await list();
  const { draft, activate, goods } = await contractTools(token);
  for (const letter of ["A", "B", "V", "N"] as const) {
    if (letters[letter] > 0) continue;
    const c = MARK_CLIENTS[letter];
    const created = await call<{ client: { id: string } }>(
      "POST",
      "/org/clients",
      {
        lastName: c.lastName,
        firstName: c.firstName,
        // Свой номер и паспорт в каждом магазине: паспорт на платформе один (D-074).
        phone: `${c.phone.slice(0, -2)}${String(Number(c.phone.slice(-2)) + offset).padStart(2, "0")}`,
        passport: { series: "0000", number: String(Number(c.number) + offset) },
      },
      token,
    );
    if (letter === "N") continue;
    const contract = await draft(created.client.id, goods("Диван"));
    await activate(contract.id);
    const card = await call<{ schedule: { dueDate: string }[] }>(
      "GET",
      `/org/contracts/${contract.id}`,
      undefined,
      token,
    );
    const first = card.schedule[0]?.dueDate ?? businessToday();
    if (letter === "A") {
      // Первый платёж — сегодня, и он оплачен сегодня: наступивший, вовремя.
      await shiftSchedule(
        db,
        contract.id,
        Math.round((Date.parse(businessToday()) - Date.parse(first)) / 86_400_000),
      );
      const fresh = await call<{ schedule: { amountKop: number }[] }>(
        "GET",
        `/org/contracts/${contract.id}`,
        undefined,
        token,
      );
      await call(
        "POST",
        `/org/contracts/${contract.id}/payments`,
        { amountKop: fresh.schedule[0]?.amountKop ?? 0, method: "cash" },
        token,
        { "idempotency-key": crypto.randomUUID() },
      );
      continue;
    }
    const overdueDays = letter === "B" ? 12 : 45;
    // Первый платёж наступил overdueDays дней назад (и прошли льготные дни).
    const days =
      Math.round((Date.parse(businessToday()) - Date.parse(first)) / 86_400_000) - overdueDays - 3;
    await shiftSchedule(db, contract.id, days);
  }
  await db.query("select public.app_overdue_nightly()");
  const stop = STOPS[store];
  // Без фамилии — первый клиент с «В» (фильтр сервера: по всем страницам, а не первой).
  const pool = (
    await call<{ items: { id: string; lastName: string }[] }>(
      "GET",
      stop?.lastName === null ? "/org/clients?letter=V" : "/org/clients",
      undefined,
      token,
    )
  ).items;
  const target = stop
    ? pool.find((c) => stop.lastName === null || c.lastName === stop.lastName)
    : undefined;
  if (stop && target) {
    await call(
      "PUT",
      `/org/clients/${target.id}/stop`,
      { reason: stop.reason, comment: stop.comment },
      token,
    );
  }
  const after = (await list()).letters;
  console.log(
    `== буквы «${store}»: А ${after.A} · Б ${after.B} · В ${after.V} · Н ${after.N} · ■ ${after.stop}${target ? ` (${target.lastName})` : ""}`,
  );
  if (after.A === 0) console.warn(`  нет клиента с «А» в «${store}»`);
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
    // Весь остаток сразу — необычная сумма (цикл 13): кассир подтвердил.
    { amountKop: card.remainingKop, method: "cash", confirmUnusual: true },
    token,
    { "idempotency-key": crypto.randomUUID() },
  );
  await db.query("select public.app_overdue_nightly()");
  console.log("== Мебель Магас: Котиев — вторая рассрочка, Барахоев — оплачена полностью");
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
  // Вместе с графиком сдвигаем покупку, подпись и взнос: иначе «Взял сегодня»,
  // а первый платёж уже месяц как просрочен. Журнал договора (цепочка хэшей) не трогаем.
  await db.query(
    `update contracts set first_due_date = first_due_date + $2::int,
       signed_on = signed_on + $2::int,
       activated_at = activated_at + make_interval(days => $2::int),
       created_at = created_at + make_interval(days => $2::int)
     where id = $1`,
    [contractId, days],
  );
  await db.query(
    "update contract_signatures set signed_at = signed_at + make_interval(days => $2::int) where contract_id = $1",
    [contractId, days],
  );
  await db.query(
    `update payments set paid_on = paid_on + $2::int,
       confirmed_at = confirmed_at + make_interval(days => $2::int),
       created_at = created_at + make_interval(days => $2::int)
     where contract_id = $1 and kind = 'down_payment'`,
    [contractId, days],
  );
  await db.query("commit");
}

/**
 * Фото документа клиента (E1.3б, D-049): выдуманная серая карточка «ОБРАЗЕЦ» —
 * без лица и без настоящих данных. В карточке клиента видно размытое превью.
 */
async function seedDocumentPhoto(token: string, lastName: string) {
  const list = await call<{ items: { id: string; lastName: string }[] }>(
    "GET",
    `/org/clients?q=${encodeURIComponent(lastName)}`,
    undefined,
    token,
  );
  const id = list.items.find((c) => c.lastName === lastName)?.id;
  if (!id) throw new Error(`фото документа: нет клиента ${lastName}`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800">
    <rect width="1200" height="800" fill="#e4e2da"/>
    <rect x="60" y="60" width="1080" height="680" rx="32" fill="none" stroke="#9a978c" stroke-width="6"/>
    <rect x="120" y="180" width="300" height="400" rx="16" fill="#c9c6bb"/>
    <text x="780" y="360" font-size="110" fill="#6d6a60" text-anchor="middle" font-family="sans-serif" font-weight="bold">ОБРАЗЕЦ</text>
    <text x="780" y="460" font-size="40" fill="#6d6a60" text-anchor="middle" font-family="sans-serif">Демо: выдуманный документ</text>
  </svg>`;
  const image = await sharp(Buffer.from(svg)).jpeg({ quality: 80 }).toBuffer();
  await call("POST", `/org/clients/${id}/documents`, { image: image.toString("base64") }, token);
}

// ---------------------------------------------------------------- история: всё уже случалось

/**
 * Клиенты «Электроники», у которых всё уже случилось: операции проведены,
 * платёж сторнирован, просрочка отмечена, договор подписан на бумаге. Отдельные
 * люди — договоры для проб в демо (Евлоева, Галаев, Мальсагова) не трогаем.
 */
const HISTORY_CLIENTS = {
  payoff: {
    lastName: "Аушева",
    firstName: "Хава",
    middleName: "Исаевна",
    birthDate: "1988-03-09",
    phone: "+79380000110",
    passport: { series: "0000", number: "100110" },
    address: "Назрань, ул. Выдуманная, 15",
    note: "Закрыла досрочно, постоянная покупательница",
  },
  deferred: {
    lastName: "Белхароев",
    firstName: "Магомед",
    phone: "+79380000111",
    passport: { series: "0000", number: "100111" },
    note: "Лежал в больнице — отметили «трудности»",
  },
  declined: {
    lastName: "Плиева",
    firstName: "Фатима",
    phone: "+79380000112",
    passport: { series: "0000", number: "100112" },
  },
  returned: {
    lastName: "Оздоева",
    firstName: "Марьям",
    phone: "+79380000113",
    passport: { series: "0000", number: "100113" },
    note: "Вернула телевизор: брак матрицы",
  },
  paper: {
    lastName: "Яндиев",
    firstName: "Хасан",
    middleName: "Абукарович",
    birthDate: "1979-12-02",
    phone: "+79380000114",
    passport: { series: "0000", number: "100114" },
    address: "Сунжа, ул. Придуманная, 3",
    note: "Подписывает только на бумаге, поручитель — сестра",
  },
} satisfies Record<string, ClientSeed>;

/** Магазины, которые админ не пустил: отклонён и заблокирован (видно в админке). */
const REFUSED_STORES = [
  {
    owner: { phone: "+79000000012", name: "Висита Албаков" },
    name: "Техно Сунжа",
    inn: "0603000005",
    address: "Сунжа, ул. Выдуманная, 4",
    phone: "+79000001005",
    action: "reject",
    reason: "ИНН не совпадает с названием в выписке. Пришлите выписку ЕГРИП",
  },
  {
    owner: { phone: "+79000000013", name: "Ахмед Гандалоев" },
    name: "Ковры Малгобек",
    inn: "0601000006",
    address: "Малгобек, ул. Придуманная, 11",
    phone: "+79000001006",
    action: "block",
    reason: "Жалобы покупателей: брал деньги сверх подписанной цены",
  },
] as const;

/** «Было / станет» и применить: остаток — из предпросмотра, как на экране операции. */
async function operate(
  token: string,
  contractId: string,
  path: "early-payoff" | "forgive" | "return",
  body: Record<string, unknown>,
) {
  const preview = await call<{ before: { remainingKop: number } }>(
    "POST",
    `/org/contracts/${contractId}/operations/preview`,
    body,
    token,
  );
  return call<{ result: { status: string; documentId: string | null } }>(
    "POST",
    `/org/contracts/${contractId}/${path}`,
    { ...body, expectedRemainingKop: preview.before.remainingKop },
    token,
    { "idempotency-key": crypto.randomUUID() },
  );
}

async function pay(token: string, contractId: string, amountKop: number, method = "cash") {
  return call<{ payment: { id: string } }>(
    "POST",
    `/org/contracts/${contractId}/payments`,
    { amountKop, method, confirmUnusual: true },
    token,
    { "idempotency-key": crypto.randomUUID() },
  );
}

async function scheduleOf(token: string, contractId: string) {
  return call<{ remainingKop: number; schedule: { seq: number; amountKop: number }[] }>(
    "GET",
    `/org/contracts/${contractId}`,
    undefined,
    token,
  );
}

/** «Подписанная страница» для подписи на бумаге — выдуманная картинка. */
async function signedPageScan(): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1270">
    <rect width="900" height="1270" fill="#fbfaf6"/>
    <text x="450" y="140" font-size="40" fill="#333" text-anchor="middle" font-family="serif">Договор рассрочки</text>
    ${Array.from({ length: 18 }, (_, i) => `<rect x="90" y="${220 + i * 44}" width="${i % 4 === 3 ? 420 : 720}" height="14" fill="#d8d5cc"/>`).join("")}
    <path d="M560 1100 q40 -60 80 0 t80 0 t60 -20" stroke="#1d3c8f" stroke-width="5" fill="none"/>
    <text x="450" y="1230" font-size="26" fill="#9a978c" text-anchor="middle" font-family="sans-serif">Демо: выдуманный скан</text>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 75 }).toBuffer();
}

async function seedHistory(
  electroToken: string,
  furnitureToken: string,
  bigToken: string,
  bigId: string,
  adminToken: string,
  db: pg.Client,
) {
  const token = electroToken;
  await seedClients(token, Object.values(HISTORY_CLIENTS));
  const { draft, activate, freeze, byName, goods } = await contractTools(token);
  const H = HISTORY_CLIENTS;

  // Досрочно со скидкой постоянной покупательнице: закрыт, справка «Долга нет» выдана.
  const payoff = await draft(byName(H.payoff.lastName), goods("Сплит-система"));
  await activate(payoff.id);
  await shiftSchedule(db, payoff.id, -62);
  const payoffCard = await scheduleOf(token, payoff.id);
  // Один платёж: два за один день «Сегодня» показало бы как похожий приём.
  await pay(token, payoff.id, payoffCard.schedule[0]?.amountKop ?? 0);
  await operate(token, payoff.id, "early-payoff", {
    kind: "early_payoff",
    discountKop: 150_000,
    method: "cash",
    reason: "regular_client",
    reasonText: null,
  });
  await call("POST", `/org/contracts/${payoff.id}/payoff-certificate`, undefined, token);

  // Просрочка 20 дней: человек болел — отметка «трудности» с причиной.
  const deferred = await draft(byName(H.deferred.lastName), goods("Холодильник"));
  await activate(deferred.id);
  await shiftSchedule(db, deferred.id, -daysBetween(businessToday(), firstDue()) - 20);
  await db.query("select public.app_overdue_nightly()");
  await call(
    "POST",
    `/org/contracts/${deferred.id}/delinquency`,
    { status: "hardship", reason: "Болел, справку из больницы показал" },
    token,
    { "idempotency-key": crypto.randomUUID() },
  );

  // Просрочка 10 дней, без отметки: магазин ещё звонит.
  const declined = await draft(byName(H.declined.lastName), goods("Пылесос Samsung"));
  await activate(declined.id);
  await shiftSchedule(db, declined.id, -daysBetween(businessToday(), firstDue()) - 10);
  await db.query("select public.app_overdue_nightly()");

  // Возврат товара целиком после первого платежа: остаток снят, уплаченное — к возврату.
  const returned = await draft(byName(H.returned.lastName), goods("Samsung"));
  await activate(returned.id);
  await shiftSchedule(db, returned.id, -35);
  const returnedCard = await scheduleOf(token, returned.id);
  await pay(token, returned.id, returnedCard.schedule[0]?.amountKop ?? 0);
  await operate(token, returned.id, "return", {
    kind: "return_full",
    reason: "defect",
    reasonText: "Полосы на экране, сервис подтвердил брак",
  });

  // Подпись на бумаге; часть товара не привезли — цену уменьшили. Поручитель на
  // бумаге больше не бывает (D-120) — поручители в seedGuarantors.
  const paper = await draft(byName(H.paper.lastName), goods("Стиральная машина"));
  await freeze(paper.id);
  await call(
    "POST",
    `/org/contracts/${paper.id}/sign/paper`,
    { image: (await signedPageScan()).toString("base64") },
    token,
  );
  await call("POST", `/org/contracts/${paper.id}/activate`, { downPaymentMethod: "cash" }, token, {
    "idempotency-key": crypto.randomUUID(),
  });
  await operate(token, paper.id, "return", {
    kind: "return_partial",
    amountKop: 300_000,
    reason: "partial_goods",
    reasonText: "Не привезли сливной шланг и подставку",
  });

  // Котиев (покупатель двух магазинов): кассир ошибся суммой — сторно и верный
  // платёж; часть долга простили. В приложении у него видна история договора.
  const kotiev = await draft(byName(DEMO_BUYERS.kotiev.lastName), goods("Пылесос Dyson"));
  await activate(kotiev.id);
  await shiftSchedule(db, kotiev.id, -31);
  const kotievCard = await scheduleOf(token, kotiev.id);
  const due = kotievCard.schedule[0]?.amountKop ?? 0;
  const wrong = await pay(token, kotiev.id, due * 2);
  await call(
    "POST",
    `/org/payments/${wrong.payment.id}/reverse`,
    { reason: "wrong_amount", text: null },
    token,
    { "idempotency-key": crypto.randomUUID() },
  );
  await pay(token, kotiev.id, due);
  await operate(token, kotiev.id, "forgive", {
    kind: "forgive",
    amountKop: 200_000,
    reason: "goodwill",
    reasonText: "Подарок к свадьбе сына",
  });

  // Цечоев (договор из тетради): отметка «трудности», напомнили в WhatsApp.
  const tsechoev = await db.query<{ id: string }>(
    "select id from contracts where number = 'Т-000017'",
  );
  const tsechoevId = String(tsechoev.rows[0]?.id);
  await call(
    "POST",
    `/org/contracts/${tsechoevId}/delinquency`,
    { status: "hardship", reason: "Задержали зарплату, обещал до 20-го" },
    token,
    { "idempotency-key": crypto.randomUUID() },
  );
  await call("POST", `/org/contracts/${tsechoevId}/reminder`, { channel: "whatsapp" }, token, {
    "idempotency-key": crypto.randomUUID(),
  });

  // Фото документов ещё у троих — у Галаева тот самый «паспорт брата».
  for (const lastName of ["Галаев", H.payoff.lastName, H.paper.lastName]) {
    await seedDocumentPhoto(token, lastName);
  }
  console.log(
    "== история «Электроники»: Аушева — досрочно со скидкой и справка, Белхароев — отметка «трудности», Плиева — просрочка 10 дней, Оздоева — возврат, Яндиев — бумага, поручитель, цену уменьшили, Котиев — сторно и простили часть, Цечоев — отметка и напоминание",
  );

  // «Мебель Магас»: справка «Долга нет» Барахоеву — видна и в его приложении.
  const closed = await db.query<{ id: string }>(
    `select c.id from contracts c join org_clients oc on oc.org_id = c.org_id and oc.person_id = c.person_id
      where c.status = 'completed' and oc.phone = $1`,
    [DEMO_BUYERS.barakhoev.phone],
  );
  await call(
    "POST",
    `/org/contracts/${closed.rows[0]?.id}/payoff-certificate`,
    undefined,
    furnitureToken,
  );

  // «Большой магазин»: отметки просрочки всех трёх видов и два сторно.
  const overdue = await db.query<{ id: string; overdue_days: number }>(
    `select c.id, c.overdue_days from contracts c
      where c.org_id = $1 and c.status = 'active' and c.overdue_days > 0
      order by c.overdue_days desc`,
    [bigId],
  );
  const marks = [
    { status: "procrastinator", reason: "Третий месяц обещает, на звонки не отвечает" },
    { status: "force_majeure", reason: "Дом пострадал от паводка, ждёт выплат" },
    { status: "hardship", reason: "Потерял работу, ищет новую" },
  ];
  for (const [i, mark] of marks.entries()) {
    const row = mark.status === "procrastinator" ? overdue.rows[0] : overdue.rows.at(-1 - i);
    if (row === undefined) continue;
    await call("POST", `/org/contracts/${row.id}/delinquency`, mark, bigToken, {
      "idempotency-key": crypto.randomUUID(),
    });
  }
  const recent = await db.query<{ id: string }>(
    `select p.id from payments p
      where p.org_id = $1 and p.status = 'confirmed' and p.source = 'merchant'
      order by p.paid_on desc, p.created_at desc limit 2`,
    [bigId],
  );
  const reasons = [
    { reason: "duplicate", text: null },
    { reason: "other", text: "Деньги принял другой магазин, ошиблись договором в смене" },
  ];
  for (const [i, row] of recent.rows.entries()) {
    await call("POST", `/org/payments/${row.id}/reverse`, reasons[i], bigToken, {
      "idempotency-key": crypto.randomUUID(),
    });
  }
  console.log("== Большой магазин: отметки «злостная», «форс-мажор», «трудности»; сторно 2");

  // Админка: магазин отклонён с причиной и магазин заблокирован после проверки.
  for (const store of REFUSED_STORES) {
    const bare = await login(store.owner);
    await db.query("update users set display_name = $2 where phone = $1", [
      store.owner.phone,
      store.owner.name,
    ]);
    const { org } = await call<{ org: { id: string } }>(
      "POST",
      "/orgs",
      {
        kind: "store",
        name: store.name,
        inn: store.inn,
        address: store.address,
        phone: store.phone,
      },
      bare,
    );
    if (store.action === "block") {
      await call("POST", `/admin/orgs/${org.id}/review`, { action: "approve" }, adminToken);
    }
    await call(
      "POST",
      `/admin/orgs/${org.id}/review`,
      { action: store.action, reason: store.reason },
      adminToken,
    );
  }
  console.log("== админка: «Техно Сунжа» отклонён, «Ковры Малгобек» заблокирован");
}

// ---------------------------------------------------------------- «Большой магазин» (цикл 7)

/**
 * Обычный день пилота через три месяца (разбор цикла 7, угол 2): клиенты —
 * через API, как в кабинете; 150 договоров «из прошлого» — одной транзакцией
 * SQL по плану demo-big-store.ts (суммы и график — ядро), иначе сброс шёл бы
 * минуты. Оплаты — с разнесением по строкам; выводимые поля — app_contract_recalc,
 * сверку (0027) база делает на коммите.
 */
async function seedBigStore(token: string, orgId: string, db: pg.Client) {
  const started = Date.now();
  const clients = bigClients();
  for (const c of clients) await call("POST", "/org/clients", c, token);
  const tariffs = await call<{ items: Record<string, unknown>[] }>(
    "GET",
    "/org/tariffs",
    undefined,
    token,
  );
  const tariff = tariffs.items[0];
  if (!tariff) throw new Error("нет условий у «Большого магазина»");
  const products = (await listProducts(token)).filter((p) => p.priceKop >= 1_000_000);
  const { rows: people } = await db.query<{ person_id: string; phone: string }>(
    "select person_id, phone from org_clients where org_id = $1",
    [orgId],
  );
  const personOf = new Map(people.map((p) => [p.phone, p.person_id]));
  const { rows: staffRows } = await db.query<{ id: string; phone: string }>(
    "select id, phone from users where phone = any($1)",
    [[PEOPLE.bigOwner.phone, PEOPLE.bigSeller.phone, PEOPLE.bigCashier.phone]],
  );
  const userOf = (phone: string) => {
    const u = staffRows.find((x) => x.phone === phone);
    if (!u) throw new Error(`нет сотрудника ${phone}`);
    return u.id;
  };
  const staff = [PEOPLE.bigOwner, PEOPLE.bigSeller, PEOPLE.bigCashier].map((p) => userOf(p.phone));
  const today = businessToday();
  const plan = bigPlan(
    today,
    tariff as never,
    products.map((p) => BigInt(p.priceKop)),
    clients.length,
  );
  // Метка времени «n дней назад, в рабочий час» — от сейчас, без поясов.
  const ago = (day: string, hour = 0) => `${daysBetween(day, today)} days ${hour} hours`;
  await db.query("begin");
  for (const [i, c] of plan.entries()) {
    const product = products[c.product];
    const person = personOf.get(clients[c.client]?.phone ?? "");
    if (!product || !person) throw new Error("план «Большого магазина»: нет товара или клиента");
    const { rows } = await db.query<{ id: string }>(
      `insert into contracts (org_id, number, person_id, created_by, source, status, tariff_snapshot,
         cash_price, down_payment, financed_amount, markup_amount, total_price, installments_total,
         term_months, payment_day, first_due_date, signed_on, activated_at, goods_inspected_at,
         confirmed_by_client, client_confirmed_at, confirmation_method, remaining_total, created_at, updated_at)
       values ($1, $2, $3, $4, 'store', 'active', $5, $6, $7, $6::bigint - $7::bigint, $8,
         $6::bigint + $8::bigint, $9, $10, $11, $12, $13, now() - $14::interval, now() - $14::interval,
         true, now() - $14::interval, 'otp', $9, now() - $14::interval, now() - $14::interval)
       returning id`,
      [
        orgId,
        contractNumber(i + 1),
        person,
        staff[c.createdBy],
        JSON.stringify(tariff),
        c.price,
        c.down,
        c.markup,
        c.remaining,
        c.term,
        Number(c.firstDue.slice(8)),
        c.firstDue,
        c.signedOn,
        ago(c.signedOn, 3),
      ],
    );
    const id = rows[0]?.id;
    await db.query(
      `insert into contract_items (contract_id, product_id, name, qty, unit_price, amount)
       values ($1, $2, $3, 1, $4, $4)`,
      [id, product.id, product.title, c.price],
    );
    await db.query(
      // direct-write: демо — график договора «из прошлого», в той же транзакции, что договор
      `insert into installments (contract_id, seq, due_date, amount)
       select $1, (r ->> 'seq')::int, (r ->> 'due')::date, (r ->> 'amount')::bigint
         from jsonb_array_elements($2::jsonb) r`,
      [
        id,
        JSON.stringify(c.rows.map((r) => ({ seq: r.seq, due: r.due, amount: String(r.amount) }))),
      ],
    );
    if (c.down > 0n) {
      await db.query(
        `insert into payments (org_id, contract_id, amount, paid_on, method, source, status, received_by,
           idempotency_key, kind, confirmed_at, created_at)
         values ($1, $2, $3, $4, 'cash', 'merchant', 'confirmed', $5, gen_random_uuid(), 'down_payment',
           now() - $6::interval, now() - $6::interval)`,
        [orgId, id, c.down, c.signedOn, staff[c.createdBy], ago(c.signedOn, 3)],
      );
    }
    for (const p of c.payments) {
      const { rows: pay } = await db.query<{ id: string }>(
        `insert into payments (org_id, contract_id, amount, paid_on, method, source, status, received_by,
           idempotency_key, kind, confirmed_at, created_at)
         values ($1, $2, $3, $4, $5, 'merchant', 'confirmed', $6, gen_random_uuid(), 'regular',
           now() - $7::interval, now() - $7::interval)
         returning id`,
        [
          orgId,
          id,
          p.amount,
          p.paidOn,
          p.staff === 2 ? "card_transfer" : "cash",
          staff[p.staff],
          ago(p.paidOn, p.paidOn === today ? 0 : 2),
        ],
      );
      await db.query(
        `insert into payment_allocations (payment_id, installment_id, amount)
         select $1, i.id, $3 from installments i where i.contract_id = $2 and i.seq = $4 and i.is_active`,
        [pay[0]?.id, id, p.amount, p.seq],
      );
      await db.query(
        // direct-write: демо — оплачено по строке = разнесение (сверка 0027 на коммите)
        "update installments set paid_amount = paid_amount + $3 where contract_id = $1 and seq = $2 and is_active",
        [id, p.seq, p.amount],
      );
    }
    await db.query(
      `insert into contract_events (contract_id, org_id, type, actor_user_id, payload, created_at)
       values ($1, $2, 'contract.activated', $3, '{}', now() - $4::interval)`,
      [id, orgId, staff[c.createdBy], ago(c.signedOn, 3)],
    );
    await db.query("select public.app_contract_recalc($1)", [id]);
  }
  await db.query(
    `insert into org_counters (org_id, name, value) values ($1, 'contract', $2)
     on conflict (org_id, name) do update set value = excluded.value`,
    [orgId, BIG_CONTRACTS],
  );
  await db.query("commit");
  const overdue = plan.filter((c) => c.kind === "overdue").length;
  console.log(
    `== Большой магазин: ${clients.length} клиентов, ${plan.length} договоров, просрочек ${overdue} — за ${Math.round((Date.now() - started) / 100) / 10} с`,
  );
}

// ---------------------------------------------------------------- заявки покупателя

/**
 * Заявки Газикова (/demo/buyer) из карточек товаров (D-107…D-109): две живые,
 * одна в архиве и одна отменённая — на демо видны вкладка «Заявки», свайп и
 * архив, а «Электроника» и «Мебель» — входящие заявки в кабинете.
 */
/**
 * Заявки покупателей (D-105, D-122, D-124): у «Электроники» и «Мебели Магас» —
 * в разных статусах; одна — с витрины магазина (без товара). Котиев
 * (/demo/buyer-two-stores) — клиент «Мебели Магас»: там его заявка с именем и
 * «Оформить договор» откроет мастер с ним и товаром; у «Электроники» ему
 * отказали (причину он не видит).
 */
const BUYER_REQUESTS: {
  buyer: keyof typeof DEMO_BUYERS;
  store: string;
  /** null — заявка с витрины магазина. */
  title: string | null;
  comment?: string;
  after?: "archive" | "cancel";
  status?: { status: "contacted" | "converted" | "declined"; reason?: string };
}[] = [
  {
    buyer: "gazikov",
    store: DEMO_STORES.electronics,
    title: "Холодильник LG GA-B509, No Frost",
    status: { status: "contacted" },
  },
  {
    buyer: "gazikov",
    store: DEMO_STORES.electronics,
    title: null,
    comment: "Ищу кондиционер до 40 000 ₽",
  },
  {
    buyer: "gazikov",
    store: DEMO_STORES.furniture,
    title: "Диван угловой «Мадрид»",
    status: { status: "converted" },
  },
  { buyer: "gazikov", store: DEMO_STORES.furniture, title: "Кресло «Честер»", after: "archive" },
  {
    buyer: "gazikov",
    store: DEMO_STORES.big,
    title: "Samsung Galaxy A55 8/256 ГБ, тёмно-синий",
    after: "cancel",
  },
  {
    buyer: "kotiev",
    store: DEMO_STORES.furniture,
    title: "Шкаф-купе «Гранд», 180 см",
    comment: "Удобно звонить после 18:00",
  },
  {
    buyer: "kotiev",
    store: DEMO_STORES.electronics,
    title: "Стиральная машина LG F2J3, 6 кг",
    status: { status: "declined", reason: "Нет в наличии до декабря" },
  },
  { buyer: "evloeva", store: DEMO_STORES.electronics, title: "Телевизор LG 55″ 4K Smart TV" },
];

/**
 * История с согласия (E2.1, D-116, D-119): Котиев — клиент двух магазинов,
 * оба ввели его паспорт — вопрос «это вы дали?» ушёл сам. «Электронике» он
 * ответил «Да, я дал», владелец открыл сводку (/demo/owner-electronics →
 * Клиенты → Котиев); у Котиева это видно в «Профиль → Кто смотрел». «Мебели
 * Магас» ещё не ответил — у /demo/buyer-two-stores на «Главной» плашка
 * «Ответить» (вопрос живёт HISTORY.passportAskDays).
 */
async function seedHistoryConsent(electroToken: string) {
  const buyer = await login(DEMO_BUYERS.kotiev, "client");
  await call(
    "POST",
    "/me/identity",
    { passportTail: DEMO_BUYERS.kotiev.passport.number.slice(-4) },
    buyer,
  );
  const found = await db.query<{ id: string }>(
    "select p.id from persons p where p.last_name = $1 and p.first_name = $2",
    [DEMO_BUYERS.kotiev.lastName, DEMO_BUYERS.kotiev.firstName],
  );
  const personId = found.rows[0]?.id;
  if (!personId) throw new Error("Котиев не найден");
  const asked = await call<{ pending: { id: string; store: string }[] }>(
    "GET",
    "/me/lookups",
    undefined,
    buyer,
  );
  const fromElectro = asked.pending.find((p) => p.store === DEMO_STORES.electronics);
  if (!fromElectro) throw new Error("вопрос «Электроники» о паспорте не дошёл до Котиева");
  await call("POST", `/me/lookups/${fromElectro.id}/approve`, undefined, buyer);
  await call("GET", `/org/clients/${personId}/history/summary`, undefined, electroToken);
  if (!asked.pending.some((p) => p.store === DEMO_STORES.furniture)) {
    throw new Error("вопрос «Мебели Магас» о паспорте не дошёл до Котиева");
  }
  console.log("== история: «Электроника» видит сводку Котиева, «Мебель Магас» ждёт ответа");
}

/**
 * QR клиента (E2.8, D-123): Котиев (/demo/buyer-two-stores) показал «Мой QR»,
 * «Электроника» отсканировала его в кабинете («Клиенты → Сканировать QR») —
 * у Котиева в «Профиль → Кто смотрел» строка «Отсканировал ваш QR». Свой
 * код он видит в «Профиль → Мой QR»; в кабинете его можно вставить в поле.
 */
async function seedClientQr(electroToken: string) {
  const buyer = await login(DEMO_BUYERS.kotiev, "client");
  await call(
    "POST",
    "/me/identity",
    { passportTail: DEMO_BUYERS.kotiev.passport.number.slice(-4) },
    buyer,
  );
  const qr = await call<{ code: string }>("POST", "/me/qr", undefined, buyer);
  const scanned = await call<{ result: string }>(
    "POST",
    "/org/clients/qr",
    { code: qr.code },
    electroToken,
  );
  if (scanned.result !== "client") throw new Error("QR Котиева: «Электроника» не нашла клиента");
  console.log("== QR: «Электроника» отсканировала QR Котиева");
}

/**
 * Поручители (E2.4, D-120): Котиев (/demo/buyer-two-stores) — поручитель в
 * «Электронике». Договор Яндиева: Котиев согласился в приложении, договор
 * идёт — у Котиева в «Профиль → Я поручитель». Договор Аушевой: условия
 * зафиксированы, Котиев ещё не ответил — у него на «Главной» плашка
 * «…просит вас стать поручителем», в кабинете — «Ждём согласия поручителя».
 */
async function seedGuarantors(token: string) {
  const { draft, freeze, byName, goods } = await contractTools(token);
  const guarantor = await login(DEMO_BUYERS.kotiev, "client");
  await call(
    "POST",
    "/me/identity",
    { passportTail: DEMO_BUYERS.kotiev.passport.number.slice(-4) },
    guarantor,
  );
  const kotiev = byName(DEMO_BUYERS.kotiev.lastName);
  const H = HISTORY_CLIENTS;

  const done = await draft(byName(H.paper.lastName), goods("Samsung"));
  await call("PUT", `/org/contracts/${done.id}/guarantors/${kotiev}`, { relation: "Друг" }, token);
  await freeze(done.id);
  const terms = await call<{ documentSha256: string | null }>(
    "GET",
    `/me/guarantees/${done.id}`,
    undefined,
    guarantor,
  );
  if (!terms.documentSha256) throw new Error("приглашение поручителя не дошло до Котиева");
  await call(
    "POST",
    `/me/guarantees/${done.id}/confirm`,
    { documentSha256: terms.documentSha256 },
    guarantor,
  );
  const start = await call<{ otpId: string; devCode?: string }>(
    "POST",
    `/org/contracts/${done.id}/confirm/start`,
    undefined,
    token,
  );
  await call(
    "POST",
    `/org/contracts/${done.id}/confirm/verify`,
    { otpId: start.otpId, code: start.devCode },
    token,
  );
  await call("POST", `/org/contracts/${done.id}/activate`, { downPaymentMethod: "cash" }, token, {
    "idempotency-key": crypto.randomUUID(),
  });

  const waiting = await draft(byName(H.payoff.lastName), goods("Холодильник"));
  await call(
    "PUT",
    `/org/contracts/${waiting.id}/guarantors/${kotiev}`,
    { relation: "Сосед" },
    token,
  );
  await freeze(waiting.id);
  console.log("== поручители: Котиев согласился за Яндиева, договор Аушевой ждёт его ответа");
}

/**
 * Рейтинг (E2.2, D-117): уровни посчитал ночной пересчёт по договорам сида.
 * Строки «Как менялся», которые набежали за секунды сида, заменяем одной
 * нынешней; у демо-покупателей с баллами — правдоподобное прошлое: полгода
 * назад «Новый клиент», три месяца назад — на 8 баллов ниже. Самому
 * человеку рейтинг не показываем (D-119): видно магазину уровнем в сводке.
 */
async function seedRatings() {
  await db.query("select public.app_rating_nightly()");
  await db.query("delete from public.person_score_history");
  await db.query(
    `insert into public.person_score_history (person_id, score, tier, reasons, formula_version, cause)
     select s.person_id, s.score, s.tier, s.reasons, s.formula_version, 'seed' from public.person_scores s`,
  );
  const { rowCount } = await db.query(
    `with demo as (
       select s.person_id, s.formula_version, greatest(s.score - 8, 0) as was
         from public.person_scores s join public.persons p on p.id = s.person_id
        where s.score is not null and p.last_name = any($1::text[]))
     insert into public.person_score_history (person_id, score, tier, reasons, formula_version, cause, created_at)
     select d.person_id, null, 'new', '[{"code":"noHistory"}]'::jsonb, d.formula_version, 'seed',
            now() - interval '180 days' from demo d
     union all
     select d.person_id, d.was,
            case when d.was >= 85 then 'excellent' when d.was >= 70 then 'good'
                 when d.was >= 55 then 'fair' when d.was >= 35 then 'weak' else 'risky' end,
            '[]'::jsonb, d.formula_version, 'seed', now() - interval '90 days' from demo d`,
    [Object.values(DEMO_BUYERS).map((b) => b.lastName)],
  );
  const { rows } = await db.query<{ tier: string; n: number }>(
    "select tier, count(*)::int as n from public.person_scores group by tier order by tier",
  );
  console.log(
    `== рейтинг: ${rows.map((r) => `${r.tier} ${r.n}`).join(", ")}; прошлое у демо-покупателей — ${rowCount} строк`,
  );
}

async function seedBuyerRequests(storeTokens: Record<string, string>) {
  const tokens = new Map<string, string>();
  for (const item of BUYER_REQUESTS) {
    const buyer = DEMO_BUYERS[item.buyer];
    const token = tokens.get(item.buyer) ?? (await login(buyer, "client"));
    tokens.set(item.buyer, token);
    let target:
      | { productId: string; termMonths: number | null }
      | { storeId: string; termMonths: null };
    if (item.title === null) {
      const org = await db.query<{ id: string }>("select id from orgs where name = $1", [
        item.store,
      ]);
      const storeId = org.rows[0]?.id;
      if (!storeId) throw new Error(`магазин для заявки не найден: ${item.store}`);
      target = { storeId, termMonths: null };
    } else {
      const found = await db.query<{ id: string }>(
        `select p.id from products p join orgs o on o.id = p.org_id
          where o.name = $1 and p.title = $2`,
        [item.store, item.title],
      );
      const productId = found.rows[0]?.id;
      if (!productId) throw new Error(`товар для заявки не найден: ${item.title}`);
      const card = await call<{ plans: { termMonths: number }[] }>(
        "GET",
        `/buyer/catalog/${productId}`,
        undefined,
        token,
      );
      target = { productId, termMonths: card.plans.at(-1)?.termMonths ?? null };
    }
    const created = await call<{ id: string }>(
      "POST",
      "/buyer/requests",
      {
        ...target,
        downKind: "none",
        downKop: null,
        phone: buyer.phone,
        comment: item.comment ?? null,
      },
      token,
      { "idempotency-key": crypto.randomUUID() },
    );
    if (item.status) {
      const storeToken = storeTokens[item.store];
      if (!storeToken) throw new Error(`нет входа магазина для статуса: ${item.store}`);
      await call(
        "PUT",
        `/org/requests/${created.id}/status`,
        { status: item.status.status, reason: item.status.reason ?? null },
        storeToken,
      );
    }
    if (item.after === "archive") {
      await call("PUT", `/buyer/requests/${created.id}/archived`, { archived: true }, token);
    } else if (item.after === "cancel") {
      await call(
        "POST",
        `/buyer/requests/${created.id}/cancel`,
        { reason: "bought_elsewhere" },
        token,
      );
    }
  }
  // Заявки «прошлых дней»: пределы PRODUCT_REQUESTS.perBuyerDay и perBuyerStoreDay
  // считают последние сутки, а демо-покупатели общие — посетитель демо должен
  // суметь подать свою заявку. direct-write: дата заявки защищена триггером
  // (0056); демо — «прошло время», только база демо.
  await db.query("begin");
  await db.query("set local session_replication_role = replica");
  await db.query(
    `update product_requests r
        set created_at = now() - make_interval(days => 1 + x.n::int, hours => 2)
       from (select id, row_number() over (partition by user_id order by created_at) as n
               from product_requests
              where user_id in (select id from users where phone = any($1::text[]))) x
      where r.id = x.id`,
    [[...new Set(BUYER_REQUESTS.map((r) => DEMO_BUYERS[r.buyer].phone))]],
  );
  await db.query("commit");
  const { rows } = await db.query<{ store: string; status: string; n: number }>(
    `select o.name as store, r.status, count(*)::int as n
       from product_requests r join orgs o on o.id = r.org_id
      group by o.name, r.status order by o.name, r.status`,
  );
  console.log(
    `== заявки: ${BUYER_REQUESTS.length} — ${rows.map((r) => `${r.store} ${r.status} ${r.n}`).join(", ")}`,
  );
}

// ---------------------------------------------------------------- витрина (фаза 3)

/** Логотип 512×512 из простых фигур (шрифты на сервере не нужны). */
async function logoPng(shape: string, color: string): Promise<string> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <rect width="512" height="512" rx="112" fill="${color}"/>${shape}</svg>`;
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return png.toString("base64");
}

/** Молния — «Электроника»; диван — «Мебель». */
const LOGO_BOLT = `<path d="M286 72 150 286h96l-28 154 144-226h-98z" fill="#fff"/>`;
const LOGO_SOFA = `<g fill="#fff"><rect x="126" y="186" width="260" height="96" rx="28"/>
  <rect x="96" y="246" width="320" height="96" rx="32"/><rect x="126" y="342" width="28" height="44" rx="8"/>
  <rect x="358" y="342" width="28" height="44" rx="8"/></g>`;

/** Товары «Электроники», которые площадка ещё смотрит (видны: магазин проверен). */
const QUEUE_TITLES = ["Сплит-система Ballu, до 25 м²", "Водонагреватель Ariston, 80 л"];
/** Отклонён площадкой — причину видит магазин в карточке товара. */
const REJECTED = {
  title: "Электрочайник Xiaomi",
  reason: "На фото посторонний человек — замените фото товара",
};

interface QueueSeen {
  products: { id: string; title: string; updatedAt: string }[];
  logos: { orgId: string; fileId: string }[];
}

/**
 * Проверка витрины (E3.1, E3.3, E3.11): работающие магазины — проверенные,
 * их товары одобрены (как «первые 20 вручную» уже пройдены) — SQL, как
 * проверка магазина; два товара «Электроники» — в очереди, один отклонён;
 * логотип «Электроники» одобрен, логотип «Мебели» ждёт в очереди. Флаг
 * витрины у магазинов — включён по умолчанию.
 */
async function seedShowcase(
  stores: Record<"electro" | "furniture" | "big", { id: string; token: string }>,
  adminToken: string,
  db: pg.Client,
) {
  const ids = [stores.electro.id, stores.furniture.id, stores.big.id];
  await db.query("update orgs set showcase_trusted = true where id = any($1::uuid[])", [ids]);
  await db.query(
    `update products p set listing = 'listed'
       from orgs o
      where o.id = p.org_id and p.org_id = any($1::uuid[]) and p.listing = 'pending'
        and not (o.id = $2 and p.title = any($3::text[]))`,
    [ids, stores.electro.id, [...QUEUE_TITLES, REJECTED.title]],
  );
  await call(
    "PUT",
    "/org/showcase/logo",
    { image: await logoPng(LOGO_BOLT, "#1570A8") },
    stores.electro.token,
  );
  await call(
    "PUT",
    "/org/showcase/logo",
    { image: await logoPng(LOGO_SOFA, "#8A5A3C") },
    stores.furniture.token,
  );
  const queue = await call<QueueSeen>("GET", "/admin/moderation", undefined, adminToken);
  const logo = queue.logos.find((l) => l.orgId === stores.electro.id);
  if (logo === undefined) throw new Error("логотип «Электроники» не в очереди");
  await call(
    "POST",
    `/admin/moderation/logos/${stores.electro.id}`,
    { decision: "approve", fileId: logo.fileId },
    adminToken,
  );
  const rejected = queue.products.find((p) => p.title === REJECTED.title);
  if (rejected === undefined) throw new Error(`товар не в очереди: ${REJECTED.title}`);
  await call(
    "POST",
    `/admin/moderation/products/${rejected.id}`,
    { decision: "reject", reason: REJECTED.reason, seenAt: rejected.updatedAt },
    adminToken,
  );
  console.log(
    `== витрина: логотип «Электроники» одобрен, «Мебели» — на проверке; в очереди ${QUEUE_TITLES.length} товара; «${REJECTED.title}» отклонён`,
  );
}

// ---------------------------------------------------------------- запуск

const db = new pg.Client({ connectionString: ADMIN_URL });
/**
 * Перенос из тетради (E2.5, D-121): «Мебель Магас» уже загрузила свою тетрадь —
 * в «Рассрочках» метки «Из тетради», в «Прошлых загрузках» — итог; тот же файл
 * лежит в deploy/demo/samples/import-sample.xlsx, его можно загрузить ещё раз
 * (ничего не задвоится).
 */
async function seedClientImport(token: string) {
  const file = {
    fileName: "Тетрадь Мебель Магас.xlsx",
    contentBase64: sampleBook(businessToday()).toString("base64"),
  };
  const check = await call<{
    needsMapping: boolean;
    columns: Array<{ index: number; field: string | null }>;
  }>("POST", "/org/client-imports/check", file, token);
  if (check.needsMapping) throw new Error("перенос: колонки не узнаны");
  const done = await call<{ result: Record<string, number> }>(
    "POST",
    "/org/client-imports",
    { ...file, columns: check.columns.map((c) => ({ index: c.index, field: c.field })) },
    token,
  );
  console.log(`== перенос из тетради (Мебель Магас): ${JSON.stringify(done.result)}`);
}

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
  // Онлайн-оплата (D-135): «Электроника» подключена в демо-режиме — покупатель
  // видит «Оплатить», страница «Оплатить (демо)» проводит платёж без денег.
  await call("PUT", "/org/online-pay", { provider: "fake", shopId: "demo" }, electroStore.token);
  console.log("== онлайн-оплата: «Электроника» — демо-оплата");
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

  const bigStore = await seedStore(
    {
      owner: PEOPLE.bigOwner,
      name: DEMO_STORES.big,
      inn: "0608000004",
      address: "Назрань, ул. Московская, 40",
      phone: "+79000001004",
      tariffs: { main: ELECTRONICS_TARIFFS.main as TariffInput },
      items: ELECTRONICS.filter((item) => item.rub >= 10_000).slice(0, 14),
      viaExcel: false,
    },
    db,
  );

  const electro = electroStore.id;
  const furniture = furnitureStore.id;
  const home = homeStore.id;
  const big = bigStore.id;

  // Сотрудники: войти один раз (так появляется пользователь), роль — SQL.
  const staff: [Person, string, string][] = [
    [PEOPLE.seller, electro, "manager"],
    [PEOPLE.seller, furniture, "manager"],
    [PEOPLE.cashier, electro, "cashier"],
    [PEOPLE.viewer, electro, "viewer"],
    [PEOPLE.bigSeller, big, "manager"],
    [PEOPLE.bigCashier, big, "cashier"],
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
  for (const orgId of [electro, furniture, big]) {
    await call("POST", `/admin/orgs/${orgId}/review`, { action: "approve" }, adminToken);
  }
  // Витрина в приложении покупателя (фаза 3): товары с фото трёх проверенных
  // магазинов уже есть; часы работы — в карточке магазина у товара. Поля в
  // кабинете ещё нет — пишем SQL, как сотрудников.
  await db.query(`update orgs set hours = $2::jsonb where id = any($1::uuid[])`, [
    [electro, furniture, big],
    JSON.stringify("Пн–Сб 9:00–19:00"),
  ]);
  await seedShowcase(
    { electro: electroStore, furniture: furnitureStore, big: bigStore },
    adminToken,
    db,
  );
  console.log(
    `== админ ${PEOPLE.admin.phone}; проверены: Электроника Назрань, Мебель Магас; на проверке — ${home ? "Дом и уют Карабулак" : ""}`,
  );

  // Клиенты: у каждого магазина свои; Котиев — клиент двух магазинов (Мебель
  // Магас добавила его по паспорту и фамилии, как в кабинете).
  await seedClients(electroStore.token, CLIENTS_ELECTRO);
  await seedDocumentPhoto(electroStore.token, DEMO_BUYERS.kotiev.lastName);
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
  await seedBigStore(bigStore.token, big, db);
  await seedMarks(DEMO_STORES.electronics, electroStore.token, db, 0);
  await seedMarks(DEMO_STORES.furniture, furnitureStore.token, db, 10);
  await seedMarks(DEMO_STORES.big, bigStore.token, db, 20);
  await seedHistory(electroStore.token, furnitureStore.token, bigStore.token, big, adminToken, db);
  await seedHistoryConsent(electroStore.token);
  await seedGuarantors(electroStore.token);
  await seedClientQr(electroStore.token);
  await seedClientImport(furnitureStore.token);
  // Приглашение, которое ждёт ответа (E1.8): /demo/invited → «Вас пригласили» → «Принять».
  await call(
    "POST",
    "/org/staff/invites",
    { phone: PEOPLE.invited.phone, role: "cashier", name: PEOPLE.invited.name },
    electroStore.token,
  );
  console.log("== приглашение: Амина Гагиева — кассиром в «Электронику»");
  await seedBuyerRequests({
    [DEMO_STORES.electronics]: electroStore.token,
    [DEMO_STORES.furniture]: furnitureStore.token,
  });
  await seedRatings();
} finally {
  await db.end();
}
