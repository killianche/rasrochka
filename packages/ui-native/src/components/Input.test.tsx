import { colors } from "@rasrochka/tokens";
import { AccessibilityInfo } from "react-native";
import { describe, expect, it, vi } from "vitest";
import { propOf } from "../testing/propsOf";
import { NB, renderWithTheme } from "../testing/renderWithTheme";
import { cssRgb as rgb } from "../testing/rgb";
import { Card } from "./Card";
import { Input } from "./Input";
import { SearchField } from "./SearchField";

describe("Input", () => {
  it("заливка — surface и на холсте, и в карточке (редизайн 10.11.2026): край читается 3:1", () => {
    const r = renderWithTheme(
      <Card>
        <Input label="Первый взнос" value="10 000" onChangeText={() => {}} />
      </Card>,
    );
    expect(getComputedStyle(r.getByTestId("input-field")).backgroundColor).toBe(
      rgb(colors.light.surface),
    );
  });

  it("подсказка связана с полем: accessibilityHint, суммы словами", () => {
    const r = renderWithTheme(
      <Input label="Первый взнос" hint={`от 9${NB}198 до 36${NB}792${NB}₽`} />,
    );
    expect(propOf(r.getByLabelText("Первый взнос"), "accessibilityHint")).toBe(
      "от 9198 до 36792 рубля",
    );
  });

  it("ошибка заменяет подсказку и объявляется читалкой при появлении", () => {
    const announce = vi.spyOn(AccessibilityInfo, "announceForAccessibility");
    const r = renderWithTheme(<Input label="Телефон" hint="10 цифр после +7" />);
    expect(announce).not.toHaveBeenCalled();
    r.rerender(<Input label="Телефон" hint="10 цифр после +7" error="Номер неполный" />);
    expect(announce).toHaveBeenCalledWith("Номер неполный");
    expect(propOf(r.getByLabelText("Телефон"), "accessibilityHint")).toBe("Номер неполный");
    announce.mockRestore();
  });

  it("поле сжимается в узком ряду (minWidth 0), а не вылезает за экран", () => {
    const r = renderWithTheme(<Input label="Первый взнос" />);
    expect(getComputedStyle(r.getByLabelText("Первый взнос")).minWidth).toBe("0px");
  });
});

describe("SearchField", () => {
  it("поле поиска тоже сжимается (minWidth 0)", () => {
    const r = renderWithTheme(
      <SearchField value="" onChangeText={() => {}} placeholder="Имя, телефон или товар" />,
    );
    expect(getComputedStyle(r.getByLabelText("Имя, телефон или товар")).minWidth).toBe("0px");
  });
});
