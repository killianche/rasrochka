// Поля приложений (09 §4.1, цикл 10): та же высота, что Input и поля кабинета;
// счётчик выключает кнопку на пределе; календарь начинается с понедельника.
import { field, size } from "@rasrochka/tokens";
import { fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithTheme } from "../testing/renderWithTheme";
import { DateField, monthGrid, Select, Stepper } from "./FormFields";

describe("поля форм", () => {
  it("высота поля — токен поля, не меньше цели нажатия", () => {
    expect(field.height).toBe(size.input);
    expect(field.height).toBeGreaterThanOrEqual(size.touch);
  });

  it("выбор показывает подпись выбранного и называет поле для диктора", () => {
    const r = renderWithTheme(
      <Select
        label="Причина"
        value="b"
        options={[
          { value: "a", label: "Брак" },
          { value: "b", label: "Трудности у покупателя" },
        ]}
        onChange={() => {}}
      />,
    );
    expect(r.getByLabelText("Причина: Трудности у покупателя")).toBeTruthy();
  });

  it("дата — нашим форматом", () => {
    const r = renderWithTheme(
      <DateField label="Первая новая дата" value="2026-12-05" onChange={() => {}} />,
    );
    expect(r.getByText("5 декабря 2026 г.")).toBeTruthy();
  });

  it("счётчик: на нижнем пределе «меньше» выключено, «больше» прибавляет", () => {
    const change = vi.fn();
    const r = renderWithTheme(
      <Stepper
        label="Сколько платежей"
        value={1}
        min={1}
        max={6}
        onChange={change}
        decreaseLabel="Меньше платежей"
        increaseLabel="Больше платежей"
      />,
    );
    fireEvent.click(r.getByLabelText("Меньше платежей"));
    expect(change).not.toHaveBeenCalled();
    fireEvent.click(r.getByLabelText("Больше платежей"));
    expect(change).toHaveBeenCalledWith(2);
  });

  it("сетка месяца: декабрь 2026 начинается со вторника (одна пустая клетка)", () => {
    const grid = monthGrid(2026, 12);
    expect(grid[0]).toBeNull();
    expect(grid[1]).toBe(1);
    expect(grid.filter((d) => d !== null)).toHaveLength(31);
  });
});
