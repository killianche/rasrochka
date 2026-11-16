// «Заявки» кабинета (D-105, D-122, D-124): входящие с витрины — товар,
// покупатель, телефон (tel: и WhatsApp), статус, срок и взнос, комментарий;
// следующий шаг статуса кнопкой, остальное и «Оформить договор» — в «⋯»; отказ
// с причиной по желанию; «отменена покупателем»; фильтр «Новые / Все»;
// счётчик у пункта меню и плашка о новой заявке; наблюдатель статус не меняет.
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
  clientPersonId: null,
  status: "new",
  statusAt: null,
  declineReason: null,
  cancelReason: null,
  ...over,
});

const list = () => ({
  items: [
    row(),
    row({
      id: "0190a000-0000-7000-8000-0000000000r2",
      title: "Диван «Мадрид»",
      buyerName: "Мадина Ахильгова",
      clientPersonId: "0190a000-0000-7000-8000-0000000000c1",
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

  it("заявка, которую перевели из «новых», пока листали, — одной строкой", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    vi.mocked(api.listOrgProductRequests)
      .mockReturnValueOnce(sdkOk({ ...list(), items: [row()], nextCursor: "c2" }))
      .mockReturnValueOnce(
        sdkOk({ ...list(), items: [row({ status: "contacted" })], nextCursor: null }),
      );
    const { user } = renderApp("/requests");
    await user.click(await screen.findByRole("button", { name: R.more }, { timeout: 5000 }));
    await waitFor(() => expect(api.listOrgProductRequests).toHaveBeenCalledTimes(2));
    expect(screen.getAllByText("Холодильник LG GA-B509")).toHaveLength(1);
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
    // Отменённую статусом не трогают и не звонят.
    expect(within(fridge).getByText(t.status.request.new)).toBeInTheDocument();
    expect(within(sofa).queryByRole("button", { name: /Связались/ })).toBeNull();
    expect(within(sofa).queryByRole("link")).toBeNull();

    // Счётчик у пункта меню.
    expect((await screen.findAllByTestId("requests-badge"))[0]).toHaveTextContent("1");
  });

  it("«Связались» кнопкой; «Оформили» — следующий шаг; фильтр «Все»", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    vi.mocked(api.setOrgProductRequestStatus).mockReturnValue(
      sdkOk(row({ status: "contacted", statusAt: "2026-11-12T12:00:00.000Z" })),
    );
    const { user } = renderApp("/requests");
    await user.click(
      await screen.findByRole(
        "button",
        { name: R.toLabel(R.to.contacted, "Холодильник LG GA-B509") },
        { timeout: 5000 },
      ),
    );
    expect(api.setOrgProductRequestStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: "0190a000-0000-7000-8000-0000000000r1" },
        body: { status: "contacted", reason: null },
      }),
    );
    // Список перечитан; сервер отдаёт «связались» — следующий шаг «Оформили».
    vi.mocked(api.listOrgProductRequests).mockReturnValue(
      sdkOk({
        items: [row({ status: "contacted", statusAt: "2026-11-12T12:00:00.000Z" })],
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
      await screen.findByRole("button", {
        name: R.toLabel(R.to.converted, "Холодильник LG GA-B509"),
      }),
    );
    expect(api.setOrgProductRequestStatus).toHaveBeenLastCalledWith(
      expect.objectContaining({ body: { status: "converted", reason: null } }),
    );
  });

  it("«Отказ» из «⋯» — лист с причиной по желанию; «Оформить договор» — мастер с покупателем и товаром", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.listOrgProductRequests).mockReturnValue(
      sdkOk({
        items: [row({ buyerName: "Мадина Ахильгова", clientPersonId: "p-1" })],
        unhandled: 1,
        nextCursor: null,
      }),
    );
    vi.mocked(api.setOrgProductRequestStatus).mockReturnValue(
      sdkOk(row({ status: "declined", declineReason: "Нет цвета" })),
    );
    const { user } = renderApp("/requests");
    await user.click(
      await screen.findByRole(
        "button",
        { name: R.menu("Холодильник LG GA-B509") },
        { timeout: 5000 },
      ),
    );
    const contract = await screen.findByRole("menuitem", {
      name: R.contractLabel("Холодильник LG GA-B509"),
    });
    const href = decodeURIComponent(contract.getAttribute("href") ?? "");
    expect(href).toContain("/contracts/new");
    expect(href).toContain("client=p-1");
    expect(href).toContain("0190a000-0000-7000-8000-0000000000p1");
    await user.click(screen.getByRole("menuitem", { name: R.to.declined }));
    const sheet = await screen.findByRole("dialog", { name: R.declineTitle });
    await user.type(within(sheet).getByRole("textbox"), "Нет цвета");
    await user.click(within(sheet).getByRole("button", { name: R.declineConfirm }));
    expect(api.setOrgProductRequestStatus).toHaveBeenCalledWith(
      expect.objectContaining({ body: { status: "declined", reason: "Нет цвета" } }),
    );
  });

  it("наблюдатель видит заявки, но статус не меняет; новых нет — пустое состояние", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "viewer" })));
    vi.mocked(api.listOrgProductRequests).mockReturnValue(
      sdkOk({ items: [], unhandled: 0, nextCursor: null }),
    );
    vi.mocked(api.getOrgProductRequestsSummary).mockReturnValue(sdkOk({ unhandled: 0 }));
    renderApp("/requests");
    expect(await screen.findByText(R.emptyNewTitle, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByTestId("requests-badge")).toBeNull();
  });

  it("наблюдатель: строка без кнопок статуса", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "viewer" })));
    renderApp("/requests");
    await screen.findByText("Холодильник LG GA-B509", {}, { timeout: 5000 });
    expect(screen.queryByRole("button", { name: /Связались/ })).toBeNull();
  });

  it("пришла заявка, пока кабинет открыт на другом экране, — плашка «Новая заявка · Открыть»", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    vi.mocked(api.getOrgProductRequestsSummary)
      .mockReturnValueOnce(sdkOk({ unhandled: 1 }))
      .mockReturnValue(sdkOk({ unhandled: 2 }));
    const { user, queryClient } = renderApp("/clients");
    expect(
      (await screen.findAllByTestId("requests-badge", {}, { timeout: 5000 }))[0],
    ).toHaveTextContent("1");
    // Первый счётчик после входа — не новость.
    expect(screen.queryByTestId("new-request-notice")).toBeNull();
    await queryClient.invalidateQueries({ queryKey: ["requests"] });
    const notice = await screen.findByTestId("new-request-notice", {}, { timeout: 5000 });
    expect(notice).toHaveTextContent(R.notice(1));
    await user.click(within(notice).getByRole("link", { name: R.noticeOpen }));
    await waitFor(() => expect(screen.queryByTestId("new-request-notice")).toBeNull());
  }, 15_000);
});
