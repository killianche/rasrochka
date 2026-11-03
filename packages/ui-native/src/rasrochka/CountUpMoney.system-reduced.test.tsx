// Системное «Уменьшение движения» (а не переключатель галереи): Reanimated
// читает его при загрузке модуля, поэтому matchMedia подменяется до импортов.

import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
});

import { NB, renderWithTheme } from "../testing/renderWithTheme";
import { CountUpMoney } from "./CountUpMoney";

describe("CountUpMoney при системном уменьшении движения", () => {
  it("сразу итог, без счёта", () => {
    const r = renderWithTheme(<CountUpMoney kop={2140000n} variant="display" />);
    expect(r.getByLabelText("21400 рублей").textContent).toBe(`21${NB}400${NB}₽`);
    expect(r.queryByTestId("count-live")).toBeNull();
  });
});
