import { fireEvent } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { renderWithTheme } from "../testing/renderWithTheme";
import { ChoiceList } from "./ChoiceList";

const ITEMS = [
  { value: "income", label: "Задержали зарплату" },
  { value: "health", label: "Болезнь" },
] as const;

function Harness({ allowNone }: { allowNone?: boolean }) {
  const [v, setV] = useState<"income" | "health" | null>(null);
  return (
    <ChoiceList
      label="Что случилось?"
      items={ITEMS}
      value={v}
      onChange={setV}
      allowNone={allowNone}
    />
  );
}

describe("ChoiceList", () => {
  it("радиогруппа с подписью; строки — radio от 44, выбранная отмечена", () => {
    const r = renderWithTheme(<Harness />);
    expect(r.getByRole("radiogroup", { name: "Что случилось?" })).toBeTruthy();
    const health = r.getByRole("radio", { name: "Болезнь" });
    expect(getComputedStyle(r.getByTestId("choice-health")).minHeight).toBe("44px");
    expect(health.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(health);
    expect(r.getByRole("radio", { name: "Болезнь" }).getAttribute("aria-checked")).toBe("true");
    expect(r.getByRole("radio", { name: "Задержали зарплату" }).getAttribute("aria-checked")).toBe(
      "false",
    );
  });

  it("allowNone: повторное нажатие снимает выбор; без него — нет", () => {
    const a = renderWithTheme(<Harness allowNone />);
    fireEvent.click(a.getByRole("radio", { name: "Болезнь" }));
    fireEvent.click(a.getByRole("radio", { name: "Болезнь" }));
    expect(a.getByRole("radio", { name: "Болезнь" }).getAttribute("aria-checked")).toBe("false");
    a.unmount();
    const b = renderWithTheme(<Harness />);
    fireEvent.click(b.getByRole("radio", { name: "Болезнь" }));
    fireEvent.click(b.getByRole("radio", { name: "Болезнь" }));
    expect(b.getByRole("radio", { name: "Болезнь" }).getAttribute("aria-checked")).toBe("true");
  });
});
