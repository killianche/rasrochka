// Стопка карточек (этап 3 «Сейфа»): последняя раскрыта, шапка — кнопка с
// aria-expanded, тело свёрнутой — inert; цвет — по разделу товара или номеру.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { CardStack, hueOf, type StackCard } from "./card-stack";

const card = (id: string, over: Partial<StackCard> = {}): StackCard => ({
  id,
  tone: "late",
  title: `Имя ${id}`,
  amount: <span>сумма {id}</span>,
  note: <span>подпись {id}</span>,
  sub: `товар ${id}`,
  body: <a href={`/x/${id}`}>ссылка {id}</a>,
  ...over,
});

describe("CardStack", () => {
  it("последняя раскрыта; нажатие раскрывает другую, остальные сворачиваются", async () => {
    const user = userEvent.setup();
    render(<CardStack label="Список" cards={[card("a"), card("b"), card("c")]} />);
    const [a, b, c] = screen.getAllByRole("button") as [HTMLElement, HTMLElement, HTMLElement];
    expect([a, b, c].map((x) => x.getAttribute("aria-expanded"))).toEqual([
      "false",
      "false",
      "true",
    ]);
    // У раскрытой шапка без суммы (сумма — крупно в теле), у свёрнутой — сумма и подпись.
    expect(c).not.toHaveTextContent("сумма c");
    expect(a).toHaveTextContent("сумма a");
    expect(a).toHaveTextContent("подпись a");
    const body = (el: HTMLElement) =>
      document.getElementById(el.getAttribute("aria-controls") ?? "") as HTMLElement;
    expect(body(a).querySelector("[inert]")).not.toBeNull();
    expect(body(c).querySelector("[inert]")).toBeNull();
    await user.click(b);
    expect(b).toHaveAttribute("aria-expanded", "true");
    expect(c).toHaveAttribute("aria-expanded", "false");
    expect(body(b).querySelector("[inert]")).toBeNull();
    expect(body(c).querySelector("[inert]")).not.toBeNull();
  });

  it("тон — data-tone карточки; длинное имя переносится, а не обрезается", () => {
    const long = "Магомед-Башир Абубакарович Мальсагов-Евлоев";
    render(<CardStack label="Список" cards={[card("a", { tone: "pending", title: long })]} />);
    const li = screen.getByRole("listitem");
    expect(li).toHaveAttribute("data-tone", "pending");
    expect(li).toHaveClass("stack-card");
    const name = screen.getByText(long);
    expect(name).toHaveClass("wrap-break-word");
    expect(name).not.toHaveClass("truncate");
  });
});

describe("CardStack: разбор «Сейфа» 5б", () => {
  it('open="none" — все свёрнуты, пока не нажали', async () => {
    const user = userEvent.setup();
    render(<CardStack label="Список" open="none" cards={[card("a"), card("b")]} />);
    const [a, b] = screen.getAllByRole("button") as [HTMLElement, HTMLElement];
    expect([a, b].map((x) => x.getAttribute("aria-expanded"))).toEqual(["false", "false"]);
    await user.click(a);
    expect(a).toHaveAttribute("aria-expanded", "true");
  });

  it("у раскрытой с nameLink имя — ссылка в карточку покупателя", () => {
    const nameLink = (id: string) => (name: ReactNode, className: string) => (
      <a href={`/clients/${id}`} className={className}>
        {name}
      </a>
    );
    render(
      <CardStack
        label="Список"
        cards={[card("a", { nameLink: nameLink("p-a") }), card("b", { nameLink: nameLink("p-b") })]}
      />,
    );
    expect(screen.getByRole("link", { name: "Имя b" })).toHaveAttribute("href", "/clients/p-b");
    // У свёрнутой имя — часть кнопки-шапки, не ссылка.
    expect(screen.queryByRole("link", { name: "Имя a" })).toBeNull();
    expect(screen.getByRole("button", { name: /Имя a/ })).toHaveAttribute("aria-expanded", "false");
  });
});

describe("hueOf — цвет карточки «в графике»", () => {
  it("по разделу товара; без раздела — по номеру договора, одинаково для одного номера", () => {
    expect(hueOf("phones", "А-1")).toBe("blue");
    expect(hueOf("furniture", "А-1")).toBe("green");
    expect(hueOf("appliances", "А-1")).toBe("violet");
    const byNumber = hueOf(null, "А-000123");
    expect(["blue", "green", "violet"]).toContain(byNumber);
    expect(hueOf("неизвестный", "А-000123")).toBe(byNumber);
  });
});
