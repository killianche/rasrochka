// Компоненты лёгкости (цикл 12): пилюля статуса по таблице, «Подробнее»,
// лист снизу, главная сумма, экран успеха, пустое состояние с картинкой.
import { STATUS_LISTS, type StatusKind } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { EmptyState } from "@/components/states/empty-state";
import { BottomSheet } from "./bottom-sheet";
import { Details } from "./details";
import { Inbox } from "./icons";
import { MoneyHero } from "./money-hero";
import { StatusPill, statusLabel } from "./status-pill";
import { SuccessScreen } from "./success-screen";

describe("StatusPill", () => {
  it("любой статус любого вида — иконка и слово из каталога", () => {
    for (const kind of Object.keys(STATUS_LISTS) as StatusKind[]) {
      for (const status of STATUS_LISTS[kind]) {
        const { container, unmount } = render(
          <StatusPill kind={kind as "contract"} status={status as "active"} />,
        );
        const pill = container.querySelector(`[data-status="${status}"]`);
        expect(pill?.querySelector("svg")).not.toBeNull();
        expect(pill?.textContent).toBe(statusLabel(kind as "contract", status as "active"));
        expect(pill?.textContent?.length).toBeGreaterThan(2);
        unmount();
      }
    }
  });

  it("цвет пилюли — тон из таблицы: просрочка красная, оплачен как буква А", () => {
    const { container } = render(
      <>
        <StatusPill kind="installment" status="overdue" />
        <StatusPill kind="installment" status="paid" />
      </>,
    );
    expect(container.querySelector('[data-status="overdue"]')?.className).toContain(
      "bg-tone-danger-soft",
    );
    expect(container.querySelector('[data-status="paid"]')?.className).toContain(
      "bg-tone-good-soft",
    );
  });

  it("проявляется только при смене статуса", () => {
    const { container, rerender } = render(
      <StatusPill kind="contract" status="awaiting_signature" />,
    );
    expect(container.querySelector("[data-status]")?.className).not.toContain("pill-in");
    rerender(<StatusPill kind="contract" status="active" />);
    expect(container.querySelector("[data-status]")?.className).toContain("pill-in");
  });
});

describe("Details", () => {
  it("закрыто — недоступно фокусу и диктору; кнопка раскрывает", async () => {
    render(
      <Details hint="журнал">
        <button type="button">Внутри</button>
      </Details>,
    );
    const toggle = screen.getByRole("button", { name: /Подробнее/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Внутри").closest("[inert]")).not.toBeNull();
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Внутри").closest("[inert]")).toBeNull();
  });
});

describe("BottomSheet", () => {
  it("«Закрыть» закрывает, фокус возвращается на кнопку", async () => {
    function Host() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Ещё
          </button>
          {open ? (
            <BottomSheet title="Действия" onClose={() => setOpen(false)}>
              <p>Распечатать</p>
            </BottomSheet>
          ) : null}
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole("button", { name: "Ещё" });
    await userEvent.click(opener);
    expect(screen.getByRole("heading", { name: "Действия" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: t.common.close }));
    expect(screen.queryByRole("heading", { name: "Действия" })).toBeNull();
    expect(opener).toHaveFocus();
  });
});

describe("MoneyHero", () => {
  it("диктор сразу слышит итог словами", () => {
    render(<MoneyHero label="К оплате сейчас" kop={1_500_000n} />);
    expect(screen.getByText("15000 рублей")).toHaveClass("sr-only");
    expect(screen.getByText("К оплате сейчас")).toBeInTheDocument();
  });
});

describe("SuccessScreen", () => {
  it("одна кнопка «Готово», фраза — статус для диктора, картинка декоративная", async () => {
    const done = vi.fn();
    render(<SuccessScreen art="receipt" title="Платёж принят" onDone={done} />);
    expect(screen.getByRole("status")).toHaveTextContent("Платёж принят");
    expect(screen.getAllByRole("button")).toHaveLength(1);
    // Объявляется только фраза: кнопки в области статуса нет.
    expect(within(screen.getByRole("status")).queryByRole("button")).toBeNull();
    // Рисунок «Рисунок» — svg, скрытый от диктора.
    expect(document.querySelector("svg[data-art='receipt']")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
    await userEvent.click(screen.getByRole("button", { name: t.common.done }));
    expect(done).toHaveBeenCalledOnce();
  });
});

describe("EmptyState с картинкой", () => {
  it("рисунок с размером из токена, скрыт от диктора, одно действие", () => {
    render(
      <EmptyState
        icon={Inbox}
        art="bags"
        title="Покупателей пока нет"
        text="Добавьте первого"
        action={<button type="button">Добавить клиента</button>}
      />,
    );
    const art = document.querySelector("svg[data-art='bags']");
    expect(art?.getAttribute("class")).toContain("size-art-md");
    expect(art?.getAttribute("aria-hidden")).toBe("true");
    // Цвета — переменные темы: «Небо» и «Тетрадь» перекрашивают без перерисовки.
    expect(art?.innerHTML).toContain("var(--color-brand-soft-ink)");
    expect(document.querySelector("img")).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });
});
