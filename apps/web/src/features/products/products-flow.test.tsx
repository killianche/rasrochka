// «Товары» в кабинете (этап 2 плана каталога).
import * as api from "@rasrochka/api-client";
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { PRESET, toBody } from "@/features/tariffs/tariff-form";
import { meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkFail, sdkOffline, sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));
vi.mock("./photos", async (original) => ({
  ...(await original<typeof import("./photos")>()),
  resizePhoto: vi.fn(async () => ({ image: "aW1hZ2U=", thumb: "dGh1bWI=" })),
}));

const SLOW = { timeout: 3000 };
const rub = (text: string) => new RegExp(text.replace(/ /g, "[\\s\\u00a0\\u202f]"));
const tariff = {
  ...(toBody(PRESET).body as NonNullable<ReturnType<typeof toBody>["body"]>),
  id: "0190a000-0000-7000-8000-0000000000d1",
  sort: 1,
  productCount: 0,
  updatedAt: "2026-11-03T10:00:00.000Z",
  moderation: { status: "listed" as const, reason: null },
};
const product = (over: Record<string, unknown> = {}) => ({
  id: "0190a000-0000-7000-8000-0000000000e1",
  title: "Samsung Galaxy A55",
  priceKop: 4_599_000,
  sku: "Т-000001",
  barcode: null,
  description: null,
  stockStatus: "in_stock",
  status: "active",
  installmentEnabled: true,
  archived: false,
  photos: [],
  tariffIds: [],
  attributes: [],
  categoryId: 2,
  categoryAuto: true,
  categoryName: "Смартфоны",
  categoryLocked: false,
  updatedAt: "2026-11-03T10:00:00.000Z",
  moderation: { status: "listed" as const, reason: null },
  ...over,
});
const page = (items: unknown[]) => sdkOk({ items, nextCursor: null });
/** Разделы витрины (D-110): корни и листья; «Прочее» — корень без листьев. */
const categories = [
  { id: 1, parentId: null, name: "Смартфоны и гаджеты", slug: "phones", sort: 10 },
  { id: 4, parentId: null, name: "Мебель", slug: "furniture", sort: 50 },
  { id: 6, parentId: null, name: "Прочее", slug: "other", sort: 70 },
  { id: 5, parentId: 4, name: "Диваны и кресла", slug: "sofas", sort: 110 },
  { id: 2, parentId: 1, name: "Смартфоны", slug: "smartphones", sort: 120 },
];

describe("товары", () => {
  beforeEach(() => {
    window.localStorage.clear();
    session.signIn(TOKENS);
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.listTariffs).mockReturnValue(sdkOk({ items: [tariff] }));
    vi.mocked(api.listProductCategories).mockReturnValue(sdkOk({ items: categories }));
  });

  it("пусто → «Добавить товар» → быстрое окно: фото, название, цена → карточка «от X ₽/мес»", async () => {
    vi.mocked(api.listProducts)
      .mockReturnValueOnce(page([]))
      .mockReturnValue(page([product()]));
    vi.mocked(api.createProduct).mockReturnValue(sdkOk(product(), 201));
    vi.mocked(api.addProductPhoto).mockReturnValue(sdkOk(product(), 201));
    const { user } = renderApp("/products");
    expect(
      await screen.findByRole("heading", { name: "Товаров пока нет" }, SLOW),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Добавить товар" }));

    const dialog = await screen.findByRole("dialog", { name: "Новый товар" }, SLOW);
    await user.upload(
      within(dialog).getByLabelText(/Добавить фото/),
      new File(["x"], "a55.jpg", { type: "image/jpeg" }),
    );
    expect(await within(dialog).findByAltText("Фото 1")).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText("Название"), "Samsung Galaxy A55");
    await user.type(within(dialog).getByLabelText("Цена при оплате сразу, ₽"), "45990");
    // Под ценой сразу платёж по условиям магазина, как в полной форме.
    expect(within(dialog).getByText(rub("от 4 000 ₽ в месяц, 12 месяцев"))).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Сохранить" }));

    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull(), SLOW);
    expect(api.createProduct).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          title: "Samsung Galaxy A55",
          priceKop: 4_599_000,
          sku: null,
          status: "active",
          installmentEnabled: true,
        }),
      }),
    );
    expect(api.addProductPhoto).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: product().id },
        body: { image: "aW1hZ2U=", thumb: "dGh1bWI=" },
      }),
    );
    expect(await screen.findByText("Добавили «Samsung Galaxy A55»", {}, SLOW)).toBeInTheDocument();
    // Карточка: крупно платёж, рядом срок, взнос и наценка того же варианта (D-054).
    const grid = screen.getByRole("list", { name: "Товары" });
    expect(within(grid).getByText(rub("от 4 000 ₽/мес"))).toBeInTheDocument();
    expect(
      within(grid).getByText(rub("12 мес. · взнос 9 198 ₽ · наценка 11 038 ₽")),
    ).toBeInTheDocument();
    // Первая карточка сетки — «Добавить товар».
    expect(within(grid).getByRole("button", { name: "Добавить товар" })).toBeInTheDocument();
  });

  it("быстрое окно: «Сохранить и добавить ещё» — окно пустое для следующего; пустое — ошибки", async () => {
    vi.mocked(api.listProducts).mockReturnValue(page([product()]));
    vi.mocked(api.createProduct).mockReturnValue(sdkOk(product({ title: "Чайник" }), 201));
    const { user } = renderApp("/products");
    await user.click(await screen.findByRole("button", { name: "Добавить товар" }, SLOW));
    const dialog = await screen.findByRole("dialog", { name: "Новый товар" }, SLOW);
    await user.click(within(dialog).getByRole("button", { name: "Сохранить" }));
    expect(within(dialog).getByLabelText("Название")).toHaveAttribute("aria-invalid", "true");
    expect(within(dialog).getByLabelText("Цена при оплате сразу, ₽")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(api.createProduct).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText("Название"), "Чайник");
    await user.type(within(dialog).getByLabelText("Цена при оплате сразу, ₽"), "2990");
    await user.click(within(dialog).getByRole("button", { name: "Сохранить и добавить ещё" }));
    expect(await within(dialog).findByText("Добавили «Чайник»", {}, SLOW)).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Название")).toHaveValue("");
    expect(within(dialog).getByLabelText("Цена при оплате сразу, ₽")).toHaveValue("");
    expect(api.createProduct).toHaveBeenCalledTimes(1);
  });

  it("полная форма: калькулятор по условиям → сохранить → в списке", async () => {
    vi.mocked(api.listProducts).mockReturnValue(page([product()]));
    vi.mocked(api.createProduct).mockReturnValue(sdkOk(product(), 201));
    const { user } = renderApp("/products/new");
    await user.type(await screen.findByLabelText("Название", {}, SLOW), "Samsung Galaxy A55");
    await user.type(screen.getByLabelText("Цена при оплате сразу, ₽"), "45990");
    const calc = screen.getByRole("complementary", { name: "Платёж в месяц" });
    // 45 990 ₽ при взносе 9 198 ₽: 6 мес — 7 250 ₽, 12 мес — 4 000 ₽ (эталон).
    expect(within(calc).getByText(rub("7 250 ₽"))).toBeInTheDocument();
    expect(within(calc).getByText(rub("4 000 ₽"))).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Товары" }, SLOW),
    ).toBeInTheDocument();
    expect(api.createProduct).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          title: "Samsung Galaxy A55",
          priceKop: 4_599_000,
          sku: null,
        }),
      }),
    );
  });

  it("вид «Список» запоминается: строки с «от X ₽ в месяц · 12 мес.», взносом и наценкой", async () => {
    vi.mocked(api.listProducts).mockReturnValue(page([product()]));
    const first = renderApp("/products");
    await first.user.click(await screen.findByLabelText("Список", {}, SLOW));
    // Широкий экран — колонка, узкий — строка под товаром: в разметке обе.
    expect(
      (await screen.findAllByText(rub("от 4 000 ₽ в месяц · 12 мес."), {}, SLOW))[0],
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(rub("взнос 9 198 ₽, наценка 11 038 ₽"), { exact: false })[0],
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Выбрать все загруженные (1)")).toBeInTheDocument();
    first.unmount();

    renderApp("/products");
    expect(await screen.findByLabelText("Список", {}, SLOW)).toBeChecked();
    expect(screen.queryByText(rub("от 4 000 ₽/мес"))).toBeNull();
    expect(
      (await screen.findAllByText(rub("от 4 000 ₽ в месяц · 12 мес."), {}, SLOW))[0],
    ).toBeInTheDocument();
  });

  it("карточки: «Выбрать» — нажатие на карточку выбирает, «Готово» снимает выбор", async () => {
    const a = product();
    const b = product({ id: "0190a000-0000-7000-8000-0000000000e2", title: "Холодильник Atlant" });
    vi.mocked(api.listProducts).mockReturnValue(page([a, b]));
    const { user, router } = renderApp("/products");
    await user.click(await screen.findByRole("button", { name: "Выбрать" }, SLOW));
    await user.click(screen.getByText("Холодильник Atlant"));
    // Карточка не открылась — выбралась.
    expect(router.state.location.pathname).toBe("/products");
    expect(screen.getByLabelText("Выбрать «Холодильник Atlant»")).toBeChecked();
    expect(screen.getByText("Выбрано: 1")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Выбрать все загруженные (2)"));
    expect(screen.getByText("Выбрано: 2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Готово" }));
    expect(screen.queryByText(/Выбрано/)).toBeNull();
    // Вне режима выбора нажатие открывает товар.
    vi.mocked(api.getProduct).mockReturnValue(sdkOk(b));
    await user.click(screen.getByRole("link", { name: "Холодильник Atlant" }));
    await vi.waitFor(() => expect(router.state.location.pathname).toBe(`/products/${b.id}`));
  });

  it("«Загрузить» — одно меню: Excel, фото папкой, выгрузка, образец", async () => {
    vi.mocked(api.listProducts).mockReturnValue(page([product()]));
    const { user } = renderApp("/products");
    await user.click(await screen.findByRole("button", { name: "Загрузить" }, SLOW));
    for (const name of [
      "Загрузить из Excel",
      "Фото папкой или архивом",
      "Выгрузить товары в Excel",
      "Скачать образец Excel",
    ]) {
      expect(await screen.findByRole("menuitem", { name })).toBeInTheDocument();
    }
  });

  it("пустые название и цена — ошибки у полей и фокус, запроса нет", async () => {
    const { user } = renderApp("/products/new");
    const title = await screen.findByLabelText("Название", {}, SLOW);
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    await vi.waitFor(() => expect(title).toHaveAttribute("aria-invalid", "true"));
    await vi.waitFor(() => expect(title).toHaveFocus());
    expect(screen.getByLabelText("Цена при оплате сразу, ₽")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(api.createProduct).not.toHaveBeenCalled();
  });

  it("занятый артикул — ошибка у поля артикула, введённое на месте", async () => {
    vi.mocked(api.createProduct).mockReturnValue(
      sdkFail(409, "product.sku_taken", "Такой артикул уже есть у другого товара", {
        details: [{ field: "body.sku", message: "артикул занят" }],
      }),
    );
    const { user } = renderApp("/products/new");
    await user.type(await screen.findByLabelText("Название", {}, SLOW), "Чайник");
    await user.type(screen.getByLabelText("Цена при оплате сразу, ₽"), "2990");
    const sku = screen.getByLabelText("Артикул · необязательно");
    await user.type(sku, "A55");
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    await vi.waitFor(() => expect(sku).toHaveAttribute("aria-invalid", "true"));
    expect(screen.getByText("Такой артикул уже есть у другого товара")).toBeInTheDocument();
    expect(sku).toHaveValue("A55");
  });

  it("фото не догрузилось — повторное «Сохранить» не создаёт второй товар", async () => {
    vi.mocked(api.createProduct).mockReturnValue(sdkOk(product(), 201));
    vi.mocked(api.updateProduct).mockReturnValue(sdkOk(product()));
    vi.mocked(api.addProductPhoto)
      .mockReturnValueOnce(sdkOffline())
      .mockReturnValue(sdkOk(product()));
    vi.mocked(api.listProducts).mockReturnValue(page([product()]));
    const { user } = renderApp("/products/new");
    await user.type(await screen.findByLabelText("Название", {}, SLOW), "Samsung Galaxy A55");
    await user.type(screen.getByLabelText("Цена при оплате сразу, ₽"), "45990");
    await user.upload(
      screen.getByLabelText(/Добавить фото/),
      new File(["x"], "a55.jpg", { type: "image/jpeg" }),
    );
    await screen.findByText("Фото загрузятся после сохранения: 1");
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    expect(
      await screen.findByText(/Товар сохранён, но не загрузились фото: 1/, {}, SLOW),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    await screen.findByRole("heading", { level: 1, name: "Товары" }, SLOW);
    expect(api.createProduct).toHaveBeenCalledTimes(1);
    expect(api.updateProduct).toHaveBeenCalledTimes(1);
    expect(api.addProductPhoto).toHaveBeenCalledTimes(2);
  });

  it("черновик нового товара хранится на компьютере; «Начать заново» очищает", async () => {
    const first = renderApp("/products/new");
    await first.user.type(await screen.findByLabelText("Название", {}, SLOW), "Чайник Bosch");
    await first.user.click(screen.getByRole("button", { name: "Гарантия" }));
    await first.user.type(screen.getByLabelText("Значение, строка 1"), "1 год");
    await vi.waitFor(() => expect(Object.values(window.localStorage).join("")).toContain("1 год"));
    first.unmount();
    renderApp("/products/new");
    expect(await screen.findByLabelText("Название", {}, SLOW)).toHaveValue("Чайник Bosch");
    expect(screen.getByLabelText("Название, строка 1")).toHaveValue("Гарантия");
    expect(screen.getByLabelText("Значение, строка 1")).toHaveValue("1 год");
    expect(
      screen.getByText("Вернули то, что вы начали вводить в прошлый раз."),
    ).toBeInTheDocument();
  });

  it("характеристики: подсказка добавляет строку, одно поле и повтор — ошибки, пустая строка не уходит", async () => {
    vi.mocked(api.createProduct).mockReturnValue(sdkOk(product(), 201));
    vi.mocked(api.listProducts).mockReturnValue(page([product()]));
    const { user } = renderApp("/products/new");
    await user.type(await screen.findByLabelText("Название", {}, SLOW), "Samsung Galaxy A55");
    await user.type(screen.getByLabelText("Цена при оплате сразу, ₽"), "45990");
    // Раздел: сначала «Подобрать сам» и подсказки «для всех»; выбрали лист —
    // подсказки его корня, «Прочее» (корень без листьев) — тоже пункт.
    const section = screen.getByLabelText("Раздел на витрине");
    expect(section).toHaveValue("");
    expect(screen.getByText("Подберём по названию товара")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Память" })).toBeNull();
    expect(within(section).getByRole("option", { name: "Прочее" })).toBeInTheDocument();
    expect(within(section).getByRole("group", { name: "Мебель" })).toBeInTheDocument();
    await user.selectOptions(section, "Смартфоны");
    expect(section).toHaveValue("2");
    expect(screen.queryByText("Подберём по названию товара")).toBeNull();
    // Телефон — подсказки раздела «Смартфоны и гаджеты»; нажатая уходит из списка.
    await user.click(screen.getByRole("button", { name: "Память" }));
    expect(screen.getByLabelText("Название, строка 1")).toHaveValue("Память");
    await vi.waitFor(() => expect(screen.getByLabelText("Значение, строка 1")).toHaveFocus());
    expect(screen.queryByRole("button", { name: "Память" })).toBeNull();
    await user.keyboard("256 ГБ");

    // Заполнено одно поле из двух — просим второе, запроса нет.
    await user.click(screen.getByRole("button", { name: "Добавить строку" }));
    await vi.waitFor(() => expect(screen.getByLabelText("Название, строка 2")).toHaveFocus());
    await user.keyboard("Цвет");
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    expect(
      screen.getByText("Заполните название и значение — или уберите строку"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Значение, строка 2")).toHaveAttribute("aria-invalid", "true");
    await vi.waitFor(() => expect(screen.getByLabelText("Значение, строка 2")).toHaveFocus());
    await user.keyboard("Чёрный");

    // Название уже есть (без учёта регистра и пробелов) — повтор.
    const name2 = screen.getByLabelText("Название, строка 2");
    await user.clear(name2);
    await user.type(name2, " память ");
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    expect(screen.getByText("Такое название уже есть")).toBeInTheDocument();
    expect(name2).toHaveAttribute("aria-invalid", "true");
    expect(api.createProduct).not.toHaveBeenCalled();

    await user.clear(name2);
    await user.type(name2, "Цвет");
    // Пустая строка при сохранении выбрасывается.
    await user.click(screen.getByRole("button", { name: "Добавить строку" }));
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    await screen.findByRole("heading", { level: 1, name: "Товары" }, SLOW);
    expect(api.createProduct).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          attributes: [
            { name: "Память", value: "256 ГБ" },
            { name: "Цвет", value: "Чёрный" },
          ],
          categoryId: 2,
        }),
      }),
    );
  });

  it("характеристики товара видны в форме и уходят в замене целиком", async () => {
    const saved = product({ attributes: [{ name: "Память", value: "128 ГБ" }] });
    vi.mocked(api.getProduct).mockReturnValue(sdkOk(saved));
    vi.mocked(api.updateProduct).mockReturnValue(sdkOk(saved));
    vi.mocked(api.listProducts).mockReturnValue(page([saved]));
    const { user } = renderApp(`/products/${saved.id}`);
    expect(await screen.findByLabelText("Название, строка 1", {}, SLOW)).toHaveValue("Память");
    const value = screen.getByLabelText("Значение, строка 1");
    expect(value).toHaveValue("128 ГБ");
    await user.clear(value);
    await user.type(value, "256 ГБ");
    await user.click(screen.getByRole("button", { name: "Цвет" }));
    await user.keyboard("Синий");
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    await screen.findByRole("heading", { level: 1, name: "Товары" }, SLOW);
    expect(api.updateProduct).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: saved.id },
        body: expect.objectContaining({
          attributes: [
            { name: "Память", value: "256 ГБ" },
            { name: "Цвет", value: "Синий" },
          ],
        }),
      }),
    );
  });

  it("фото нового товара ждут сохранения и загружаются сразу после него", async () => {
    vi.mocked(api.createProduct).mockReturnValue(sdkOk(product(), 201));
    vi.mocked(api.addProductPhoto).mockReturnValue(sdkOk(product(), 201));
    vi.mocked(api.listProducts).mockReturnValue(page([product()]));
    const { user } = renderApp("/products/new");
    await user.type(await screen.findByLabelText("Название", {}, SLOW), "Samsung Galaxy A55");
    await user.type(screen.getByLabelText("Цена при оплате сразу, ₽"), "45990");
    const file = new File(["x"], "a55.jpg", { type: "image/jpeg" });
    await user.upload(screen.getByLabelText(/Добавить фото/), file);
    expect(await screen.findByText("Фото загрузятся после сохранения: 1")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    await screen.findByRole("heading", { level: 1, name: "Товары" }, SLOW);
    expect(api.addProductPhoto).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: product().id },
        body: { image: "aW1hZ2U=", thumb: "dGh1bWI=" },
      }),
    );
  });

  it("цена в строке: Enter — только цена, строка на месте, фокус на цене, «Отменить» возвращает", async () => {
    vi.mocked(api.listProducts).mockReturnValue(page([product()]));
    vi.mocked(api.bulkProducts).mockReturnValue(sdkOk({ updated: 1, clamped: 0 }));
    const { user } = renderApp("/products");
    await user.click(
      await screen.findByRole("button", { name: rub("Цена 45 990 ₽, изменить") }, SLOW),
    );
    const field = screen.getByLabelText("Новая цена «Samsung Galaxy A55», рублей");
    await user.clear(field);
    await user.type(field, "42990{Enter}");
    await vi.waitFor(() =>
      expect(api.bulkProducts).toHaveBeenLastCalledWith(
        expect.objectContaining({
          body: { ids: [product().id], action: { kind: "price_set", priceKop: 4_299_000 } },
        }),
      ),
    );
    // Не замена всех полей: скрытый товар не вернётся в продажу.
    expect(api.updateProduct).not.toHaveBeenCalled();
    const priceButton = await screen.findByRole("button", { name: rub("Цена 42 990 ₽, изменить") });
    await vi.waitFor(() => expect(priceButton).toHaveFocus());
    expect(api.listProducts).toHaveBeenCalledTimes(1); // список не перезапрашивали
    expect(
      await screen.findByText(rub("Цена «Samsung Galaxy A55»: 45 990 ₽ → 42 990 ₽")),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Отменить" }));
    await vi.waitFor(() =>
      expect(api.bulkProducts).toHaveBeenLastCalledWith(
        expect.objectContaining({
          body: { ids: [product().id], action: { kind: "price_set", priceKop: 4_599_000 } },
        }),
      ),
    );
    expect(
      await screen.findByRole("button", { name: rub("Цена 45 990 ₽, изменить") }),
    ).toBeInTheDocument();
  });

  it("цена в строке: неверно — подсказка и поле открыто; ошибка сервера — откат", async () => {
    vi.mocked(api.listProducts).mockReturnValue(page([product()]));
    vi.mocked(api.bulkProducts).mockReturnValue(sdkOffline());
    const { user } = renderApp("/products");
    await user.click(
      await screen.findByRole("button", { name: rub("Цена 45 990 ₽, изменить") }, SLOW),
    );
    const field = screen.getByLabelText("Новая цена «Samsung Galaxy A55», рублей");
    await user.clear(field);
    await user.type(field, "45 990,50{Enter}");
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText(rub("Целые рубли, например 45 990"))).toBeInTheDocument();
    await user.clear(field);
    await user.type(field, "39990{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(/сети/i);
    expect(
      screen.getByRole("button", { name: rub("Цена 45 990 ₽, изменить") }),
    ).toBeInTheDocument();
  });

  it("карточка после правки цены в строке — со свежей ценой, а не из старого кэша", async () => {
    vi.mocked(api.listProducts).mockReturnValue(page([product()]));
    vi.mocked(api.getProduct)
      .mockReturnValueOnce(sdkOk(product()))
      .mockReturnValue(sdkOk(product({ priceKop: 7_777_700 })));
    vi.mocked(api.bulkProducts).mockReturnValue(sdkOk({ updated: 1, clamped: 0 }));
    const { user, router } = renderApp(`/products/${product().id}`);
    expect(
      ((await screen.findByLabelText("Цена при оплате сразу, ₽", {}, SLOW)) as HTMLInputElement)
        .value,
    ).toMatch(rub("45 990"));
    router.history.push("/products");
    await user.click(
      await screen.findByRole("button", { name: rub("Цена 45 990 ₽, изменить") }, SLOW),
    );
    const field = screen.getByLabelText("Новая цена «Samsung Galaxy A55», рублей");
    await user.clear(field);
    await user.type(field, "77777{Enter}");
    await screen.findByRole("button", { name: rub("Цена 77 777 ₽, изменить") });
    router.history.push(`/products/${product().id}`);
    await vi.waitFor(
      () =>
        expect(
          (screen.getByLabelText("Цена при оплате сразу, ₽") as HTMLInputElement).value,
        ).toMatch(rub("77 777")),
      SLOW,
    );
  });

  it("выбрать несколько → скрыть; в архив → «Отменить» возвращает", async () => {
    const a = product();
    const b = product({ id: "0190a000-0000-7000-8000-0000000000e2", title: "Холодильник Atlant" });
    vi.mocked(api.listProducts).mockReturnValue(page([a, b]));
    vi.mocked(api.bulkProducts).mockReturnValue(sdkOk({ updated: 2, clamped: 0 }));
    const { user } = renderApp("/products");
    await user.click(await screen.findByLabelText("Выбрать «Samsung Galaxy A55»", {}, SLOW));
    await user.click(screen.getByLabelText("Выбрать «Холодильник Atlant»"));
    expect(screen.getByText("Выбрано: 2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ещё" }));
    await user.click(await screen.findByRole("menuitem", { name: "Скрыть" }));
    expect(api.bulkProducts).toHaveBeenLastCalledWith(
      expect.objectContaining({ body: { ids: [a.id, b.id], action: { kind: "hide" } } }),
    );
    expect(await screen.findByText("Готово: изменено 2 товара")).toBeInTheDocument();

    await user.click(await screen.findByLabelText("Выбрать «Samsung Galaxy A55»"));
    await user.click(screen.getByRole("button", { name: "В архив" }));
    await user.click(await screen.findByRole("button", { name: "Отменить" }));
    expect(api.bulkProducts).toHaveBeenLastCalledWith(
      expect.objectContaining({ body: { ids: [a.id], action: { kind: "restore" } } }),
    );
  });

  it("изменить цену у выбранных: пример до применения, +10 %", async () => {
    vi.mocked(api.listProducts).mockReturnValue(page([product()]));
    vi.mocked(api.bulkProducts).mockReturnValue(sdkOk({ updated: 1, clamped: 0 }));
    const { user } = renderApp("/products");
    await user.click(await screen.findByLabelText("Выбрать «Samsung Galaxy A55»", {}, SLOW));
    await user.click(screen.getByRole("button", { name: "Изменить цену" }));
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "Изменить цену у 1 товара" }),
    ).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText("На сколько, %"), "10");
    expect(within(dialog).getByText(rub("45 990 ₽ → 50 589 ₽"))).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Применить" }));
    expect(api.bulkProducts).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: { ids: [product().id], action: { kind: "price_percent", deltaBp: 1000 } },
      }),
    );
  });

  it("дешевле на сумму — без знака минус; ошибка сервера — в самом окне", async () => {
    vi.mocked(api.listProducts).mockReturnValue(page([product()]));
    vi.mocked(api.bulkProducts).mockReturnValue(
      sdkFail(400, "request.invalid", "Проверьте значения и повторите"),
    );
    const { user } = renderApp("/products");
    await user.click(await screen.findByLabelText("Выбрать «Samsung Galaxy A55»", {}, SLOW));
    await user.click(screen.getByRole("button", { name: "Изменить цену" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByLabelText("Дешевле"));
    await user.click(within(dialog).getByLabelText("в рублях"));
    await user.type(within(dialog).getByLabelText("На сколько, ₽"), "1 000");
    expect(within(dialog).getByText(rub("45 990 ₽ → 44 990 ₽"))).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Применить" }));
    expect(api.bulkProducts).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: { ids: [product().id], action: { kind: "price_add", deltaKop: -100_000 } },
      }),
    );
    expect(await within(dialog).findByText("Проверьте значения и повторите")).toBeInTheDocument();
  });

  it("в архиве — одна кнопка «Вернуть из архива»", async () => {
    vi.mocked(api.listProducts).mockReturnValue(page([product({ archived: true })]));
    vi.mocked(api.bulkProducts).mockReturnValue(sdkOk({ updated: 1, clamped: 0 }));
    const { user } = renderApp("/products");
    await user.click(await screen.findByLabelText("Архив", {}, SLOW));
    await user.click(await screen.findByLabelText("Выбрать «Samsung Galaxy A55»", {}, SLOW));
    expect(screen.queryByRole("button", { name: "В архив" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Вернуть из архива" }));
    expect(api.bulkProducts).toHaveBeenLastCalledWith(
      expect.objectContaining({ body: { ids: [product().id], action: { kind: "restore" } } }),
    );
  });

  it("следующая страница не загрузилась — «Повторить», без бесконечных запросов", async () => {
    const many = Array.from({ length: 12 }, (_, i) =>
      product({
        id: `0190a000-0000-7000-8000-0000000001${String(i).padStart(2, "0")}`,
        title: `Товар ${i}`,
      }),
    );
    vi.mocked(api.listProducts)
      .mockReturnValueOnce(sdkOk({ items: many, nextCursor: "next" }))
      .mockReturnValue(sdkOffline());
    const { user } = renderApp("/products");
    // В браузере сетка подгружает сама у конца; без IntersectionObserver — по кнопке.
    await user.click(await screen.findByRole("button", { name: "Показать ещё" }, SLOW));
    expect(
      await screen.findByText("Не все товары загрузились.", { exact: false }, SLOW),
    ).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(vi.mocked(api.listProducts).mock.calls.length).toBeLessThanOrEqual(2);
    expect(screen.getByRole("button", { name: "Повторить" })).toBeInTheDocument();
  });

  it("Enter в поиске с точным артикулом открывает товар (как сканер)", async () => {
    vi.mocked(api.listProducts).mockReturnValue(page([product()]));
    vi.mocked(api.getProduct).mockReturnValue(sdkOk(product()));
    const { user, router } = renderApp("/products");
    const search = await screen.findByLabelText("Найти товар", {}, SLOW);
    await vi.waitFor(() => expect(search).toHaveFocus());
    await user.type(search, "т-000001{Enter}");
    await vi.waitFor(
      () => expect(router.state.location.pathname).toBe(`/products/${product().id}`),
      SLOW,
    );
  });

  it("поиск уходит на сервер; ничего не нашли — понятно, что делать", async () => {
    vi.mocked(api.listProducts)
      .mockReturnValueOnce(page([product()]))
      .mockReturnValue(page([]));
    const { user } = renderApp("/products");
    await user.type(await screen.findByLabelText("Найти товар", {}, SLOW), "xyz");
    expect(
      await screen.findByRole("heading", { name: "Ничего не нашли" }, SLOW),
    ).toBeInTheDocument();
    expect(api.listProducts).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: expect.objectContaining({ q: "xyz", filter: "all" }) }),
    );
  });

  it("кассир смотрит список, но не добавляет и не выбирает; форма закрыта", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    vi.mocked(api.listProducts).mockReturnValue(page([product()]));
    renderApp("/products");
    expect(await screen.findByText("Samsung Galaxy A55", {}, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Добавить товар" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Загрузить" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Выбрать" })).toBeNull();
    expect(screen.queryByLabelText("Выбрать «Samsung Galaxy A55»")).toBeNull();
    // Нет фото — заглушка без призыва: добавить фото кассир не может.
    expect(
      within(screen.getByRole("list", { name: "Товары" })).getByText("Без фото"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Добавить фото")).toBeNull();
  });

  it("раздел сохранённого товара: подобранный — «Сейчас: …», подсказки по нему, выбор уходит числом", async () => {
    const saved = product({ categoryId: 5, categoryAuto: true, title: "Диван «Мальта»" });
    vi.mocked(api.getProduct).mockReturnValue(sdkOk(saved));
    vi.mocked(api.updateProduct).mockReturnValue(
      sdkOk({ ...saved, categoryId: 2, categoryAuto: false }),
    );
    vi.mocked(api.listProducts).mockReturnValue(page([saved]));
    const { user } = renderApp(`/products/${saved.id}`);
    const section = await screen.findByLabelText("Раздел на витрине", {}, SLOW);
    expect(section).toHaveValue("");
    expect(await screen.findByText("Сейчас: Диваны и кресла")).toBeInTheDocument();
    // Подсказки характеристик — по подобранному разделу (мебель).
    expect(screen.getByRole("button", { name: "Спальное место" })).toBeInTheDocument();
    await user.selectOptions(section, "Смартфоны");
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    await vi.waitFor(() =>
      expect(api.updateProduct).toHaveBeenCalledWith(
        expect.objectContaining({ body: expect.objectContaining({ categoryId: 2 }) }),
      ),
    );
  });

  it("раздел закрыт площадкой — выключенным пунктом и уходит как был", async () => {
    const closed = product({ categoryId: 77, categoryAuto: false, categoryName: "Часы" });
    vi.mocked(api.getProduct).mockReturnValue(sdkOk(closed));
    vi.mocked(api.updateProduct).mockReturnValue(sdkOk(closed));
    vi.mocked(api.listProducts).mockReturnValue(page([closed]));
    const { user } = renderApp(`/products/${closed.id}`);
    const section = await screen.findByLabelText("Раздел на витрине", {}, SLOW);
    expect(section).toHaveValue("77");
    await vi.waitFor(() => expect(section).toBeEnabled());
    expect(within(section).getByRole("option", { name: "Часы (раздел закрыт)" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    await vi.waitFor(() =>
      expect(api.updateProduct).toHaveBeenCalledWith(
        expect.objectContaining({ body: expect.objectContaining({ categoryId: 77 }) }),
      ),
    );
  });

  it("запрещённая категория HAL-06: раздел меняет только площадка", async () => {
    const gold = product({
      categoryId: 90,
      categoryAuto: false,
      categoryName: "Ювелирные изделия из золота",
      categoryLocked: true,
    });
    vi.mocked(api.getProduct).mockReturnValue(sdkOk(gold));
    renderApp(`/products/${gold.id}`);
    const section = await screen.findByLabelText("Раздел на витрине", {}, SLOW);
    expect(section).toBeDisabled();
    expect(section).toHaveValue("90");
    expect(
      screen.getByText("Раздел поставила площадка — поменять его может только она"),
    ).toBeInTheDocument();
  });

  it("список разделов не загрузился — сообщение у поля и «Повторить»", async () => {
    vi.mocked(api.listProductCategories)
      .mockReturnValueOnce(sdkOffline())
      .mockReturnValue(sdkOk({ items: categories }));
    const { user } = renderApp("/products/new");
    expect(await screen.findByText("Разделы не загрузились", {}, SLOW)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Повторить" }));
    const section = screen.getByLabelText("Раздел на витрине");
    await vi.waitFor(() =>
      expect(within(section).getByRole("option", { name: "Смартфоны" })).toBeInTheDocument(),
    );
    expect(screen.queryByText("Разделы не загрузились")).toBeNull();
    expect(section).toBeEnabled();
  });

  it("кассир открывает карточку только для просмотра", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    vi.mocked(api.getProduct).mockReturnValue(sdkOk(product()));
    renderApp(`/products/${product().id}`);
    // Карточка, а не серая форма: полей ввода нет, платёж по срокам — на виду.
    expect(
      await screen.findByRole("heading", { level: 1, name: product().title }, SLOW),
    ).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("heading", { name: "Платёж в месяц" })).toBeInTheDocument();
    expect(
      screen.getByText("Менять товары могут владелец магазина и продавец."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Сохранить" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Убрать в архив" })).toBeNull();
  });
});
