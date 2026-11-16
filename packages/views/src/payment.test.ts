// Принятый платёж строкой (покупатель, приложение магазина, кабинет): что
// показать — вид взноса, способ, статус и почему отменён — решает paymentView.
import { describe, expect, it } from "vitest";
import { paymentView } from "./payment";

const cash = { kind: "regular", method: "cash", status: "confirmed" } as const;

describe("paymentView", () => {
  it("обычный принятый платёж: способ словом, «Принят», без пометки", () => {
    expect(paymentView(cash, "store")).toEqual({
      down: false,
      downKind: false,
      confirmed: true,
      struck: false,
      method: "Наличные",
      channel: "Наличные",
      status: "Принят",
      note: null,
    });
    expect(paymentView(cash, "buyer").status).toBe("Принято");
  });

  it("принятый первый взнос — своим видом; способ — «Первый взнос», канал — как внесён", () => {
    const v = paymentView({ ...cash, kind: "down_payment", method: "terminal" }, "buyer");
    expect(v).toMatchObject({
      down: true,
      downKind: true,
      method: "Первый взнос",
      channel: "Терминал",
    });
  });

  it("сторно взноса — не «своим видом», но всё ещё взнос", () => {
    const v = paymentView({ ...cash, kind: "down_payment", status: "reversed" }, "store");
    expect(v).toMatchObject({ down: false, downKind: true, confirmed: false, struck: true });
  });

  it("отмена: покупателю — «Отменён магазином: …», магазину — «Отменён: …» (5в), «Другое» — своими словами", () => {
    const reversed = { ...cash, status: "reversed", reversalCode: "duplicate" } as const;
    expect(paymentView(reversed, "buyer")).toMatchObject({
      status: "Отменён",
      note: "Отменён магазином: Принят дважды",
    });
    expect(paymentView(reversed, "store")).toMatchObject({
      status: "Отменён",
      note: "Отменён: Принят дважды",
    });
    const other = { ...reversed, reversalCode: "other", reversalReason: "ошибся кассир" } as const;
    expect(paymentView(other, "store").note).toBe("Отменён: ошибся кассир");
    expect(paymentView(other, "buyer").note).toBe("Отменён магазином: Другое");
  });

  it("неизвестный способ: магазину — как пришёл, покупателю — пусто", () => {
    const odd = { ...cash, method: "barter" };
    expect(paymentView(odd, "store")).toMatchObject({ method: "barter", channel: "barter" });
    expect(paymentView(odd, "buyer")).toMatchObject({ method: "", channel: "barter" });
  });
});
