// Набор полей (09 §4.1, цикл 10): у каждого элемента одна коробка поля
// (h-field — высота из токена), поле связано с подписью и подсказкой или
// ошибкой, дата — нашим форматом, счётчик выключает кнопку на пределе.
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  AffixInput,
  DateInput,
  Field,
  Input,
  SearchInput,
  Select,
  Stepper,
  Textarea,
} from "./field";

describe("поля форм", () => {
  it("Поле связывает подпись, подсказку и ошибку с элементом", () => {
    const { rerender } = render(
      <Field id="reason" label="Причина" hint="Видно покупателю">
        <Input />
      </Field>,
    );
    const input = screen.getByLabelText("Причина");
    expect(input.id).toBe("reason");
    expect(input.getAttribute("aria-describedby")).toBe("reason-message");
    expect(screen.getByText("Видно покупателю").id).toBe("reason-message");
    expect(input.getAttribute("aria-invalid")).toBeNull();
    rerender(
      <Field id="reason" label="Причина" hint="Видно покупателю" error="Укажите причину">
        <Input />
      </Field>,
    );
    expect(screen.getByLabelText("Причина").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Укажите причину")).toBeTruthy();
  });

  it("у всех однострочных элементов одна высота — h-field", () => {
    render(
      <>
        <Field label="Текст">
          <Input />
        </Field>
        <Field label="Выбор">
          <Select>
            <option>Один</option>
          </Select>
        </Field>
        <Field label="Сумма">
          <AffixInput suffix="₽" />
        </Field>
        <Field label="Дата">
          <DateInput value="2026-12-05" onValueChange={() => {}} />
        </Field>
        <Field label="Платежей">
          <Stepper
            value={2}
            onValueChange={() => {}}
            min={1}
            max={6}
            decreaseLabel="Меньше"
            increaseLabel="Больше"
          />
        </Field>
        <SearchInput aria-label="Поиск" />
      </>,
    );
    const boxes = [
      screen.getByLabelText("Текст"),
      screen.getByLabelText("Выбор"),
      screen.getByLabelText("Сумма").parentElement,
      screen.getByLabelText("Дата").parentElement,
      screen.getByLabelText("Платежей").parentElement,
      screen.getByLabelText("Поиск").parentElement,
    ];
    for (const box of boxes) expect(box?.className).toContain("h-field");
    // Шрифт поля — токен поля (16), а не мельче: iOS не увеличит страницу.
    for (const box of boxes) expect(box?.className).toContain("text-field");
  });

  it("выбор — без системной «пилюли» (appearance-none) и со своей стрелкой", () => {
    render(
      <Field label="Причина">
        <Select>
          <option>Брак</option>
        </Select>
      </Field>,
    );
    const select = screen.getByLabelText("Причина");
    expect(select.className).toContain("appearance-none");
    expect(select.parentElement?.querySelector("svg")).toBeTruthy();
  });

  it("дата — нашим форматом, системный выбор поверх коробки, без своей ширины", () => {
    const change = vi.fn();
    render(
      <Field label="Первая новая дата">
        <DateInput value="2026-12-05" onValueChange={change} />
      </Field>,
    );
    expect(screen.getByText("5 декабря 2026 г.")).toBeTruthy();
    const input = screen.getByLabelText("Первая новая дата") as HTMLInputElement;
    expect(input.type).toBe("date");
    for (const c of ["absolute", "inset-0", "block", "min-w-0", "appearance-none", "opacity-0"]) {
      expect(input.className).toContain(c);
    }
    fireEvent.change(input, { target: { value: "2026-12-10" } });
    expect(change).toHaveBeenCalledWith("2026-12-10");
  });

  it("счётчик: на пределе кнопка выключена, стрелки меняют число", () => {
    const change = vi.fn();
    render(
      <Field label="Сколько платежей">
        <Stepper
          value={6}
          onValueChange={change}
          min={1}
          max={6}
          decreaseLabel="Меньше платежей"
          increaseLabel="Больше платежей"
        />
      </Field>,
    );
    expect((screen.getByLabelText("Больше платежей") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Меньше платежей"));
    expect(change).toHaveBeenCalledWith(5);
    fireEvent.keyDown(screen.getByLabelText("Сколько платежей"), { key: "ArrowUp" });
    expect(change).toHaveBeenLastCalledWith(6);
  });

  it("многострочное — та же рамка, от трёх строк", () => {
    render(
      <Field label="Подробнее">
        <Textarea value="" onChange={() => {}} />
      </Field>,
    );
    const area = screen.getByLabelText("Подробнее");
    expect(area.className).toContain("min-h-field-textarea");
    expect(area.className).toContain("border-(--field-edge)");
  });
});
