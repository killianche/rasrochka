// «Метка клиента» (цикл 10; словами — с 10.11.2026): слово и ⊘ видны не только цветом, диктор слышит
// смысл и главную причину, по нажатию — пояснение с причиной «Не оформлять».
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ClientMark } from "./client-mark";

const B = {
  letter: "B" as const,
  reasons: ["Сейчас просрочка 15 дн.", "Вовремя 16 из 18 платежей"],
  stop: null,
};

describe("Метка покупателя", () => {
  it("словами, подпись для диктора — смысл и главная причина", () => {
    render(<ClientMark mark={B} />);
    const mark = screen.getByRole("button", {
      name: "Бывают опоздания. Сейчас просрочка 15 дн.",
    });
    expect(mark.textContent).toBe("Бывают опоздания");
  });

  it("«Не оформлять» — ⊘ рядом и в подписи; по нажатию — причина и кто отметил", async () => {
    const user = userEvent.setup();
    render(
      <ClientMark
        mark={{
          ...B,
          stop: {
            reason: "fraud",
            comment: "Чужой паспорт",
            setAt: "2026-11-03T10:00:00.000Z",
            setByName: "Ибрагим М.",
          },
        }}
      />,
    );
    const mark = screen.getByRole("button", { name: /Отметка магазина: не оформлять/ });
    await user.click(mark);
    expect(await screen.findByText("Не оформлять: Обман при оформлении")).toBeTruthy();
    expect(screen.getByText("Чужой паспорт")).toBeTruthy();
    expect(screen.getByText(/Отметил Ибрагим М\./)).toBeTruthy();
  });

  it("внутри другой кнопки — без своей кнопки, но с подписью", () => {
    render(<ClientMark mark={B} interactive={false} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("img", { name: /Бывают опоздания/ })).toBeTruthy();
  });
});
