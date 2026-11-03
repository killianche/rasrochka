import { describe, expect, it } from "vitest";
import { propOf } from "../testing/propsOf";
import { renderWithTheme } from "../testing/renderWithTheme";
import { SkeletonList } from "./Skeleton";

describe("SkeletonList", () => {
  it("для читалки — один элемент «Загрузка»", () => {
    const r = renderWithTheme(<SkeletonList rows={2} />);
    const list = r.getByRole("progressbar", { name: "Загрузка" });
    expect(propOf(list, "accessible")).toBe(true);
  });
});
