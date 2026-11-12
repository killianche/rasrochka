import { colors } from "@rasrochka/tokens";
import { fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithTheme } from "../testing/renderWithTheme";
import { cssRgb as rgb } from "../testing/rgb";
import { LinkButton } from "./LinkButton";

describe("LinkButton", () => {
  it("тихая ссылка: подчёркнутый текст mute, цель нажатия от 44", () => {
    const onPress = vi.fn();
    const r = renderWithTheme(<LinkButton title="Как это работает" onPress={onPress} />);
    const link = r.getByRole("button", { name: "Как это работает" });
    fireEvent.click(link);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(getComputedStyle(link).minHeight).toBe("44px");
    const text = getComputedStyle(r.getByText("Как это работает"));
    expect(text.color).toBe(rgb(colors.nebo.mute));
    expect(text.textDecorationLine ?? text.textDecoration).toContain("underline");
  });

  it("ссылка бренда: цвет brand", () => {
    const r = renderWithTheme(<LinkButton title="Заменить" tone="brand" />, {
      initialMode: "tetrad",
    });
    expect(getComputedStyle(r.getByText("Заменить")).color).toBe(rgb(colors.tetrad.brand));
  });
});
