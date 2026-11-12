import { colors } from "@rasrochka/tokens";
import { describe, expect, it } from "vitest";
import { renderWithTheme } from "../testing/renderWithTheme";
import { cssRgb as rgb } from "../testing/rgb";
import { AppText } from "./AppText";

const style = (el: HTMLElement) => getComputedStyle(el);

describe("AppText", () => {
  it("вариант body: Inter 400, 16/24, цвет ink", () => {
    const r = renderWithTheme(<AppText>Основной текст</AppText>);
    const s = style(r.getByText("Основной текст"));
    expect(s.fontSize).toBe("16px");
    expect(s.lineHeight).toBe("24px");
    expect(s.fontFamily).toContain("Inter_400Regular");
    expect(s.color).toBe(rgb(colors.nebo.ink));
  });

  it("тон берётся из токенов текущей темы", () => {
    const r = renderWithTheme(<AppText tone="mute">Вторичный</AppText>, { initialMode: "tetrad" });
    expect(style(r.getByText("Вторичный")).color).toBe(rgb(colors.tetrad.mute));
  });

  it("крупный шрифт ×2 увеличивает размер и строку", () => {
    const r = renderWithTheme(<AppText variant="heading">Заголовок</AppText>, {
      initialLargeText: true,
    });
    const s = style(r.getByText("Заголовок"));
    expect(s.fontSize).toBe("38px");
    expect(s.lineHeight).toBe("48px");
  });

  it("главная сумма растёт не больше чем в 1,5 раза — иначе не влезает в экран", () => {
    const r = renderWithTheme(<AppText variant="display">84 968 ₽</AppText>, {
      initialLargeText: true,
    });
    expect(style(r.getByText("84 968 ₽")).fontSize).toBe("84px");
  });

  it("numeric — табличные цифры", () => {
    const r = renderWithTheme(<AppText numeric>7 100</AppText>);
    expect(style(r.getByText("7 100")).fontVariant).toBe("tabular-nums");
  });
});
