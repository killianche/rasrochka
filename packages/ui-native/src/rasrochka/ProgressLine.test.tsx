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

  it("первый взнос (D-103) — своя первая часть полосы; доля и слова — вместе с ним", () => {
    const r = renderWithTheme(
      <ProgressLine paidKop={1260000n} downKop={749900n} totalKop={8308900n} />,
      { initialReduceMotion: true },
    );
    const bar = r.getByRole("progressbar");
    expect(bar.getAttribute("aria-label")).toBe(
      "Оплачено 20099 рублей из 83089 рублей, в том числе взнос 7499 рублей",
    );
    expect(bar.getAttribute("aria-valuenow")).toBe("24");
    expect(r.getByTestId("progress-down")).toBeTruthy();
  });

  it("внесён только взнос — вся заливка цветом взноса, без второй части", () => {
    const r = renderWithTheme(<ProgressLine paidKop={0n} downKop={749900n} totalKop={8308900n} />, {
      initialReduceMotion: true,
    });
    expect(r.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("9");
    expect(r.queryByTestId("progress-down")).toBeNull();
  });

  it("частями (12.11.2026): по части на платёж, каждая — своей долей", () => {
    const parts = [
      { paidKop: 749900n, totalKop: 749900n, down: true },
      { paidKop: 630000n, totalKop: 1260000n },
      { paidKop: 0n, totalKop: 1260000n },
    ];
    const r = renderWithTheme(
      <ProgressLine paidKop={630000n} downKop={749900n} totalKop={3269900n} segments={parts} />,
      { initialReduceMotion: true },
    );
    const fills = r.getAllByTestId("progress-segment");
    expect(fills).toHaveLength(3);
    expect(fills.map((f) => f.style.width)).toEqual(["100%", "50%", "0%"]);
    expect(r.queryByTestId("progress-fill")).toBeNull();
    expect(r.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("42");
  });

  it("частей больше, чем влезает, — сплошная полоса", () => {
    const many = Array.from({ length: 25 }, () => ({ paidKop: 0n, totalKop: 100n }));
    const long = renderWithTheme(<ProgressLine paidKop={0n} totalKop={2500n} segments={many} />, {
      initialReduceMotion: true,
    });
    expect(long.queryByTestId("progress-segment")).toBeNull();
    expect(long.getByTestId("progress-fill")).toBeTruthy();
  });
});
