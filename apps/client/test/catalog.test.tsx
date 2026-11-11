// Витрина площадки (фаза 3, docs/07; 11.11.2026) и фото товара в рассрочках:
// данные — через сгенерированный клиент (здесь подменён), состояния —
// загрузка, пусто, ничего не нашли, нет сети; поиск и разделы уходят в запрос;
// лента догружается; товар — цена, «от X ₽/мес», магазин и «Позвонить».
// Заявок, избранного и переписки нет — и кнопок для них тоже.
import { MARKETPLACE } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { ThemeProvider } from "@rasrochka/ui-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { Linking } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = { push: vi.fn(), back: vi.fn(), replace: vi.fn(), dismissTo: vi.fn() };
let params: Record<string, string> = {};
vi.mock("expo-router", () => ({
  useRouter: () => router,
  useLocalSearchParams: () => params,
  Redirect: ({ href }: { href: string }) => <span data-testid="redirect">{href}</span>,
}));

const sdk = vi.hoisted(() => ({
  listCatalog: vi.fn(),
  getCatalogProduct: vi.fn(),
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

const phone = {
  id: "p1",
  title: "Samsung Galaxy A55",
  priceKop: 4_599_000,
  photoUrl: "/v1/files/f1?exp=1&sig=s",
  storeName: "Электроника Назрань",
  installment: { monthlyKop: 710_000, termMonths: 6, downKop: 920_000 },
};
const sofa = {
  id: "p2",
  title: "Диван угловой «Мадрид»",
  priceKop: 8_999_000,
  photoUrl: null,
  storeName: "Мебель Магас",
  installment: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  params = {};
});

describe("«Товары»: витрина", () => {
  it("сетка: фото, цена, «от X ₽/мес», название и магазин; нажатие — товар", async () => {
    const { default: Catalog } = await import("../app/(tabs)/catalog");
    sdk.listCatalog.mockReturnValue(ok({ items: [phone, sofa], nextCursor: null }));
    const r = renderScreen(<Catalog />);
    const card = await screen.findByRole("button", { name: /^Samsung Galaxy A55, 45990 рублей/ });
    expect(card.getAttribute("aria-label")).toContain(
      t.buyer.catalog.fromMonthlyLabel("7100 рублей"),
    );
    const text = r.container.textContent?.replace(/\s/g, " ") ?? "";
    expect(text).toContain("от 7 100 ₽/мес");
    expect(text).toContain("Мебель Магас");
    // Фото — по полному адресу API; без фото — объёмная картинка вида товара.
    expect(r.container.innerHTML).toContain("/v1/files/f1?exp=1&amp;sig=s");
    expect(screen.getByTestId("art-couch")).toBeTruthy();
    // У дивана рассрочки нет — и «от» нет.
    expect(screen.getByRole("button", { name: /^Диван/ }).getAttribute("aria-label")).not.toContain(
      "в месяц",
    );
    fireEvent.click(card);
    expect(router.push).toHaveBeenCalledWith("/product/p1");
    // Заявки, избранного и корзины в этой итерации нет.
    expect(screen.queryByRole("button", { name: /Оформить|Избранн|Корзин/ })).toBeNull();
  });

  it("поиск (после паузы) и раздел уходят в запрос; «Все» снимает раздел", async () => {
    const { default: Catalog } = await import("../app/(tabs)/catalog");
    sdk.listCatalog.mockReturnValue(ok({ items: [phone], nextCursor: null }));
    renderScreen(<Catalog />);
    await screen.findByRole("button", { name: /^Samsung/ });
    fireEvent.click(screen.getByRole("button", { name: t.buyer.catalog.sections.phones }));
    await waitFor(() =>
      expect(sdk.listCatalog).toHaveBeenLastCalledWith(
        expect.objectContaining({ query: { section: "phones" } }),
      ),
    );
    fireEvent.change(screen.getByLabelText(t.buyer.catalog.search), {
      target: { value: " galaxy " },
    });
    await waitFor(
      () =>
        expect(sdk.listCatalog).toHaveBeenLastCalledWith(
          expect.objectContaining({ query: { q: "galaxy", section: "phones" } }),
        ),
      { timeout: MARKETPLACE.searchDelayMs + 1_000 },
    );
    fireEvent.click(screen.getByRole("button", { name: t.buyer.catalog.all }));
    await waitFor(() =>
      expect(sdk.listCatalog).toHaveBeenLastCalledWith(
        expect.objectContaining({ query: { q: "galaxy" } }),
      ),
    );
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
    expect(sdk.listCatalog).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: { cursor: "next-1" } }),
    );
  });

  it("пусто: товаров ещё нет; ничего не нашли — «Показать все» сбрасывает поиск", async () => {
    const { default: Catalog } = await import("../app/(tabs)/catalog");
    sdk.listCatalog.mockReturnValue(ok({ items: [], nextCursor: null }));
    renderScreen(<Catalog />);
    expect(await screen.findByText(t.buyer.catalog.emptyTitle)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.buyer.catalog.sections.furniture }));
    expect(await screen.findByText(t.buyer.catalog.notFoundTitle)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.buyer.catalog.showAll }));
    expect(await screen.findByText(t.buyer.catalog.emptyTitle)).toBeTruthy();
  });

  it("нет сети — «Нет сети» и «Повторить»", async () => {
    const { default: Catalog } = await import("../app/(tabs)/catalog");
    sdk.listCatalog.mockImplementation(offline);
    renderScreen(<Catalog />);
    expect(await screen.findByText(t.network.offline)).toBeTruthy();
    expect(screen.getByRole("button", { name: t.common.retry })).toBeTruthy();
  });
});

describe("товар витрины", () => {
  const product = {
    id: "p1",
    title: "Samsung Galaxy A55",
    description: "Экран 6,6″, память 256 ГБ",
    priceKop: 4_599_000,
    stockStatus: "in_stock",
    installmentsAllowed: true,
    installment: { monthlyKop: 710_000, termMonths: 6, downKop: 920_000 },
    photos: [
      { url: "/v1/files/a?exp=1&sig=s", thumbUrl: "/v1/files/a2?exp=1&sig=s" },
      { url: "/v1/files/b?exp=1&sig=s", thumbUrl: "/v1/files/b2?exp=1&sig=s" },
    ],
    store: {
      name: "Электроника Назрань",
      address: "Назрань, пр. Базоркина, 12",
      phone: "+79000001001",
      hours: "Пн–Сб 9:00–19:00",
    },
  };

  it("фото листаются, цена, «от X ₽/мес» со сроком и взносом, описание, магазин и «Позвонить»", async () => {
    const { default: Product } = await import("../app/product/[id]");
    params = { id: "p1" };
    sdk.getCatalogProduct.mockReturnValue(ok(product));
    const open = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const r = renderScreen(<Product />);
    expect(await screen.findByRole("heading", { name: product.title })).toBeTruthy();
    expect(sdk.getCatalogProduct).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: "p1" } }),
    );
    expect(screen.getByRole("img", { name: t.buyer.catalog.product.photoOf(1, 2) })).toBeTruthy();
    expect(screen.getByRole("img", { name: t.buyer.catalog.product.photoOf(2, 2) })).toBeTruthy();
    const text = r.container.textContent?.replace(/\s/g, " ") ?? "";
    expect(text).toContain("45 990 ₽");
    expect(text).toContain("от 7 100 ₽/мес");
    expect(text).toContain(t.buyer.catalog.product.terms("6 месяцев", "9 200 ₽"));
    expect(screen.getByText(product.description)).toBeTruthy();
    expect(screen.getByText(t.buyer.catalog.product.inStock)).toBeTruthy();
    expect(screen.getByText(product.store.address)).toBeTruthy();
    expect(screen.getByText(product.store.hours)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.buyer.catalog.product.call }));
    expect(open).toHaveBeenCalledWith("tel:+79000001001");
    open.mockRestore();
  });

  it("золото — без рассрочки; под заказ; без телефона — без «Позвонить»", async () => {
    const { default: Product } = await import("../app/product/[id]");
    params = { id: "p3" };
    sdk.getCatalogProduct.mockReturnValue(
      ok({
        ...product,
        id: "p3",
        title: "Золотые серьги",
        description: null,
        stockStatus: "on_order",
        installmentsAllowed: false,
        installment: null,
        photos: [],
        store: { ...product.store, phone: null, hours: null },
      }),
    );
    renderScreen(<Product />);
    expect(await screen.findByText(t.buyer.catalog.product.noInstallment)).toBeTruthy();
    expect(screen.getByText(t.buyer.catalog.product.onOrder)).toBeTruthy();
    expect(screen.queryByRole("button", { name: t.buyer.catalog.product.call })).toBeNull();
    expect(screen.queryByText(t.buyer.catalog.product.about)).toBeNull();
  });

  it("нет сети — «Нет сети» и «Повторить»", async () => {
    const { default: Product } = await import("../app/product/[id]");
    params = { id: "p1" };
    sdk.getCatalogProduct.mockImplementation(offline);
    renderScreen(<Product />);
    expect(await screen.findByText(t.network.offline)).toBeTruthy();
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
    const { default: Home } = await import("../app/(tabs)/index");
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
