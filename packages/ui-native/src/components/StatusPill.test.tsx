import { describe, expect, it } from "vitest";
import { propOf } from "../testing/propsOf";
import { NB, renderWithTheme } from "../testing/renderWithTheme";
import { PAYMENT_STATUSES, StatusPill, statusAppearance } from "./StatusPill";

describe("StatusPill: статус никогда не передаётся только цветом", () => {
  it("все статусы 09 §2.4", () => {
    expect([...PAYMENT_STATUSES]).toEqual([
      "paid",
      "next",
      "future",
      "overdue",
      "partial",
      "pending",
      "closed",
      "refunded",
    ]);
  });

  for (const status of PAYMENT_STATUSES) {
    it(`${status}: иконка и текст`, () => {
      const r = renderWithTheme(<StatusPill status={status} />);
      const pill = r.getByTestId(`status-${status}`);
      expect(pill.querySelector("svg")).not.toBeNull();
      expect(pill.textContent).toBe(statusAppearance(status).label);
      expect(pill.textContent?.length).toBeGreaterThan(2);
    });
  }

  it("своя подпись: «Просрочка 3 дня», «Оплачено 3 000 из 7 100»", () => {
    const r = renderWithTheme(
      <>
        <StatusPill status="overdue" label={`Просрочка 3${NB}дня`} />
        <StatusPill status="partial" label={`Оплачено 3${NB}000 из 7${NB}100`} />
      </>,
    );
    expect(r.getByTestId("status-overdue").textContent).toBe(`Просрочка 3${NB}дня`);
    expect(r.getByTestId("status-partial").textContent).toBe(`Оплачено 3${NB}000 из 7${NB}100`);
  });

  it("пилюля — один элемент для читалки, суммы словами", () => {
    const r = renderWithTheme(
      <StatusPill status="partial" label={`Оплачено 3${NB}000${NB}₽ из 7${NB}100${NB}₽`} />,
    );
    const pill = r.getByTestId("status-partial");
    expect(pill.getAttribute("aria-label")).toBe("Оплачено 3000 рублей из 7100 рублей");
    expect(propOf(pill, "accessible")).toBe(true);
  });

  it("цвета и иконки по таблице 09 §2.4", () => {
    const table = Object.fromEntries(
      PAYMENT_STATUSES.map((s) => {
        const a = statusAppearance(s);
        return [s, [a.iconName, a.icon, a.ink, a.background]];
      }),
    );
    expect(table).toEqual({
      paid: ["circle-check", "mute", "mute", "surface"],
      next: ["clock", "badgeInk", "badgeInk", "badge"],
      future: ["circle", "mute", "ink", "surface"],
      overdue: ["triangle-alert", "danger", "dangerInk", "dangerSoft"],
      partial: ["circle-dashed", "warningInk", "warningInk", "warningSoft"],
      pending: ["hourglass", "warningInk", "warningInk", "warningSoft"],
      closed: ["badge-check", "badgeInk", "badgeInk", "badge"],
      refunded: ["undo-2", "mute", "mute", "surface"],
    });
  });
});
