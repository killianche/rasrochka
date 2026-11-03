// Системный размер шрифта (Dynamic Type) — через useWindowDimensions().fontScale.
// В вебе он всегда 1, поэтому здесь он подменяется на 2.

import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", async (importOriginal) => {
  const rn = await importOriginal<typeof import("react-native")>();
  return {
    ...rn,
    useWindowDimensions: () => ({ width: 390, height: 844, scale: 2, fontScale: 2 }),
  };
});

import { renderWithTheme } from "../testing/renderWithTheme";
import { Icon } from "./Icon";
import { Clock } from "./icons";

describe("Icon при системном крупном шрифте", () => {
  it("растёт вместе с текстом, но не больше чем в 1,5 раза", () => {
    const r = renderWithTheme(<Icon icon={Clock} label="Ближайший" />);
    const icon = r.getByRole("img", { name: "Ближайший" });
    expect(getComputedStyle(icon).width).toBe("36px");
  });
});
