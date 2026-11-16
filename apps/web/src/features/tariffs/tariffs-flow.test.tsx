// «Условия рассрочки» в кабинете (E1.2): список, создание из готовых условий,
// живой пример, сохранение, ошибки, правка, доступ.
import * as api from "@rasrochka/api-client";
import { t } from "@rasrochka/texts";
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkFail, sdkOffline, sdkOk } from "@/test/sdk";
import { PRESET, toBody } from "./tariff-form";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const TARIFF_ID = "0190a000-0000-7000-8000-0000000000d1";
const presetBody = toBody(PRESET).body as NonNullable<ReturnType<typeof toBody>["body"]>;
const savedTariff = {
  ...presetBody,
  id: TARIFF_ID,
  sort: 1,
  productCount: 0,
  updatedAt: "2026-11-03T10:00:00.000Z",
};
/** Первый экран под нагрузкой полной проверки бывает дольше секунды по умолчанию. */
const SLOW = { timeout: 3000 };
/** «← Условия рассрочки» над заголовком (в меню — ссылка с тем же названием). */
const backLink = () =>
  within(screen.getByRole("main")).getByRole("link", { name: "Варианты рассрочки" });

/** Подсказка или ошибка, связанная с полем через aria-describedby. */
function messageOf(field: HTMLElement): HTMLElement {
  const ids = (field.getAttribute("aria-describedby") ?? "").split(" ").filter(Boolean);
  const box = document.createElement("div");
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el) box.append(el.cloneNode(true));
  }
  return box;
}
/** Рубли с неразрывными пробелами, как печатает formatRub. */
const rub = (text: string) => new RegExp(text.replace(/ /g, "[\\s\\u00a0\\u202f]"));

describe("условия рассрочки", () => {
  beforeEach(() => {
    session.signIn(TOKENS);
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
  });

  it("пусто → «Создать вариант» → готовые условия и пример → сохранить → список", async () => {
    vi.mocked(api.listTariffs)
      .mockReturnValueOnce(sdkOk({ items: [] }))
      .mockReturnValue(sdkOk({ items: [savedTariff] }));
    vi.mocked(api.createTariff).mockReturnValue(sdkOk(savedTariff, 201));

    const { user } = renderApp("/tariffs");
    expect(
      await screen.findByRole("heading", { name: "Вариантов пока нет" }, SLOW),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Создать вариант" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Основной" }, SLOW),
    ).toBeInTheDocument();
    // Пример сразу: 45 990 ₽ при минимальном взносе 9 198 ₽, на 6 мес — 7 250 ₽ в месяц.
    const preview = screen.getByRole("complementary", { name: "Как увидит покупатель" });
    expect(within(preview).getAllByText(rub("7 250 ₽")).length).toBeGreaterThan(0);

    // Магазин меняет наценку на 6 мес — пример пересчитывается сразу.
    const six = screen.getByLabelText("6 месяцев");
    await user.clear(six);
    await user.type(six, "20");
    expect(within(preview).getAllByText(rub("7 400 ₽")).length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Варианты рассрочки" }, SLOW),
    ).toBeInTheDocument();
    expect(api.createTariff).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          name: "Основной",
          terms: [3, 6, 10, 12],
          markup: { mode: "table", table: { "3": 1000, "6": 2000, "10": 2600, "12": 3000 } },
        }),
      }),
    );
    // В списке — честный пример при минимальном взносе: платёж, срок и наценка рядом (D-054).
    expect(
      await screen.findByText(
        rub("от 4 000 ₽ в месяц на 12 месяцев при взносе 9 198 ₽, наценка 11 038 ₽"),
      ),
    ).toBeInTheDocument();
  });

  it("список: «Выключен» и «для N товаров» — тихие метки Tag (цикл 15)", async () => {
    vi.mocked(api.listTariffs).mockReturnValue(
      sdkOk({
        items: [
          {
            ...savedTariff,
            name: "Для телефонов",
            isActive: false,
            appliesTo: "selected",
            productCount: 3,
          },
        ],
      }),
    );
    renderApp("/tariffs");
    const row = await screen.findByRole("link", { name: /Для телефонов/ }, SLOW);
    // Общая метка Tag: «Выключен» — тихая (surface-pressed на строке bg-surface, ревью цикла 15),
    // «для N товаров» — мягкий бренд (редизайн 10.11.2026).
    expect(within(row).getByText(t.tariffs.list.off)).toHaveClass(
      "rounded-full",
      "bg-surface-pressed",
      "text-mute",
      "text-caption",
    );
    expect(within(row).getByText(/^Для выбранных: 3 товар/)).toHaveClass(
      "rounded-full",
      "bg-brand-soft",
      "text-caption",
    );
  });

  it("пустая наценка — ошибка у поля и фокус на нём, запроса нет", async () => {
    vi.mocked(api.listTariffs).mockReturnValue(sdkOk({ items: [] }));
    const { user } = renderApp("/tariffs/new");
    const ten = await screen.findByLabelText("10 месяцев", {}, SLOW);
    await user.clear(ten);
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    // Ошибка — у самого поля (связь aria-describedby), а не где-то на странице.
    await vi.waitFor(() => expect(ten).toHaveAttribute("aria-invalid", "true"));
    expect(messageOf(ten)).toHaveTextContent("Укажите наценку");
    expect(ten).toHaveFocus();
    expect(screen.getByText("Проверьте поля, отмеченные красным")).toBeInTheDocument();
    expect(api.createTariff).not.toHaveBeenCalled();
  });

  it("сервер отклонил правило — ошибка у поля, введённое на месте", async () => {
    vi.mocked(api.createTariff).mockReturnValue(
      sdkFail(400, "tariff.invalid", "Проверьте условия рассрочки", {
        details: [
          {
            field: "body.priceMaxKop",
            code: "price_bounds_invalid",
            message: "Цена «до» — не меньше цены «от»",
          },
        ],
      }),
    );
    const { user } = renderApp("/tariffs/new");
    const name = await screen.findByLabelText("Как назвать этот вариант", {}, SLOW);
    // «Другой способ…» — общий «Подробнее» (цикл 15): кнопка с aria-expanded, сначала свёрнут.
    const advanced = screen.getByRole("button", { name: /Другой способ расчёта/ });
    expect(advanced).toHaveAttribute("aria-expanded", "false");
    await user.clear(name);
    await user.type(name, "Экспресс");
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    // «Цена до» — в свёрнутом «Другом способе…»: блок раскрылся, ошибка у поля.
    await vi.waitFor(() => expect(advanced).toHaveAttribute("aria-expanded", "true"));
    const priceMax = await screen.findByLabelText("до");
    await vi.waitFor(() => expect(priceMax).toHaveAttribute("aria-invalid", "true"));
    expect(messageOf(priceMax)).toHaveTextContent("Цена «до» — не меньше цены «от»");
    expect(name).toHaveValue("Экспресс");
  });

  it("отказ формы по названию (служебные символы) — у поля, по-русски", async () => {
    vi.mocked(api.createTariff).mockReturnValue(
      sdkFail(400, "request.invalid", "Неверные данные запроса", {
        details: [{ field: "body.name", message: "Invalid input" }],
      }),
    );
    const { user } = renderApp("/tariffs/new");
    const name = await screen.findByLabelText("Как назвать этот вариант", {}, SLOW);
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    await vi.waitFor(() => expect(name).toHaveAttribute("aria-invalid", "true"));
    expect(messageOf(name)).toHaveTextContent("без служебных символов");
  });

  it("нет связи при сохранении — понятная ошибка внизу, введённое на месте", async () => {
    vi.mocked(api.createTariff).mockReturnValue(sdkOffline());
    const { user } = renderApp("/tariffs/new");
    const six = await screen.findByLabelText("6 месяцев", {}, SLOW);
    await user.clear(six);
    await user.type(six, "21");
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    expect(await screen.findByText(/Нет сети/)).toBeInTheDocument();
    expect(six).toHaveValue("21");
  });

  it("коэффициент ×1,18 и обратно — значения не теряются, пример тот же", async () => {
    const { user } = renderApp("/tariffs/new");
    await screen.findByLabelText("6 месяцев", {}, SLOW);
    const preview = screen.getByRole("complementary", { name: "Как увидит покупатель" });
    await user.click(screen.getByText(/Другой способ расчёта/));
    await user.click(screen.getByLabelText(/Вводить коэффициентом/));
    expect(screen.getByLabelText("6 месяцев")).toHaveValue("1,18");
    expect(within(preview).getAllByText(rub("7 250 ₽")).length).toBeGreaterThan(0);
    await user.click(screen.getByLabelText(/Вводить коэффициентом/));
    expect(screen.getByLabelText("6 месяцев")).toHaveValue("18");
  });

  it("сумма по цене товара: диапазон, суммы по срокам, пример считает по ним", async () => {
    vi.mocked(api.createTariff).mockImplementation(((options: { body: unknown }) =>
      sdkOk({ ...savedTariff, ...(options.body as object) }, 201)) as never);
    vi.mocked(api.listTariffs).mockReturnValue(sdkOk({ items: [] }));
    const { user } = renderApp("/tariffs/new");
    await screen.findByLabelText("6 месяцев", {}, SLOW);
    await user.click(screen.getByText(/Другой способ расчёта/));
    await user.click(screen.getByLabelText(/Сумма в рублях по цене товара/));
    for (const [term, amount] of [
      ["3 месяца", "3000"],
      ["6 месяцев", "6000"],
      ["10 месяцев", "9000"],
      ["12 месяцев", "11000"],
    ] as const) {
      await user.type(screen.getByLabelText(term), amount);
    }
    const preview = screen.getByRole("complementary", { name: "Как увидит покупатель" });
    // 45 990 − 9 198 = 36 792 + 6 000 = 42 792 / 6 → 7 150 (кратность 50 ₽)
    expect(within(preview).getAllByText(rub("7 150 ₽")).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    await vi.waitFor(() => expect(api.createTariff).toHaveBeenCalled());
    expect(vi.mocked(api.createTariff).mock.calls[0]?.[0]).toMatchObject({
      body: {
        markup: {
          mode: "price_ranges",
          ranges: [
            {
              fromKop: 100_000,
              toKop: 100_000_000,
              amountsKop: { "3": 300_000, "6": 600_000, "10": 900_000, "12": 1_100_000 },
            },
          ],
        },
      },
    });
  });

  it("уход с несохранёнными изменениями — спрашиваем; «Отмена» оставляет введённое", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const { user } = renderApp("/tariffs/new");
    const six = await screen.findByLabelText("6 месяцев", {}, SLOW);
    await user.clear(six);
    await user.type(six, "22");
    await user.click(backLink());
    expect(confirm).toHaveBeenCalledWith("Изменения не сохранены. Уйти без сохранения?");
    expect(screen.getByLabelText("6 месяцев")).toHaveValue("22");
    confirm.mockReturnValue(true);
    vi.mocked(api.listTariffs).mockReturnValue(sdkOk({ items: [] }));
    await user.click(backLink());
    expect(
      await screen.findByRole("heading", { name: "Вариантов пока нет" }, SLOW),
    ).toBeInTheDocument();
    confirm.mockRestore();
  });

  it("правка: условия загружаются, сохраняются заменой целиком", async () => {
    vi.mocked(api.getTariff).mockReturnValue(sdkOk({ ...savedTariff, name: "Экспресс" }));
    vi.mocked(api.updateTariff).mockReturnValue(sdkOk({ ...savedTariff, name: "Экспресс" }));
    vi.mocked(api.listTariffs).mockReturnValue(sdkOk({ items: [savedTariff] }));
    const { user } = renderApp(`/tariffs/${TARIFF_ID}`);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Экспресс" }, SLOW),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    await screen.findByRole("heading", { level: 1, name: "Варианты рассрочки" }, SLOW);
    expect(api.updateTariff).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: TARIFF_ID },
        body: expect.objectContaining({ name: "Экспресс", isActive: true, graceDays: 3 }),
      }),
    );
  });

  it("продавцу раздел закрыт — «Нет доступа», запросов нет", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    renderApp("/tariffs/new");
    expect(await screen.findByRole("heading", { name: "Нет доступа" }, SLOW)).toBeInTheDocument();
    expect(api.listTariffs).not.toHaveBeenCalled();
  });
});
