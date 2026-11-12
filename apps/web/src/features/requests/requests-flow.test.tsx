// «Заявки» кабинета (D-105, D-107): входящие с витрины — товар, покупатель,
// телефон (tel: и WhatsApp), срок и взнос, комментарий; «Обработана» и снять
// отметку; «отменена покупателем»; фильтр «Необработанные / Все»; счётчик у
// пункта меню; наблюдатель видит, но не отмечает.
import * as api from "@rasrochka/api-client";
import { t } from "@rasrochka/texts";
import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const R = t.requests.cabinet;

const row = (over: object = {}) => ({
  id: "0190a000-0000-7000-8000-0000000000r1",
  productId: "0190a000-0000-7000-8000-0000000000p1",
  title: "Холодильник LG GA-B509",
  priceKop: 6_299_000,
  phone: "+79281112233",
  termMonths: 12,
  downKind: "part",
  downKop: 1_000_000,
  comment: "После 18:00",
  createdAt: "2026-11-12T10:00:00.000Z",
  cancelledAt: null,
  buyerName: null,
  handledAt: null,
  ...over,
});

const list = () => ({
  items: [
    row(),
    row({
      id: "0190a000-0000-7000-8000-0000000000r2",
      title: "Диван «Мадрид»",
      buyerName: "Мадина Ахильгова",
      downKind: "none",
      downKop: null,
      comment: null,
      cancelledAt: "2026-11-12T11:00:00.000Z",
    }),
  ],
  unhandled: 1,
  nextCursor: null,
});

beforeEach(() => {
  session.signIn(TOKENS);
  vi.mocked(api.listOrgProductRequests).mockReturnValue(sdkOk(list()));
  vi.mocked(api.getOrgProductRequestsSummary).mockReturnValue(sdkOk({ unhandled: 1 }));
});

describe("«Заявки» магазина", () => {
  it("«Показать ещё» — следующая страница по курсору сервера", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    vi.mocked(api.listOrgProductRequests)
      .mockReturnValueOnce(sdkOk({ ...list(), items: [row()], nextCursor: "c2" }))
      .mockReturnValueOnce(
        sdkOk({ ...list(), items: [row({ id: "r3", title: "Пылесос Dyson" })], nextCursor: null }),
      );
    const { user } = renderApp("/requests");
    await user.click(await screen.findByRole("button", { name: R.more }, { timeout: 5000 }));
    expect(await screen.findByText("Пылесос Dyson")).toBeInTheDocument();
    expect(api.listOrgProductRequests).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: { filter: "new", cursor: "c2" } }),
    );
    expect(screen.getByText("Холодильник LG GA-B509")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: R.more })).toBeNull();
  });

  it("строки: товар, покупатель и телефон, срок и взнос, комментарий; звонок и WhatsApp; отменённая — пометка", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    renderApp("/requests");
    const fridge = (
      await screen.findByText("Холодильник LG GA-B509", {}, { timeout: 5000 })
    ).closest("li") as HTMLElement;
    expect(api.listOrgProductRequests).toHaveBeenCalledWith(
      expect.objectContaining({ query: { filter: "new" } }),
    );
    expect(within(fridge).getByText(`${R.noName} · +7 (928) 111-22-33`)).toBeInTheDocument();
    expect(
      within(fridge).getByText(t.requests.wish.join("12 мес", "внесу 10 000 ₽")),
    ).toBeInTheDocument();
    expect(within(fridge).getByText("«После 18:00»")).toBeInTheDocument();
    expect(
      within(fridge).getByRole("link", { name: R.call("+7 (928) 111-22-33") }),
    ).toHaveAttribute("href", "tel:+79281112233");
    expect(
      within(fridge).getByRole("link", { name: R.whatsappLabel("+7 (928) 111-22-33") }),
    ).toHaveAttribute("href", "https://wa.me/79281112233");

    const sofa = screen.getByText("Диван «Мадрид»").closest("li") as HTMLElement;
    expect(within(sofa).getByText(R.cancelled)).toBeInTheDocument();
    expect(within(sofa).getByText(/Мадина Ахильгова/)).toBeInTheDocument();
    // Отменённую не отмечают и не звонят.
    expect(within(sofa).queryByRole("button", { name: /Отметить/ })).toBeNull();
    expect(within(sofa).queryByRole("link")).toBeNull();

    // Счётчик у пункта меню.
    expect((await screen.findAllByTestId("requests-badge"))[0]).toHaveTextContent("1");
  });

  it("«Обработана» → запрос с отметкой; снять отметку; фильтр «Все»", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    vi.mocked(api.setOrgProductRequestHandled).mockReturnValue(
      sdkOk(row({ handledAt: "2026-11-12T12:00:00.000Z" })),
    );
    const { user } = renderApp("/requests");
    await user.click(
      await screen.findByRole(
        "button",
        { name: R.handleLabel("Холодильник LG GA-B509") },
        { timeout: 5000 },
      ),
    );
    expect(api.setOrgProductRequestHandled).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: "0190a000-0000-7000-8000-0000000000r1" },
        body: { handled: true },
      }),
    );
    // После отметки список перечитан; сервер отдаёт уже обработанную.
    vi.mocked(api.listOrgProductRequests).mockReturnValue(
      sdkOk({
        items: [row({ handledAt: "2026-11-12T12:00:00.000Z" })],
        unhandled: 0,
        nextCursor: null,
      }),
    );
    await user.click(screen.getByRole("radio", { name: R.filterAll }));
    await waitFor(() =>
      expect(api.listOrgProductRequests).toHaveBeenCalledWith(
        expect.objectContaining({ query: { filter: "all" } }),
      ),
    );
    await user.click(
      await screen.findByRole("button", { name: R.unhandleLabel("Холодильник LG GA-B509") }),
    );
    expect(api.setOrgProductRequestHandled).toHaveBeenLastCalledWith(
      expect.objectContaining({ body: { handled: false } }),
    );
  });

  it("наблюдатель видит заявки, но без «Обработана»; новых нет — пустое состояние", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "viewer" })));
    vi.mocked(api.listOrgProductRequests).mockReturnValue(
      sdkOk({ items: [], unhandled: 0, nextCursor: null }),
    );
    vi.mocked(api.getOrgProductRequestsSummary).mockReturnValue(sdkOk({ unhandled: 0 }));
    renderApp("/requests");
    expect(await screen.findByText(R.emptyNewTitle, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByTestId("requests-badge")).toBeNull();
  });

  it("наблюдатель: строка без кнопки отметки", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "viewer" })));
    renderApp("/requests");
    await screen.findByText("Холодильник LG GA-B509", {}, { timeout: 5000 });
    expect(screen.queryByRole("button", { name: /Отметить/ })).toBeNull();
  });
});
