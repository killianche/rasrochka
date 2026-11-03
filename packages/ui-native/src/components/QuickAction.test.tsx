import { describe, expect, it } from "vitest";
import { renderWithTheme } from "../testing/renderWithTheme";
import { Plus } from "./icons";
import { QuickAction } from "./QuickAction";

describe("QuickAction", () => {
  it("в узком ряду сжимается и не шире ряда: подпись переносится, а не уходит за экран", () => {
    const r = renderWithTheme(<QuickAction icon={Plus} label="Новая рассрочка" />);
    const action = getComputedStyle(r.getByRole("button", { name: "Новая рассрочка" }));
    expect(action.flexShrink).toBe("1");
    expect(action.maxWidth).toBe("100%");
  });
});
