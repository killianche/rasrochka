// Связаться: звонок и WhatsApp одной парой кнопок — у покупателя (магазин в
// договоре, товар, заявки) и у магазина (шапка клиента). Порядок и тона — по
// месту, нажатие открывает телефон или WhatsApp.
import { fireEvent, within } from "@testing-library/react";
import { Linking } from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithTheme } from "../testing/renderWithTheme";
import { ContactButtons } from "./ContactButtons";

afterEach(() => vi.restoreAllMocks());

describe("ContactButtons", () => {
  it("звонок, потом WhatsApp; нажатие открывает tel: и wa.me", () => {
    const open = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const r = renderWithTheme(
      <ContactButtons
        phone="+79280000001"
        whatsapp="+79280000002"
        callLabel="Позвонить в магазин"
        whatsappLabel="Написать в WhatsApp"
      />,
    );
    const buttons = r.getAllByRole("button").map((b) => b.getAttribute("aria-label"));
    expect(buttons).toEqual(["Позвонить в магазин", "Написать в WhatsApp"]);
    fireEvent.click(r.getByRole("button", { name: "Позвонить в магазин" }));
    fireEvent.click(r.getByRole("button", { name: "Написать в WhatsApp" }));
    expect(open.mock.calls.map((c) => c[0])).toEqual([
      "tel:+79280000001",
      "https://wa.me/79280000002",
    ]);
  });

  it("whatsapp-first: WhatsApp первым; нет номера — нет кнопки", () => {
    const r = renderWithTheme(
      <ContactButtons
        order="whatsapp-first"
        phone="+79280000001"
        whatsapp="+79280000002"
        callLabel="Позвонить"
        whatsappLabel="WhatsApp"
      />,
    );
    expect(r.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "WhatsApp",
      "Позвонить",
    ]);
    r.unmount();
    const none = renderWithTheme(
      <ContactButtons
        phone={null}
        whatsapp="+79280000002"
        callLabel="Позвонить"
        whatsappLabel="WhatsApp"
      />,
    );
    expect(within(none.container).getAllByRole("button")).toHaveLength(1);
  });
});
