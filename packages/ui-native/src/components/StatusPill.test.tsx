import { SCHEDULE_STATUSES, STATUS_LISTS, type StatusKind } from "@rasrochka/rules";
import { describe, expect, it } from "vitest";
import { propOf } from "../testing/propsOf";
import { NB, renderWithTheme } from "../testing/renderWithTheme";
import { lookOf, PAYMENT_STATUSES, StatusPill, statusAppearance } from "./StatusPill";

describe("StatusPill: статус никогда не передаётся только цветом", () => {
  it("статусы графика — SCHEDULE_STATUSES из packages/rules", () => {
    expect([...PAYMENT_STATUSES]).toEqual([...SCHEDULE_STATUSES]);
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

  it("цвета — общие тона ленты и букв: оплачен = А, частично = Б, просрочка = В", () => {
    const table = Object.fromEntries(
      PAYMENT_STATUSES.map((s) => {
        const a = statusAppearance(s);
        return [s, [a.iconName, a.icon, a.ink, a.background]];
      }),
    );
    expect(table).toEqual({
      // Тон good — свои токены (D-144): в «Небе» и «Тетради» они равны бренду.
      paid: ["circle-check", "good", "goodInk", "goodSoft"],
      today: ["calendar-clock", "brand", "badgeInk", "badge"],
      next: ["clock", "brand", "badgeInk", "badge"],
      future: ["circle", "mute", "mute", "surface2"],
      overdue: ["triangle-alert", "danger", "dangerInk", "dangerSoft"],
      partial: ["circle-dashed", "warningInk", "warningInk", "warningSoft"],
      pending: ["hourglass", "warningInk", "warningInk", "warningSoft"],
      moved: ["calendar-sync", "mute", "mute", "surface2"],
      closed: ["badge-check", "good", "goodInk", "goodSoft"],
      refunded: ["undo-2", "mute", "mute", "surface2"],
      // Первый взнос (D-103) — свой сиреневый тон и кошелёк.
      down: ["wallet", "down", "downInk", "downSoft"],
    });
  });

  it("любой статус любого вида — пилюля с иконкой и непустой подписью", () => {
    for (const kind of Object.keys(STATUS_LISTS) as StatusKind[]) {
      for (const status of STATUS_LISTS[kind]) {
        const look = lookOf(kind, status as never);
        expect(look.glyph).toBeTruthy();
        expect(look.label.length).toBeGreaterThan(2);
      }
    }
  });

  it("договор и магазин — тем же компонентом", () => {
    const r = renderWithTheme(
      <>
        <StatusPill kind="contract" status="active" />
        <StatusPill kind="org" status="blocked" />
      </>,
    );
    expect(r.getByTestId("status-active").textContent).toBe("Действует");
    expect(r.getByTestId("status-blocked").textContent).toBe("Заблокирован");
  });
});
