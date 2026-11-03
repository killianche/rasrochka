import { describe, expect, it } from "vitest";
import { propOf } from "../testing/propsOf";
import { renderWithTheme } from "../testing/renderWithTheme";
import { ProgressLine } from "./ProgressLine";

describe("ProgressLine", () => {
  it("полоса оплаты читается словами и долей", () => {
    const r = renderWithTheme(<ProgressLine paidKop={1420000n} totalKop={4246800n} />, {
      initialReduceMotion: true,
    });
    const bar = r.getByRole("progressbar");
    expect(bar.getAttribute("aria-label")).toBe("Оплачено 14200 рублей из 42468 рублей");
    expect(bar.getAttribute("aria-valuenow")).toBe("33");
    // Без accessible на iOS View не становится элементом и VoiceOver его не читает.
    expect(propOf(bar, "accessible")).toBe(true);
  });

  it("доля не выходит за 0–100", () => {
    const r = renderWithTheme(<ProgressLine paidKop={5000000n} totalKop={4246800n} />, {
      initialReduceMotion: true,
    });
    expect(r.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("100");
  });
});
