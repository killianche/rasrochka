import { colors } from "@rasrochka/tokens";
import { fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithTheme } from "../testing/renderWithTheme";
import { cssRgb as rgb } from "../testing/rgb";
import { Button } from "./Button";

describe("Button", () => {
  it("кнопка с подписью вызывает onPress", () => {
    const onPress = vi.fn();
    const r = renderWithTheme(<Button title="Сообщить об оплате" onPress={onPress} />);
    fireEvent.click(r.getByRole("button", { name: "Сообщить об оплате" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("главная — цвет бренда и текст on-brand, высота от 48", () => {
    const r = renderWithTheme(<Button title="Далее" />);
    const face = r.getByTestId("button-face");
    expect(getComputedStyle(face).backgroundColor).toBe(rgb(colors.nebo.brand));
    expect(getComputedStyle(face).minHeight).toBe("48px");
    expect(getComputedStyle(r.getByText("Далее")).color).toBe(rgb(colors.nebo.onBrand));
  });

  it("контурная — край outline на фоне surface (стоит на карточках)", () => {
    const r = renderWithTheme(<Button title="Не нашёл" variant="outline" />, {
      initialMode: "tetrad",
    });
    const face = getComputedStyle(r.getByTestId("button-face"));
    expect(face.backgroundColor).toBe(rgb(colors.tetrad.surface));
    expect(face.borderTopColor).toBe(rgb(colors.tetrad.outline));
  });

  it("недоступная не нажимается и сообщает об этом читалке", () => {
    const onPress = vi.fn();
    const r = renderWithTheme(<Button title="Далее" disabled onPress={onPress} />);
    const button = r.getByRole("button", { name: "Далее" });
    fireEvent.click(button);
    expect(onPress).not.toHaveBeenCalled();
    expect(button.getAttribute("aria-disabled")).toBe("true");
  });

  it("загрузка: подпись остаётся для читалки, состояние busy", () => {
    const r = renderWithTheme(<Button title="Отправить магазину" loading />);
    const button = r.getByRole("button", { name: "Отправить магазину" });
    expect(button.getAttribute("aria-busy")).toBe("true");
  });
});
