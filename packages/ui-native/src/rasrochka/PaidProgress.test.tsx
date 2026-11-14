// Лента платежей в карточке рассрочки («Строгий», CHARTS.md): отрезок = платёж.
import { describe, expect, it } from "vitest";
import { renderWithTheme } from "../testing/renderWithTheme";
import { PaidProgress } from "./PaidProgress";

const base = { paidKop: 100n, totalKop: 600n, label: "Оплачено 2 из 6 платежей" };

describe("PaidProgress: лента по платежам", () => {
  it("отрезок на платёж: внесённые, ближайший рамкой, впереди; взнос — первым", () => {
    const r = renderWithTheme(
      <PaidProgress {...base} segments={{ total: 6, paid: 2, down: true }} />,
      { initialReduceMotion: true },
    );
    expect(r.getAllByTestId("segment-down")).toHaveLength(1);
    expect(r.getAllByTestId("segment-paid")).toHaveLength(2);
    expect(r.getAllByTestId("segment-next")).toHaveLength(1);
    expect(r.getAllByTestId("segment-ahead")).toHaveLength(3);
    expect(r.queryByRole("progressbar")).toBeNull();
  });

  it("слишком много платежей — сплошная полоса", () => {
    const r = renderWithTheme(<PaidProgress {...base} segments={{ total: 60, paid: 2 }} />, {
      initialReduceMotion: true,
    });
    expect(r.queryAllByTestId("segment-paid")).toHaveLength(0);
    expect(r.getByRole("progressbar")).toBeTruthy();
  });
});
