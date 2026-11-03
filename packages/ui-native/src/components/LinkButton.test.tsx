import { fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithTheme } from "../testing/renderWithTheme";
import { LinkButton } from "./LinkButton";

describe("LinkButton", () => {
  it("тихая ссылка: подчёркнутый текст mute, цель нажатия от 44", () => {
    const onPress = vi.fn();
    const r = renderWithTheme(<LinkButton title="Мне трудно платить" onPress={onPress} />);
    const link = r.getByRole("button", { name: "Мне трудно платить" });
    fireEvent.click(link);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(getComputedStyle(link).minHeight).toBe("44px");
    const text = getComputedStyle(r.getByText("Мне трудно платить"));
    expect(text.color).toBe("rgb(80, 90, 99)");
    expect(text.textDecorationLine ?? text.textDecoration).toContain("underline");
  });

  it("ссылка бренда: цвет brand", () => {
    const r = renderWithTheme(<LinkButton title="Заменить" tone="brand" />, {
      initialMode: "dark",
    });
    expect(getComputedStyle(r.getByText("Заменить")).color).toBe("rgb(0, 168, 126)");
  });
});
