// Витрина площадки (фаза 3, docs/07; итерация 2 «как Ozon / Wildberries»,
// 11.11.2026) и фото товара в рассрочках: данные — через сгенерированный
// клиент (здесь подменён), состояния — загрузка, пусто, ничего не нашли, нет
// сети; поиск, каталог-гармошка (D-110), фильтры и сортировка уходят в запрос; «Найдено N»;
// лента догружается; витрина магазина. Карточка товара и заявка в магазин —
// requests.test.tsx.
import { MARKETPLACE } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { ThemeProvider } from "@rasrochka/ui-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const router = { push: vi.fn(), back: vi.fn(), replace: vi.fn(), dismissTo: vi.fn() };
let params: Record<string, string> = {};
vi.mock("expo-clipboard", () => ({ setStringAsync: vi.fn(async () => true) }));
vi.mock("expo-router", () => ({
  useRouter: () => router,
  useLocalSearchParams: () => params,
  Redirect: ({ href }: { href: string }) => <span data-testid="redirect">{href}</span>,
}));

const sdk = vi.hoisted(() => ({
  listFavorites: vi.fn(() =>
    Promise.resolve({
      data: { items: [] as unknown[], nextCursor: null },
      response: new Response("{}", { status: 200 }),
    }),
  ),
  setFavorite: vi.fn(),
  listCatalog: vi.fn(),
  getCatalogFacets: vi.fn(),
  getCatalogProduct: vi.fn(),
  getCatalogStore: vi.fn(),
  listCatalogCategories: vi.fn(),
  listMyContracts: vi.fn(),
  getMyContract: vi.fn(),
}));
vi.mock("@rasrochka/api-client", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...sdk,
}));

const ok = <T,>(data: T) =>
  Promise.resolve({ data, response: new Response("{}", { status: 200 }) });
const offline = () => Promise.reject(new TypeError("fetch failed"));

function renderScreen(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, left: 0, right: 0, bottom: 34 },
      }}
    >
      <ThemeProvider initialReduceMotion>
        <QueryClientProvider client={client}>{ui}</QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

const C = t.buyer.catalog;
const F = C.filters;

const phone = {
  id: "p1",
  title: "Samsung Galaxy A55",
  priceKop: 4_599_000,
  photoUrl: "/v1/files/f1?exp=1&sig=s",
  photoUrls: ["/v1/files/f1?exp=1&sig=s", "/v1/files/f2?exp=1&sig=s"],
  stockStatus: "in_stock",
  installmentsAllowed: true,
  storeId: "11111111-1111-4111-8111-111111111111",
  storeName: "Электроника Назрань",
  installment: { monthlyKop: 710_000, termMonths: 6, downKop: 920_000 },
};
const sofa = {
  id: "p2",
  title: "Диван угловой «Мадрид»",
  priceKop: 8_999_000,
  photoUrl: null,
  photoUrls: [],
  stockStatus: "on_order",
  installmentsAllowed: true,
  storeId: "22222222-2222-4222-8222-222222222222",
  storeName: "Мебель Магас",
  installment: null,
};
const facets = {
  total: 2,
  price: { minKop: 4_599_000, maxKop: 8_999_000 },
  stores: [
    { id: phone.storeId, name: phone.storeName, count: 1 },
    { id: sofa.storeId, name: sofa.storeName, count: 1 },
  ],
  cities: [
    { id: 1, name: "Назрань", count: 1 },
    { id: 2, name: "Магас", count: 1 },
  ],
  categories: [
    { id: 1, count: 1 },
    { id: 2, count: 1 },
    { id: 4, count: 1 },
    { id: 5, count: 1 },
  ],
  priceBins: [1, 0, 0, 0, 0, 1],
  filters: [] as {
    name: string;
    kind: "list" | "chips";
    valuesTotal: number;
    values: { value: string; count: number }[];
  }[],
};
/** Дерево разделов: «Планшеты» и «Прочее» без товаров — их не видно. */
const tree = [
  { id: 1, parentId: null, name: "Смартфоны и гаджеты", icon: "smartphone", sort: 10 },
  { id: 4, parentId: null, name: "Мебель", icon: "sofa", sort: 50 },
  { id: 6, parentId: null, name: "Прочее", icon: "layout-grid", sort: 70 },
  { id: 5, parentId: 4, name: "Диваны и кресла", icon: "sofa", sort: 110 },
  { id: 2, parentId: 1, name: "Смартфоны", icon: "smartphone", sort: 120 },
  { id: 3, parentId: 1, name: "Планшеты", icon: "tablet", sort: 121 },
];
const row = (name: string) => ({ name: C.tree.rowLabel(name, 1) });

/** Последний запрос ленты — его строка запроса. */
const lastQuery = () => sdk.listCatalog.mock.lastCall?.[0]?.query as Record<string, unknown>;

// Экраны грузятся заранее: первая загрузка под нагрузкой полного прогона дольше
// 5 с и съедала бы время первого теста.
beforeAll(async () => {
  await import("../app/(tabs)/catalog");
  await import("../app/(tabs)/installments");
}, 60_000);

beforeEach(() => {
  vi.clearAllMocks();
  params = {};
  sdk.getCatalogFacets.mockReturnValue(ok(facets));
  sdk.listCatalogCategories.mockReturnValue(ok({ items: tree }));
});

describe("«Товары»: витрина", () => {
  it("сетка: фото листаются, цена, «X ₽ × N мес», под заказ, магазин; «Найдено N»; нажатие — товар", async () => {
    const { default: Catalog } = await import("../app/(tabs)/catalog");
    sdk.listCatalog.mockReturnValue(ok({ items: [phone, sofa], nextCursor: null }));
    const r = renderScreen(<Catalog />);
    const card = await screen.findByRole("button", { name: /^Samsung Galaxy A55, 45990 рублей/ });
    expect(card.getAttribute("aria-label")).toContain(C.card.perMonthLabel("7100 рублей", 6));
    expect(await screen.findByText(C.found(2))).toBeTruthy();
    const text = r.container.textContent?.replace(/\s/g, " ") ?? "";
    expect(text).toContain("7 100 ₽ × 6 мес");
    expect(text).toContain("Мебель Магас");
    // Оба фото телефона — в плитке (листаются); без фото — картинка вида товара.
    expect(r.container.innerHTML).toContain("/v1/files/f1?exp=1&amp;sig=s");
    expect(r.container.innerHTML).toContain("/v1/files/f2?exp=1&amp;sig=s");
    expect(screen.getByTestId("art-couch")).toBeTruthy();
    const sofaCard = screen.getByRole("button", { name: /^Диван/ });
    expect(sofaCard.getAttribute("aria-label")).toContain(C.card.onOrder);
    expect(sofaCard.getAttribute("aria-label")).not.toContain("в месяц");
    fireEvent.click(card);
    expect(router.push).toHaveBeenCalledWith("/product/p1");
    // Заявки, избранного и корзины в этой итерации нет.
    expect(screen.queryByRole("button", { name: /Оформить|Избранн|Корзин/ })).toBeNull();
  });

  it("«Каталог»: гармошка — один корень открыт, «Все товары раздела», лист — фильтр и чип; плиток нет", async () => {
    const { default: Catalog } = await import("../app/(tabs)/catalog");
    sdk.listCatalog.mockReturnValue(ok({ items: [phone], nextCursor: null }));
    renderScreen(<Catalog />);
    await screen.findByRole("button", { name: /^Samsung/ });
    // Круглых плиток разделов больше нет.
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByTestId("catalog-tree")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: C.tree.open }));
    const box = await screen.findByTestId("catalog-tree");
    // Лента спрятана, пока открыт каталог; разделы без товаров не видны.
    expect(screen.queryByRole("button", { name: /^Samsung/ })).toBeNull();
    expect(within(box).queryByRole("button", { name: /Прочее/ })).toBeNull();

    fireEvent.click(within(box).getByRole("button", row("Смартфоны и гаджеты")));
    expect(within(box).getByRole("button", { name: C.tree.all("1") })).toBeTruthy();
    expect(within(box).getByRole("button", row("Смартфоны"))).toBeTruthy();
    expect(within(box).queryByRole("button", { name: /Планшеты/ })).toBeNull();
    // Открыт один корень: «Мебель» сворачивает «Смартфоны и гаджеты».
    fireEvent.click(within(box).getByRole("button", row("Мебель")));
    expect(within(box).queryByRole("button", row("Смартфоны"))).toBeNull();
    expect(within(box).getByRole("button", row("Диваны и кресла"))).toBeTruthy();

    // «Все товары раздела» — фильтр корнем, каталог закрывается, раздел — чип.
    fireEvent.click(within(box).getByRole("button", { name: C.tree.all("1") }));
    await waitFor(() => expect(lastQuery()).toEqual({ category: 4 }));
    expect(screen.queryByTestId("catalog-tree")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: F.clearChip("Мебель") }));
    await waitFor(() => expect(lastQuery()).toEqual({}));

    // Лист и поиск (после паузы) — вместе в запросе.
    fireEvent.click(screen.getByRole("button", { name: C.tree.open }));
    const again = await screen.findByTestId("catalog-tree");
    fireEvent.click(within(again).getByRole("button", row("Смартфоны и гаджеты")));
    fireEvent.click(within(again).getByRole("button", row("Смартфоны")));
    await waitFor(() => expect(lastQuery()).toEqual({ category: 2 }));
    expect(screen.getByRole("button", { name: F.clearChip("Смартфоны") })).toBeTruthy();
    // Снова открыли — корень выбранного уже раскрыт, выбранный лист отмечен.
    fireEvent.click(screen.getByRole("button", { name: C.tree.open }));
    const marked = await screen.findByTestId("catalog-tree");
    expect(within(marked).getByRole("button", row("Смартфоны")).getAttribute("aria-selected")).toBe(
      "true",
    );
    expect(
      within(marked)
        .getByRole("button", { name: C.tree.all("1") })
        .getAttribute("aria-selected"),
    ).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: C.tree.close }));
    fireEvent.change(screen.getByLabelText(C.search), { target: { value: " galaxy " } });
    await waitFor(() => expect(lastQuery()).toEqual({ q: "galaxy", category: 2 }), {
      timeout: MARKETPLACE.searchDelayMs + 1_000,
    });
    // Дерево спрошено один раз: держим его долго.
    expect(sdk.listCatalogCategories).toHaveBeenCalledTimes(1);
  });

  it("быстрые фильтры, шторка фильтров (цена, магазин) и сортировка; чип убирает фильтр", async () => {
    const { default: Catalog } = await import("../app/(tabs)/catalog");
    sdk.listCatalog.mockReturnValue(ok({ items: [phone], nextCursor: null }));
    renderScreen(<Catalog />);
    await screen.findByRole("button", { name: /^Samsung/ });

    fireEvent.click(screen.getByRole("switch", { name: F.inStock }));
    await waitFor(() => expect(lastQuery()).toEqual({ inStock: "true" }));

    fireEvent.click(screen.getByRole("button", { name: F.openLabel(1) }));
    const sheet = await screen.findByRole("dialog", { name: F.title });
    // Столбики цены: до ввода «до» в диапазоне все, после — только дешёвые.
    expect(within(sheet).getByRole("img", { name: /^Сколько товаров по ценам/ })).toBeTruthy();
    expect(within(sheet).getAllByTestId("price-bar-in")).toHaveLength(6);
    fireEvent.change(within(sheet).getByLabelText(F.to), { target: { value: "50 000" } });
    expect(within(sheet).getAllByTestId("price-bar-in")).toHaveLength(1);
    fireEvent.click(within(sheet).getByRole("radio", { name: `${phone.storeName} · 1` }));
    fireEvent.click(
      await within(sheet).findByRole("button", { name: F.show(2) }, { timeout: 2_000 }),
    );
    await waitFor(() =>
      expect(lastQuery()).toEqual({ inStock: "true", priceTo: 5_000_000, store: phone.storeId }),
    );
    // Счётчик шторки спрашивал сервер с черновиком.
    expect(sdk.getCatalogFacets).toHaveBeenCalledWith(
      expect.objectContaining({
        query: { inStock: "true", priceTo: 5_000_000, store: phone.storeId },
      }),
    );
    expect(screen.getByRole("button", { name: F.openLabel(3) })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: F.clearChip(phone.storeName) }));
    await waitFor(() => expect(lastQuery()).toEqual({ inStock: "true", priceTo: 5_000_000 }));

    fireEvent.click(screen.getByRole("button", { name: `${F.sort}: ${F.sorts.new}` }));
    fireEvent.click(await screen.findByRole("radio", { name: F.sorts.price_asc }));
    await waitFor(() =>
      expect(lastQuery()).toEqual({ inStock: "true", priceTo: 5_000_000, sort: "price_asc" }),
    );
  });

  it("«Без поручителей» и город (D-125): чип, переключатель и выбор города в шторке", async () => {
    const { default: Catalog } = await import("../app/(tabs)/catalog");
    sdk.listCatalog.mockReturnValue(ok({ items: [phone], nextCursor: null }));
    renderScreen(<Catalog />);
    await screen.findByRole("button", { name: /^Samsung/ });

    fireEvent.click(screen.getByRole("switch", { name: F.noGuarantor }));
    await waitFor(() => expect(lastQuery()).toEqual({ noGuarantor: "true" }));

    fireEvent.click(screen.getByRole("button", { name: F.openLabel(1) }));
    const sheet = await screen.findByRole("dialog", { name: F.title });
    expect(
      within(sheet).getByRole("switch", { name: `${F.noGuarantor}. ${F.noGuarantorHint}` }),
    ).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("radio", { name: "Магас · 1" }));
    fireEvent.click(
      await within(sheet).findByRole("button", { name: F.show(2) }, { timeout: 2_000 }),
    );
    await waitFor(() => expect(lastQuery()).toEqual({ noGuarantor: "true", city: 2 }));
    expect(screen.getByRole("button", { name: F.openLabel(2) })).toBeTruthy();
  });

  it("фильтры раздела (D-114): бренд галочками и «Все N», чипы с числами; другой раздел сбрасывает", async () => {
    const { default: Catalog } = await import("../app/(tabs)/catalog");
    sdk.listCatalog.mockReturnValue(ok({ items: [phone], nextCursor: null }));
    const brands = ["LG", "Samsung", "Atlant", "Haier", "Bosch", "Indesit", "Beko", "Gorenje"];
    sdk.getCatalogFacets.mockReturnValue(
      ok({
        ...facets,
        filters: [
          {
            name: "Бренд",
            kind: "list",
            valuesTotal: brands.length,
            values: brands.map((value, i) => ({ value, count: 10 - i })),
          },
          {
            name: "Система разморозки",
            kind: "chips",
            valuesTotal: 2,
            values: [
              { value: "No Frost", count: 140 },
              { value: "Капельная", count: 96 },
            ],
          },
        ],
      }),
    );
    renderScreen(<Catalog />);
    await screen.findByRole("button", { name: /^Samsung/ });
    fireEvent.click(screen.getByRole("button", { name: C.tree.open }));
    const box = await screen.findByTestId("catalog-tree");
    fireEvent.click(within(box).getByRole("button", row("Смартфоны и гаджеты")));
    fireEvent.click(within(box).getByRole("button", row("Смартфоны")));
    await waitFor(() => expect(lastQuery()).toEqual({ category: 2 }));

    fireEvent.click(screen.getByRole("button", { name: F.openLabel(0) }));
    const sheet = await screen.findByRole("dialog", { name: F.title });
    // Список: первые MARKETPLACE.filterListShown, остальное — «Все 8».
    expect(within(sheet).getAllByRole("checkbox")).toHaveLength(MARKETPLACE.filterListShown);
    fireEvent.click(within(sheet).getByRole("checkbox", { name: F.valueLabel("Samsung", 9) }));
    fireEvent.click(within(sheet).getByRole("button", { name: F.allValues(8) }));
    expect(within(sheet).getAllByRole("checkbox")).toHaveLength(8);
    // Поиск по значениям — от MARKETPLACE.filterSearchFrom.
    fireEvent.change(within(sheet).getByPlaceholderText(F.findValue("Бренд")), {
      target: { value: "gor" },
    });
    expect(within(sheet).getAllByRole("checkbox")).toHaveLength(1);
    fireEvent.click(within(sheet).getByRole("checkbox", { name: F.valueLabel("Gorenje", 3) }));
    fireEvent.click(within(sheet).getByRole("switch", { name: F.valueLabel("No Frost", 140) }));
    fireEvent.click(
      await within(sheet).findByRole("button", { name: F.show(2) }, { timeout: 2_000 }),
    );
    const attrs = { Бренд: ["Samsung", "Gorenje"], "Система разморозки": ["No Frost"] };
    await waitFor(() => expect(lastQuery()).toEqual({ category: 2, attrs: JSON.stringify(attrs) }));
    expect(screen.getByRole("button", { name: F.openLabel(2) })).toBeTruthy();

    // Другой раздел — свои фильтры: характеристики сбрасываются.
    fireEvent.click(screen.getByRole("button", { name: F.clearChip("Смартфоны") }));
    await waitFor(() => expect(lastQuery()).toEqual({}));
  });

  it("лента догружается при прокрутке: следующая страница по курсору сервера", async () => {
    const { default: Catalog } = await import("../app/(tabs)/catalog");
    sdk.listCatalog
      .mockReturnValueOnce(ok({ items: [phone], nextCursor: "next-1" }))
      .mockReturnValueOnce(ok({ items: [sofa], nextCursor: null }));
    renderScreen(<Catalog />);
    await screen.findByRole("button", { name: /^Samsung/ });
    await act(async () => {
      fireEvent.scroll(screen.getByTestId("catalog"), { target: { scrollTop: 400 } });
    });
    expect(await screen.findByRole("button", { name: /^Диван/ })).toBeTruthy();
    expect(lastQuery()).toEqual({ cursor: "next-1" });
  });

  it("пусто: товаров ещё нет; ничего не нашли — «Показать все»; под фильтры нет — «Сбросить фильтры»", async () => {
    const { default: Catalog } = await import("../app/(tabs)/catalog");
    sdk.listCatalog.mockReturnValue(ok({ items: [], nextCursor: null }));
    renderScreen(<Catalog />);
    expect(await screen.findByText(C.emptyTitle)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: C.tree.open }));
    const box = await screen.findByTestId("catalog-tree");
    fireEvent.click(within(box).getByRole("button", row("Мебель")));
    fireEvent.click(within(box).getByRole("button", { name: C.tree.all("1") }));
    expect(await screen.findByText(C.notFoundTitle)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: C.showAll }));
    expect(await screen.findByText(C.emptyTitle)).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: F.zeroDown }));
    expect(await screen.findByText(F.notFoundTitle)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: F.resetAll }));
    expect(await screen.findByText(C.emptyTitle)).toBeTruthy();
  });

  it("каталог: под поиск разделов нет — «пусто» и «Сбросить поиск»", async () => {
    const { default: Catalog } = await import("../app/(tabs)/catalog");
    sdk.listCatalog.mockReturnValue(ok({ items: [], nextCursor: null }));
    sdk.getCatalogFacets.mockImplementation(({ query }: { query: Record<string, unknown> }) =>
      ok(query.q ? { ...facets, total: 0, categories: [] } : facets),
    );
    renderScreen(<Catalog />);
    fireEvent.change(await screen.findByLabelText(C.search), { target: { value: "нет такого" } });
    await waitFor(() => expect(lastQuery()).toEqual({ q: "нет такого" }), {
      timeout: MARKETPLACE.searchDelayMs + 1_000,
    });
    fireEvent.click(screen.getByRole("button", { name: C.tree.open }));
    expect(await screen.findByText(C.tree.emptyTitle)).toBeTruthy();
    expect(screen.queryByTestId("catalog-tree")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: C.tree.resetSearch }));
    expect(await screen.findByTestId("catalog-tree")).toBeTruthy();
    expect(screen.getByLabelText(C.search)).toHaveProperty("value", "");
  });

  it("нет сети — «Нет сети» и «Повторить»", async () => {
    const { default: Catalog } = await import("../app/(tabs)/catalog");
    sdk.listCatalog.mockImplementation(offline);
    renderScreen(<Catalog />);
    expect(await screen.findByText(t.network.offline)).toBeTruthy();
    expect(screen.getByRole("button", { name: t.common.retry })).toBeTruthy();
  });
});

// Карточка товара, заявка и «Мои заявки» — test/requests.test.tsx (D-105).

describe("«Поделиться» (D-126)", () => {
  it("витрина магазина: в вебе без меню — ссылка копируется, «Ссылка скопирована»; без ссылки — кнопки нет", async () => {
    const { setStringAsync } = await import("expo-clipboard");
    const { default: Store } = await import("../app/store/[id]");
    params = { id: phone.storeId };
    const url = "https://klient.example/s/AAAAAAAAAAAAAAAAAAAAAA";
    const card = {
      id: phone.storeId,
      name: phone.storeName,
      description: null,
      address: null,
      phone: null,
      whatsapp: null,
      hours: null,
      since: "2026-11-03",
      productsCount: 1,
      shareUrl: url,
    };
    sdk.getCatalogStore.mockReturnValue(ok(card));
    sdk.listCatalog.mockReturnValue(ok({ items: [phone], nextCursor: null }));
    const view = renderScreen(<Store />);
    fireEvent.click(await screen.findByRole("button", { name: t.buyer.share.button }));
    expect(await screen.findByRole("button", { name: t.buyer.share.copied })).toBeTruthy();
    expect(setStringAsync).toHaveBeenCalledWith(url);
    view.unmount();

    sdk.getCatalogStore.mockReturnValue(ok({ ...card, shareUrl: null }));
    renderScreen(<Store />);
    expect(await screen.findByRole("heading", { name: phone.storeName })).toBeTruthy();
    expect(screen.queryByRole("button", { name: t.buyer.share.button })).toBeNull();
  });
});

describe("витрина магазина", () => {
  it("шапка магазина и его товары — и без рассрочки, с пометкой", async () => {
    const { default: Store } = await import("../app/store/[id]");
    params = { id: phone.storeId };
    sdk.getCatalogStore.mockReturnValue(
      ok({
        id: phone.storeId,
        name: phone.storeName,
        description: "Телефоны и техника с 2015 года",
        address: "Назрань, пр. Базоркина, 12",
        phone: "+79000001001",
        whatsapp: null,
        hours: "Пн–Сб 9:00–19:00",
        since: "2026-11-03",
        productsCount: 2,
        shareUrl: null,
      }),
    );
    const cable = {
      ...phone,
      id: "p5",
      title: "Кабель HDMI, 2 м",
      installmentsAllowed: false,
      installment: null,
    };
    sdk.listCatalog.mockReturnValue(ok({ items: [phone, cable], nextCursor: null }));
    renderScreen(<Store />);
    expect(await screen.findByRole("heading", { name: phone.storeName })).toBeTruthy();
    expect(screen.getByText(`${C.store.verified} · ${C.store.since("2026")}`)).toBeTruthy();
    // «Подать заявку» без товара (D-124) — экран заявки с витрины.
    fireEvent.click(screen.getByRole("button", { name: t.requests.product.apply }));
    expect(router.push).toHaveBeenCalledWith(`/apply-store/${phone.storeId}`);
    const card = await screen.findByRole("button", { name: /^Кабель HDMI/ });
    expect(card.getAttribute("aria-label")).toContain(C.card.cashOnly);
    expect(lastQuery()).toEqual({ store: phone.storeId, cashToo: "true" });
    // Магазин закреплён — в шторке нет выбора магазина.
    fireEvent.click(screen.getByRole("button", { name: F.openLabel(0) }));
    const sheet = await screen.findByRole("dialog", { name: F.title });
    expect(within(sheet).queryByText(F.stores)).toBeNull();
  });
});

describe("фото товара в рассрочках", () => {
  const row = {
    id: "c1",
    number: "А-000001",
    status: "active",
    store: { id: "s1", name: "Электроника Назрань" },
    title: "Samsung Galaxy A55",
    photoUrl: "/v1/files/thumb?exp=1&sig=s",
    itemsCount: 1,
    installmentsTotalKop: 4_246_800,
    paidKop: 710_000,
    waivedKop: 0,
    downPaidKop: 0,
    remainingKop: 3_536_800,
    installmentsCount: 6,
    installmentsPaid: 1,
    nextDueDate: "2026-12-05",
    nextDueKop: 710_000,
    overdueKop: 0,
    overdueDays: 0,
    activatedAt: "2026-11-04T10:00:00Z",
    closedAt: null,
    awaitsMe: false,
  };

  it("карточка рассрочки — фото товара из магазина вместо картинки вида товара", async () => {
    const { default: Home } = await import("../app/(tabs)/installments");
    sdk.listMyContracts.mockReturnValue(
      ok({
        summary: { remainingKop: 3_536_800, overdueKop: 0, overdueDays: 0, next: null },
        contracts: [row, { ...row, id: "c2", photoUrl: null, title: "Диван «Лондон»" }],
      }),
    );
    const r = renderScreen(<Home />);
    await screen.findByRole("button", { name: /^Samsung Galaxy A55, Электроника/ });
    expect(r.container.innerHTML).toContain("/v1/files/thumb?exp=1&amp;sig=s");
    // Без фото — как раньше, картинка вида товара.
    expect(screen.getByTestId("art-couch")).toBeTruthy();
    expect(screen.queryByTestId("art-phone")).toBeNull();
  });
});

describe("избранное (D-113)", () => {
  it("сердечко в плитке: ставит и снимает, товар не открывает; список — в «Избранном»", async () => {
    const { default: Catalog } = await import("../app/(tabs)/catalog");
    sdk.listCatalog.mockReturnValue(ok({ items: [phone, sofa], nextCursor: null }));
    sdk.setFavorite.mockReturnValue(ok({ productId: "p1", favorite: true }));
    renderScreen(<Catalog />);
    await screen.findByRole("button", { name: /^Samsung Galaxy A55, 45990 рублей/ });
    const heart = screen.getByRole("button", { name: `${C.favorites.add}: ${phone.title}` });
    sdk.listFavorites.mockReturnValue(ok({ items: [phone], nextCursor: null }));
    fireEvent.click(heart);
    expect(router.push).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(sdk.setFavorite).toHaveBeenCalledWith(
        expect.objectContaining({ path: { id: "p1" }, body: { favorite: true } }),
      ),
    );
    const on = await screen.findByRole("button", { name: `${C.favorites.remove}: ${phone.title}` });
    expect(on.getAttribute("aria-pressed")).toBe("true");
  });

  it("«Избранное»: сетка с сердечками; пусто — подсказка", async () => {
    const { default: Favorites } = await import("../app/favorites");
    sdk.listFavorites.mockReturnValue(ok({ items: [sofa], nextCursor: null }));
    const r = renderScreen(<Favorites />);
    expect(await screen.findByRole("button", { name: /^Диван/ })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: `${C.favorites.remove}: ${sofa.title}` }),
    ).toBeTruthy();
    r.unmount();
    sdk.listFavorites.mockReturnValue(ok({ items: [], nextCursor: null }));
    renderScreen(<Favorites />);
    expect(await screen.findByText(C.favorites.empty)).toBeTruthy();
  });
});
