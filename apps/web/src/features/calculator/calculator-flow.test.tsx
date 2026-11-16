// «Калькулятор» у прилавка (этап 4 плана каталога).
import * as api from "@rasrochka/api-client";
import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { PRESET, toBody } from "@/features/tariffs/tariff-form";
import { meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const SLOW = { timeout: 3000 };
const rub = (text: string) => new RegExp(text.replace(/ /g, "[\\s\\u00a0\\u202f]"));
const tariff = {
  ...(toBody(PRESET).body as NonNullable<ReturnType<typeof toBody>["body"]>),
  id: "0190a000-0000-7000-8000-0000000000d1",
  sort: 1,
  productCount: 0,
  updatedAt: "2026-11-03T10:00:00.000Z",
};
const product = {
  id: "0190a000-0000-7000-8000-0000000000e1",
  title: "Samsung Galaxy A55",
  priceKop: 4_599_000,
  sku: "SM-A556",
  barcode: null,
  description: null,
  stockStatus: "in_stock",
  status: "active",
  installmentEnabled: true,
  archived: false,
  photos: [],
  tariffIds: [],
  updatedAt: "2026-11-03T10:00:00.000Z",
};

describe("калькулятор у прилавка", () => {
  beforeEach(() => {
    session.signIn(TOKENS);
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    vi.mocked(api.listTariffs).mockReturnValue(sdkOk({ items: [tariff] }));
    vi.mocked(api.listProducts).mockReturnValue(sdkOk({ items: [product], nextCursor: null }));
  });

  it("цена → сразу наименьший платёж; срок ползунком; рядом цена, наценка и стоимость", async () => {
    const { user } = renderApp("/calculator");
    const price = await screen.findByLabelText("Цена товара, ₽", {}, SLOW);
    expect(price).toHaveFocus();
    await user.type(price, "45990");
    const result = screen.getByRole("complementary", { name: "Платёж в месяц" });
    // Эталон 04 §4.5 и каталога: 45 990 ₽ при взносе 9 198 ₽ — 12 мес по 4 000 ₽.
    expect(within(result).getAllByText(rub("4 000 ₽"))[0]).toBeInTheDocument();
    // Одна фраза о платежах на всех поверхностях (цикл 6, В-5).
    expect(
      within(result).getByText(/12 платежей — 11 по 4[\s\u00a0\u202f]000 ₽ и последний/),
    ).toBeInTheDocument();
    expect(within(result).getByText(rub("Наценка за весь срок"))).toBeInTheDocument();
    expect(within(result).getByText(rub("11 038 ₽"))).toBeInTheDocument();
    expect(within(result).getByText(rub("57 028 ₽"))).toBeInTheDocument();
    // Сроки «Основных»: 3, 6, 10, 12 — ползунок по шагам; 1-й шаг — 6 месяцев.
    const term = within(result).getByRole("slider", { name: "Срок" });
    expect(term).toHaveAttribute("aria-valuetext", "12 месяцев");
    fireEvent.change(term, { target: { value: "1" } });
    expect(term).toHaveAttribute("aria-valuetext", "6 месяцев");
    expect(within(result).getAllByText(rub("7 250 ₽"))[0]).toBeInTheDocument();
    expect(
      within(result).getByText(/6 платежей — 5 по 7[\s  ]250 ₽ и последний/),
    ).toBeInTheDocument();
  });

  it("первый взнос: ползунок от наименьшего до наибольшего, поле — точно; вне границ — ошибка", async () => {
    const { user } = renderApp("/calculator");
    await user.type(await screen.findByLabelText("Цена товара, ₽", {}, SLOW), "45990");
    const result = screen.getByRole("complementary", { name: "Платёж в месяц" });
    const down = within(result).getByRole("slider", { name: "Первый взнос" });
    // 20–80 % от 45 990 ₽: 9 198 ₽ … 36 792 ₽; шаг 500 ₽ между краями.
    expect(down).toHaveAttribute("aria-valuetext", expect.stringMatching(rub("9 198 ₽")));
    fireEvent.change(down, { target: { value: down.getAttribute("max") } });
    expect((screen.getByLabelText("Первый взнос, ₽") as HTMLInputElement).value).toMatch(
      rub("36 792"),
    );
    fireEvent.change(down, { target: { value: "1" } });
    expect((screen.getByLabelText("Первый взнос, ₽") as HTMLInputElement).value).toMatch(
      rub("9 500"),
    );
    expect(within(result).getAllByText(rub("9 500 ₽"))[0]).toBeInTheDocument();
    fireEvent.change(down, { target: { value: "0" } });
    expect((screen.getByLabelText("Первый взнос, ₽") as HTMLInputElement).value).toBe("");
    await user.type(screen.getByLabelText("Первый взнос, ₽"), "22995");
    expect(within(result).getAllByText(rub("22 995 ₽"))[0]).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Первый взнос, ₽"));
    await user.type(screen.getByLabelText("Первый взнос, ₽"), "100");
    expect(screen.getByText(/Первый взнос — от 9[\s  ]198 ₽/)).toBeInTheDocument();
  });

  it("подобрать под платёж: варианты, выбор подставляет срок и взнос", async () => {
    const { user } = renderApp("/calculator");
    await user.type(await screen.findByLabelText("Цена товара, ₽", {}, SLOW), "45990");
    await user.type(screen.getByLabelText("Может платить в месяц, ₽"), "6000");
    await user.click(screen.getByRole("button", { name: "Подобрать" }));
    const list = screen.getByRole("list", { name: "Подходящие варианты" });
    const first = within(list).getAllByRole("button")[0] as HTMLElement;
    expect(first).toHaveTextContent(/в месяц/);
    const picked = first.textContent?.match(/^(\d+) (месяц\S*)/);
    await user.click(first);
    const result = screen.getByRole("complementary", { name: "Платёж в месяц" });
    // Выбранный вариант встал в ползунок срока, платёж — не больше названного.
    expect(within(result).getByRole("slider", { name: "Срок" })).toHaveAttribute(
      "aria-valuetext",
      `${picked?.[1]} ${picked?.[2]}`,
    );
    const live = await screen.findByText(/в месяц, \d+ месяц/, {}, SLOW);
    await expect
      .poll(() => Number(live.textContent?.split("₽")[0]?.replace(/\D/g, "")))
      .toBeLessThanOrEqual(6000);
  });

  it("товар — поиском; «Показать покупателю» — крупно, без служебного, «Закрыть» закрывает", async () => {
    const { user } = renderApp("/calculator");
    await user.type(await screen.findByLabelText("Найти товар", {}, SLOW), "a55");
    await user.click(await screen.findByRole("button", { name: /Samsung Galaxy A55/ }, SLOW));
    expect((screen.getByLabelText("Цена товара, ₽") as HTMLInputElement).value).toMatch(
      rub("45 990"),
    );
    await user.click(screen.getByRole("button", { name: "Показать покупателю" }));
    const dialog = screen.getByRole("dialog", { name: "Расчёт для покупателя" });
    expect(within(dialog).getByRole("heading", { name: "Samsung Galaxy A55" })).toBeInTheDocument();
    expect(within(dialog).getByText(/не растёт/)).toBeInTheDocument();
    expect(dialog.textContent).not.toMatch(/%/);
    await user.click(within(dialog).getByRole("button", { name: "Закрыть" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("товар без рассрочки (открыли из карточки) — платёж не показываем", async () => {
    vi.mocked(api.getProduct).mockReturnValue(sdkOk({ ...product, installmentEnabled: false }));
    renderApp(`/calculator?product=${product.id}`);
    expect(
      await screen.findByText("Этот товар продаётся только с оплатой сразу.", {}, SLOW),
    ).toBeInTheDocument();
    expect((screen.getByLabelText("Цена товара, ₽") as HTMLInputElement).value).toMatch(
      rub("45 990"),
    );
  });

  it("цена вне условий — объясняем; взнос, равный цене (условия до 100 %), — текст, а не падение", async () => {
    vi.mocked(api.listTariffs).mockReturnValue(
      sdkOk({ items: [{ ...tariff, downMaxBp: 10_000 }] }),
    );
    const { user } = renderApp("/calculator");
    const price = await screen.findByLabelText("Цена товара, ₽", {}, SLOW);
    await user.type(price, "5");
    expect(screen.getByText(/нет вариантов рассрочки/)).toBeInTheDocument();
    await user.clear(price);
    await user.type(price, "45990");
    await user.type(screen.getByLabelText("Первый взнос, ₽"), "45990");
    expect(screen.getByText(/больше нуля/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Калькулятор" })).toBeInTheDocument();
  });

  it("владельцу — «Настроить» у заголовка ведёт в условия; кассиру — нет", async () => {
    const { unmount } = renderApp("/calculator");
    await screen.findByLabelText("Цена товара, ₽", {}, SLOW);
    expect(screen.queryByRole("link", { name: "Настроить" })).toBeNull();
    unmount();
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    renderApp("/calculator");
    expect(await screen.findByRole("link", { name: "Настроить" }, SLOW)).toHaveAttribute(
      "href",
      "/tariffs",
    );
  });

  it("без условий рассрочки — объясняем; владельцу — ссылка «Настроить варианты»", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.listTariffs).mockReturnValue(sdkOk({ items: [] }));
    renderApp("/calculator");
    expect(
      await screen.findByRole("heading", { name: "Вариантов рассрочки пока нет" }, SLOW),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Настроить варианты" })).toHaveAttribute(
      "href",
      "/tariffs",
    );
  });
});
