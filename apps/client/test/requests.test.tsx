// Карточка товара и заявка в магазин (витрина «итог», этап 2; D-105, D-107):
// карточка — «от X ₽/мес», «можно без взноса», сроки магазина чипами, магазин,
// характеристики, «Похожие»; внизу WhatsApp, «Позвонить», «Подать заявку»;
// без рассрочки — только связь. Заявка — срок, взнос, телефон из профиля,
// комментарий, ключ повтора; «Заявка отправлена» без статуса; «Мои заявки».
import { t } from "@rasrochka/texts";
import { ThemeProvider } from "@rasrochka/ui-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { Linking } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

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
  getMe: vi.fn(),
  createProductRequest: vi.fn(),
  listMyProductRequests: vi.fn(),
}));
vi.mock("@rasrochka/api-client", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...sdk,
}));

const ok = <T,>(data: T) =>
  Promise.resolve({ data, response: new Response("{}", { status: 200 }) });
const fail = (status: number, code: string, message: string) =>
  Promise.resolve({
    error: { error: { code, message } },
    response: new Response("{}", { status }),
  });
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

const P = t.buyer.catalog.product;
const Q = t.requests;
const STORE = "11111111-1111-4111-8111-111111111111";

const plan = (termMonths: number, monthlyKop: number, downKop = 920_000) => ({
  termMonths,
  monthlyKop,
  lastKop: monthlyKop,
  downKop,
  totalKop: monthlyKop * termMonths + downKop,
});

const product = {
  id: "p1",
  title: "Холодильник LG GA-B509",
  description: "No Frost, 384 л",
  priceKop: 6_299_000,
  stockStatus: "in_stock",
  installmentsAllowed: true,
  installment: { monthlyKop: 524_900, termMonths: 12, downKop: 0 },
  plans: [plan(3, 2_000_000), plan(6, 1_000_000), plan(12, 524_900)],
  zeroDownPlans: [plan(10, 629_900, 0)],
  category: { id: 7, name: "Холодильники", parentId: 4, parentName: "Бытовая техника" },
  attributes: [
    { name: "Объём", value: "384 л" },
    { name: "Разморозка", value: "No Frost" },
  ],
  photos: [{ url: "/v1/files/a?exp=1&sig=s", thumbUrl: "/v1/files/a2?exp=1&sig=s" }],
  store: {
    id: STORE,
    productsCount: 24,
    name: "Электроника Назрань",
    address: "Назрань, пр. Базоркина, 12",
    phone: "+79000001001",
    whatsapp: "+79000001002",
    hours: null,
  },
};

const request = {
  id: "r1",
  productId: "p1",
  title: product.title,
  priceKop: product.priceKop,
  phone: "+79281112233",
  termMonths: 12,
  downKind: "none",
  downKop: null,
  comment: null,
  createdAt: "2026-11-12T10:00:00.000Z",
  cancelledAt: null,
  archived: false,
  photoUrl: null,
  store: { id: STORE, name: product.store.name, phone: "+79000001001", whatsapp: "+79000001002" },
};

// Экраны грузятся заранее: первая загрузка под нагрузкой полного прогона дольше
// 5 с и съедала бы время первого теста.
beforeAll(async () => {
  await import("../app/product/[id]");
  await import("../app/apply/[id]");
  await import("../app/requests");
}, 60_000);

beforeEach(() => {
  vi.clearAllMocks();
  params = { id: "p1" };
  sdk.getCatalogProduct.mockReturnValue(ok(product));
  sdk.listCatalog.mockReturnValue(ok({ items: [], nextCursor: null }));
  sdk.getMe.mockReturnValue(ok({ user: { id: "u1", phone: "+79281112233" }, orgs: [] }));
});

describe("карточка товара", () => {
  it("«от X ₽/мес», без взноса, сроки магазина чипами, магазин; внизу WhatsApp, звонок, «Подать заявку»", async () => {
    const { default: Product } = await import("../app/product/[id]");
    const open = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const r = renderScreen(<Product />);
    expect(await screen.findByRole("heading", { name: product.title })).toBeTruthy();
    const text = () => r.container.textContent?.replace(/\s/g, " ") ?? "";
    expect(text()).toContain("5 249 ₽");
    expect(text()).toContain("62 990 ₽");
    expect(screen.getByText(Q.product.zeroDown)).toBeTruthy();
    // Сроки — из вариантов с взносом и без, по возрастанию; конкретного срока и калькулятора нет.
    expect(screen.getByText(Q.product.terms)).toBeTruthy();
    for (const m of [3, 6, 10, 12]) {
      expect(screen.getByRole("button", { name: P.termChipLabel(m) })).toBeTruthy();
    }
    expect(screen.getByText(Q.product.exactLater)).toBeTruthy();
    expect(screen.queryByTestId("installment-calculator")).toBeNull();
    expect(screen.getByText("384 л")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: `${product.store.name}, ${P.allGoods}` }));
    expect(router.push).toHaveBeenCalledWith(`/store/${STORE}`);

    const bar = screen.getByTestId("product-bar");
    fireEvent.click(within(bar).getByRole("button", { name: P.callLabel(product.store.name) }));
    expect(open).toHaveBeenCalledWith("tel:+79000001001");
    fireEvent.click(within(bar).getByRole("button", { name: P.whatsappLabel(product.store.name) }));
    expect(open).toHaveBeenCalledWith("https://wa.me/79000001002");
    fireEvent.click(within(bar).getByRole("button", { name: Q.product.apply }));
    expect(router.push).toHaveBeenCalledWith("/apply/p1");
    open.mockRestore();
  });

  it("без рассрочки (золото) — ни сроков, ни заявки: только «Позвонить»; под заказ", async () => {
    const { default: Product } = await import("../app/product/[id]");
    sdk.getCatalogProduct.mockReturnValue(
      ok({
        ...product,
        title: "Золотые серьги",
        stockStatus: "on_order",
        installmentsAllowed: false,
        installment: null,
        plans: [],
        zeroDownPlans: [],
        store: { ...product.store, whatsapp: null },
      }),
    );
    renderScreen(<Product />);
    expect(await screen.findByText(P.noInstallment)).toBeTruthy();
    expect(screen.getByText(P.onOrder)).toBeTruthy();
    expect(screen.queryByText(Q.product.terms)).toBeNull();
    expect(screen.queryByText(Q.product.zeroDown)).toBeNull();
    const bar = screen.getByTestId("product-bar");
    expect(within(bar).queryByRole("button", { name: Q.product.apply })).toBeNull();
    expect(within(bar).getByRole("button", { name: P.call })).toBeTruthy();
  });

  it("нет сети — «Нет сети»", async () => {
    const { default: Product } = await import("../app/product/[id]");
    sdk.getCatalogProduct.mockImplementation(offline);
    renderScreen(<Product />);
    expect(await screen.findByText(t.network.offline)).toBeTruthy();
  });
});

describe("заявка в магазин", () => {
  it("срок, «Внесу часть» с суммой, телефон из профиля, комментарий → «Заявка отправлена» без статуса", async () => {
    const { default: Apply } = await import("../app/apply/[id]");
    sdk.createProductRequest.mockReturnValue(
      ok({ ...request, termMonths: 6, downKind: "part", downKop: 1_000_000, replay: false }),
    );
    renderScreen(<Apply />);
    expect(await screen.findByText(Q.apply.title)).toBeTruthy();
    const phone = (await screen.findByDisplayValue(/928/)) as HTMLInputElement;
    expect(phone.value).toContain("928");
    fireEvent.click(screen.getByRole("radio", { name: Q.apply.termChip(6) }));
    fireEvent.click(screen.getByRole("radio", { name: Q.apply.downPart }));
    fireEvent.change(screen.getByLabelText(Q.apply.downAmount), { target: { value: "10 000" } });
    fireEvent.change(screen.getByLabelText(Q.apply.comment), {
      target: { value: "  После 18:00  " },
    });
    fireEvent.click(screen.getByRole("button", { name: Q.apply.send }));

    expect(await screen.findByText(Q.sent.title)).toBeTruthy();
    const call = sdk.createProductRequest.mock.lastCall?.[0];
    expect(call.body).toEqual({
      productId: "p1",
      termMonths: 6,
      downKind: "part",
      downKop: 1_000_000,
      phone: phone.value,
      comment: "После 18:00",
    });
    expect(call.headers["idempotency-key"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(screen.getByText(Q.sent.text(product.store.name))).toBeTruthy();
    expect(screen.getByText(t.requests.wish.join("6 мес", "внесу 10 000 ₽"))).toBeTruthy();
    // Статуса «ждём ответа» нет (D-107).
    expect(screen.queryByText(/ждём/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: Q.sent.mine }));
    expect(router.replace).toHaveBeenCalledWith("/requests");
  });

  it("повтор после ошибки — тот же ключ; заявка уже у магазина — текст сервера; плохой номер — у поля", async () => {
    const { default: Apply } = await import("../app/apply/[id]");
    sdk.createProductRequest
      .mockReturnValueOnce(fail(409, "request.already", Q.api.already))
      .mockReturnValueOnce(fail(400, "request.phone_invalid", Q.api.phoneInvalid));
    renderScreen(<Apply />);
    await screen.findByDisplayValue(/928/);
    fireEvent.click(screen.getByRole("button", { name: Q.apply.send }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText(Q.api.already)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: Q.apply.send }));
    expect(await screen.findByText(Q.apply.phoneInvalid)).toBeTruthy();
    const [a, b] = sdk.createProductRequest.mock.calls.map((c) => c[0].headers["idempotency-key"]);
    expect(a).toBe(b);
    // «Без взноса» по умолчанию, срок — как «от X» в карточке.
    expect(sdk.createProductRequest.mock.calls[0]?.[0].body).toMatchObject({
      termMonths: 12,
      downKind: "none",
      downKop: null,
      comment: null,
    });
  });
});

describe("заявка: взнос и ключ повтора", () => {
  it("взнос не меньше цены — ошибка у поля, отправить нельзя", async () => {
    const { default: Apply } = await import("../app/apply/[id]");
    renderScreen(<Apply />);
    await screen.findByDisplayValue(/928/);
    fireEvent.click(screen.getByRole("radio", { name: Q.apply.downPart }));
    fireEvent.change(screen.getByLabelText(Q.apply.downAmount), { target: { value: "62990" } });
    expect(screen.getByText(Q.apply.downTooBig)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: Q.apply.send }));
    expect(sdk.createProductRequest).not.toHaveBeenCalled();
  });

  it("после отказа сервера правка формы — новый ключ; без правки — тот же", async () => {
    const { default: Apply } = await import("../app/apply/[id]");
    sdk.createProductRequest.mockReturnValue(fail(409, "request.already", Q.api.already));
    renderScreen(<Apply />);
    await screen.findByDisplayValue(/928/);
    const keyOf = (i: number) =>
      sdk.createProductRequest.mock.calls[i]?.[0].headers["idempotency-key"] as string;
    fireEvent.click(screen.getByRole("button", { name: Q.apply.send }));
    await screen.findByText(Q.api.already);
    fireEvent.click(screen.getByRole("button", { name: Q.apply.send }));
    await waitFor(() => expect(sdk.createProductRequest).toHaveBeenCalledTimes(2));
    expect(keyOf(1)).toBe(keyOf(0));
    fireEvent.change(screen.getByLabelText(Q.apply.comment), { target: { value: "Позже" } });
    fireEvent.click(screen.getByRole("button", { name: Q.apply.send }));
    await waitFor(() => expect(sdk.createProductRequest).toHaveBeenCalledTimes(3));
    expect(keyOf(2)).not.toBe(keyOf(0));
  });
});

describe("«Мои заявки»", () => {
  it("товар, магазин, дата, срок и взнос; без статуса магазина; WhatsApp и звонок", async () => {
    const { default: Mine } = await import("../app/requests");
    sdk.listMyProductRequests.mockReturnValue(
      ok({
        items: [request, { ...request, id: "r2", title: "Диван", cancelledAt: request.createdAt }],
      }),
    );
    const open = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    renderScreen(<Mine />);
    expect(await screen.findByText(product.title)).toBeTruthy();
    expect(screen.getAllByText(Q.mine.meta(product.store.name, "12 ноября"))).toHaveLength(2);
    expect(screen.getByText(t.requests.wish.join("12 мес", "без взноса"))).toBeTruthy();
    expect(
      screen.getByText(`${t.requests.wish.join("12 мес", "без взноса")} · ${Q.mine.cancelled}`),
    ).toBeTruthy();
    fireEvent.click(
      screen.getAllByRole("button", {
        name: Q.mine.callLabel(product.store.name),
      })[0] as HTMLElement,
    );
    expect(open).toHaveBeenCalledWith("tel:+79000001001");
    // Подпись строки — все её строки: товар, магазин, дата, срок и взнос.
    const link = screen.getAllByRole("link")[0] as HTMLElement;
    expect(link.textContent).toContain(Q.mine.meta(product.store.name, "12 ноября"));
    expect(link.getAttribute("aria-label")).toBeNull();
    fireEvent.click(link);
    expect(router.push).toHaveBeenCalledWith("/product/p1");
    open.mockRestore();
  });

  it("пусто — «Заявок пока нет»", async () => {
    const { default: Mine } = await import("../app/requests");
    sdk.listMyProductRequests.mockReturnValue(ok({ items: [] }));
    renderScreen(<Mine />);
    expect(await screen.findByText(Q.mine.emptyTitle)).toBeTruthy();
    await waitFor(() => expect(sdk.listMyProductRequests).toHaveBeenCalledTimes(1));
  });
});
