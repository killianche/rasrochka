// Карточка рассрочки и календарь платежей (11.11.2026): срок словом и тоном,
// подписи для диктора, нажатие, группы по месяцам.
import { t } from "@rasrochka/texts";
import { fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithTheme } from "../testing/renderWithTheme";
import { dueStatus } from "./Due";
import { InstallmentCard } from "./InstallmentCard";
import { groupByMonth, MonthGroup, monthTitle, PaymentLine } from "./PaymentCalendar";

describe("dueStatus", () => {
  it("срок словом и статус графика: просрочка, срок прошёл, сегодня, завтра, позже, оплачен", () => {
    expect(dueStatus({ kind: "overdue", days: 3 })).toEqual({
      status: "overdue",
      label: t.buyer.due.overdue(3),
    });
    expect(dueStatus({ kind: "late", days: 1 }).status).toBe("pending");
    expect(dueStatus({ kind: "today", days: 0 }).label).toBe(t.buyer.due.today);
    expect(dueStatus({ kind: "soon", days: 1 }).label).toBe(t.buyer.due.tomorrow);
    expect(dueStatus({ kind: "later", days: 12 })).toEqual({
      status: "future",
      label: t.buyer.due.inDays(12),
    });
    expect(dueStatus("paid").status).toBe("paid");
  });
});

describe("InstallmentCard", () => {
  it("одна кнопка с подписью: товар, магазин, ближайший платёж и срок, сколько оплачено", () => {
    const onPress = vi.fn();
    const r = renderWithTheme(
      <InstallmentCard
        title="Samsung Galaxy A55"
        store="Электроника Назрань"
        progress={{
          paidKop: 710_000n,
          totalKop: 4_246_800n,
          paidCount: 1,
          totalCount: 6,
          remainingKop: 3_536_800n,
        }}
        next={{ amountKop: 710_000n, date: "5 декабря", due: { kind: "soon", days: 2 } }}
        onPress={onPress}
      />,
      { initialReduceMotion: true },
    );
    const button = r.getByRole("button");
    const label = button.getAttribute("aria-label") ?? "";
    expect(label).toMatch(/^Samsung Galaxy A55, Электроника Назрань, Ближайший платёж: 5 декабря/);
    expect(label).toContain(t.buyer.due.inDays(2));
    expect(label).toContain(t.buyer.card.paidCount(1, 6));
    expect(r.getByTestId("installment-next")).toBeTruthy();
    fireEvent.click(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("просрочка — красная плитка «К оплате сейчас» вместо ближайшего платежа", () => {
    const r = renderWithTheme(
      <InstallmentCard
        title="Холодильник"
        store="Дом техники"
        overdue={{ amountKop: 710_000n, due: { kind: "overdue", days: 3 } }}
        next={{ amountKop: 710_000n, date: "5 декабря", due: { kind: "later", days: 24 } }}
      />,
      { initialReduceMotion: true },
    );
    expect(r.getByTestId("installment-overdue")).toBeTruthy();
    expect(r.queryByTestId("installment-next")).toBeNull();
    expect(r.getByText(t.buyer.due.overdue(3))).toBeTruthy();
  });
});

describe("календарь платежей", () => {
  it("месяцы подряд в порядке списка, название месяца — с годом только в другом году", () => {
    const groups = groupByMonth(["2026-11-05", "2026-11-20", "2026-12-05", "2027-01-05"], (d) => d);
    expect(groups.map((g) => [g.month, g.items.length])).toEqual([
      ["2026-11", 2],
      ["2026-12", 1],
      ["2027-01", 1],
    ]);
    expect(monthTitle("2026-12", "2026-11-11")).toBe("Декабрь");
    expect(monthTitle("2027-01", "2026-11-11")).toBe("Январь 2027");
  });

  it("строка платежа: дата, товар, сумма и срок — одной подписью; месяц — заголовком с итогом", () => {
    const onPress = vi.fn();
    const r = renderWithTheme(
      <MonthGroup title="Декабрь" total="К оплате 7 100 ₽">
        <PaymentLine
          date="2026-12-05"
          amountKop={710_000n}
          title="Samsung Galaxy A55"
          subtitle="Электроника Назрань"
          status={dueStatus({ kind: "today", days: 0 })}
          onPress={onPress}
        />
      </MonthGroup>,
      { initialReduceMotion: true },
    );
    expect(r.getByRole("heading", { name: "Декабрь" })).toBeTruthy();
    expect(r.getByText("К оплате 7 100 ₽")).toBeTruthy();
    const row = r.getByRole("button");
    expect(row.getAttribute("aria-label")).toMatch(/^5 декабря, Samsung Galaxy A55, 7100 рублей/);
    fireEvent.click(row);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
