import { describe, expect, it } from "vitest";
import { propOf } from "../testing/propsOf";
import { NB, renderWithTheme } from "../testing/renderWithTheme";
import { ScheduleList } from "./ScheduleList";

describe("ScheduleList: строка для читалки — дата, сумма словами, статус", () => {
  const items = [
    { key: "a", date: `5${NB}октября`, amountKop: 710000n, status: "paid" as const },
    {
      key: "b",
      date: `29${NB}декабря`,
      amountKop: 590000n,
      status: "partial" as const,
      paidKop: 300000n,
    },
  ];

  it("оплаченный платёж", () => {
    const r = renderWithTheme(<ScheduleList items={items} />);
    const row = r.getByLabelText(/^5\sоктября, 7100 рублей, оплачен$/);
    expect(propOf(row, "accessible")).toBe(true);
  });

  it("частичная оплата: на экране «Оплачено 3 000 ₽ из 5 900 ₽», для читалки — словами", () => {
    const r = renderWithTheme(<ScheduleList items={items} />);
    expect(
      r.getByLabelText(/^29\sдекабря, 5900 рублей, Оплачено 3000 рублей из 5900 рублей$/),
    ).toBeTruthy();
    expect(r.getByTestId("status-partial").textContent).toBe(
      `Оплачено 3${NB}000${NB}₽ из 5${NB}900${NB}₽`,
    );
  });
});
