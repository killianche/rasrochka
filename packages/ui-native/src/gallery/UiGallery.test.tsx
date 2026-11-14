import { colors } from "@rasrochka/tokens";
import { fireEvent } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithTheme } from "../testing/renderWithTheme";
import { cssRgb as rgb } from "../testing/rgb";
import { UiGallery } from "./UiGallery";

// Галерея рисует весь UI-кит целиком: отдельно тест идёт ~1 с, но в общей
// проверке (turbo гоняет пакеты и базу параллельно на 4 ядрах) доходил до 6,5 с
// и падал по умолчательному пределу 5 с. Проверки не меняются — только время.
describe("UiGallery", { timeout: 15_000 }, () => {
  it("клиентская: главная сумма на материале, рассрочки, график, состояния", () => {
    const r = renderWithTheme(<UiGallery app="client" />, { initialReduceMotion: true });
    expect(r.getByLabelText("84968 рублей")).toBeTruthy();
    expect(r.getByRole("heading", { name: "Мои рассрочки" })).toBeTruthy();
    expect(r.getByLabelText(/^Samsung Galaxy A55, осталось 28268 рублей/)).toBeTruthy();
    expect(r.getByRole("list", { name: "График платежей" })).toBeTruthy();
    expect(r.getByText(/^Нет сети — показываем сохранённое, обновлено в 10:14$/)).toBeTruthy();
  });

  it("бизнес: «Сегодня», принято за день и кого проверить", () => {
    const r = renderWithTheme(<UiGallery app="business" />, { initialReduceMotion: true });
    expect(r.getByLabelText("21400 рублей")).toBeTruthy();
    expect(r.getByText("Проверьте оплату")).toBeTruthy();
  });

  it("переключатели галереи меняют тему и шрифт", () => {
    const r = renderWithTheme(<UiGallery app="client" />, { initialReduceMotion: true });
    const gallery = r.getByTestId("ui-gallery");
    expect(getComputedStyle(gallery).backgroundColor).toBe(rgb(colors.light.canvas));
    fireEvent.click(r.getByRole("radio", { name: "Тёмная" }));
    expect(getComputedStyle(gallery).backgroundColor).toBe(rgb(colors.dark.canvas));
    const large = r.getByRole("switch", { name: "Крупный шрифт" });
    fireEvent.click(large);
    expect(large.getAttribute("aria-checked")).toBe("true");
    // Заголовок раздела — подпись label капителью 13 («Строгий»), ×2 = 26.
    expect(getComputedStyle(r.getByRole("heading", { name: "Мои рассрочки" })).fontSize).toBe(
      "26px",
    );
  });
});
