// «Клиенты» (E1.3): номер → не найден → форма → карточка; человек платформы
// добавляется только по паспорту и фамилии; паспорт маской, целиком — по
// кнопке; кассир смотрит, но не добавляет и не открывает паспорт.
import * as api from "@rasrochka/api-client";
import { t } from "@rasrochka/texts";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { MARK_A, meResponse, SHOP_ID, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkFail, sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const SLOW = { timeout: 3000 };
const PERSON = "0190a000-0000-7000-8000-0000000000d1";
const CARD = {
  id: PERSON,
  lastName: "Котиев",
  firstName: "Ислам",
  middleName: null,
  phone: "+79381234567",
  passportMasked: "•••• ••0042",
  createdAt: "2026-11-04T10:00:00.000Z",
  mark: MARK_A,
  birthDate: "1990-05-01",
  address: "Магас, ул. Выдуманная, 1",
  note: null,
  createdHere: true,
  history: [],
  debt: {
    remainingKop: 5_041_400,
    overdueKop: 1_500_000,
    overdueDays: 40,
    activeContracts: 1,
    next: { date: "2026-11-30", amountKop: 900_000 },
  },
};

beforeEach(() => {
  session.signIn(TOKENS);
  // Договоров нет — «Покупатели» без стопок, прежним списком (этап 5 «Сейфа»).
  vi.mocked(api.listContracts).mockReturnValue(sdkOk({ items: [], total: 0, pageSize: 50 }));
});

describe("покупатели", () => {
  it("владелец: номер → не найден → форма → карточка; паспорт целиком — по кнопке", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.listClients).mockReturnValue(sdkOk({ items: [], total: 0, pageSize: 50 }));
    vi.mocked(api.lookupPerson).mockReturnValue(
      sdkOk({ found: false, person: null, leftToday: 49 }),
    );
    vi.mocked(api.createClient).mockReturnValue(sdkOk({ client: CARD }, 201));
    vi.mocked(api.getClient).mockReturnValue(sdkOk(CARD));
    vi.mocked(api.revealClientPassport).mockReturnValue(
      sdkOk({
        series: "0000",
        number: "100042",
        issuedBy: null,
        issuedAt: null,
        divisionCode: null,
      }),
    );

    const { user } = renderApp("/clients");
    expect(await screen.findByText("Покупателей пока нет", undefined, SLOW)).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Добавить покупателя" }));
    await user.type(
      await screen.findByLabelText("Телефон покупателя", undefined, SLOW),
      "9381234567",
    );
    await user.click(screen.getByRole("button", { name: "Найти" }));
    expect(api.lookupPerson).toHaveBeenCalledWith(
      expect.objectContaining({ body: { phone: "+79381234567" } }),
    );
    await user.type(await screen.findByLabelText("Фамилия", undefined, SLOW), "Котиев");
    await user.type(screen.getByLabelText("Имя"), "Ислам");
    await user.type(screen.getByLabelText("Серия"), "0000");
    await user.type(screen.getByLabelText("Номер"), "100042");
    await user.click(screen.getByRole("button", { name: "Сохранить покупателя" }));
    expect(api.createClient).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          lastName: "Котиев",
          firstName: "Ислам",
          phone: "+79381234567",
          passport: expect.objectContaining({ series: "0000", number: "100042" }),
        }),
      }),
    );
    expect(
      await screen.findByRole("heading", { level: 1, name: "Котиев Ислам" }, SLOW),
    ).toBeInTheDocument();
    expect(screen.getByText("•••• ••0042")).toBeInTheDocument();
    expect(screen.queryByText("0000 100042")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Показать паспорт" }));
    expect(await screen.findByText("0000 100042")).toBeInTheDocument();
    expect(screen.getByText("Просмотр записан в журнал аудита.")).toBeInTheDocument();
  });

  it("человек платформы: «Мурад А.» → фамилия и паспорт → «Добавить»; не совпало — текст сервера", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    vi.mocked(api.lookupPerson).mockReturnValue(
      sdkOk({
        found: true,
        person: { id: null, displayName: "Ислам К.", isClient: false },
        leftToday: 40,
      }),
    );
    vi.mocked(api.linkClient)
      .mockReturnValueOnce(
        sdkFail(
          404,
          "client.link_mismatch",
          "Паспорт не совпал с данными на платформе. Проверьте серию и номер",
        ),
      )
      .mockReturnValueOnce(sdkOk({ client: { ...CARD, createdHere: false, address: null } }));
    vi.mocked(api.getClient).mockReturnValue(sdkOk({ ...CARD, createdHere: false, address: null }));

    const { user } = renderApp("/clients/new");
    await user.type(
      await screen.findByLabelText("Телефон покупателя", undefined, SLOW),
      "9381234567",
    );
    await user.click(screen.getByRole("button", { name: "Найти" }));
    expect(
      await screen.findByText("Ислам К. уже есть на платформе", undefined, SLOW),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText("Фамилия по паспорту"), "Котиев");
    await user.type(screen.getByLabelText("Серия"), "0000");
    await user.type(screen.getByLabelText("Номер"), "999999");
    await user.click(screen.getByRole("button", { name: "Добавить" }));
    expect(await screen.findByText(/Паспорт не совпал/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Добавить" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Котиев Ислам" }, SLOW),
    ).toBeInTheDocument();
    expect(api.linkClient).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: {
          phone: "+79381234567",
          lastName: "Котиев",
          passport: { series: "0000", number: "999999" },
        },
      }),
    );
    // Паспорт вписал другой магазин — кнопки нет, есть объяснение.
    expect(screen.queryByRole("button", { name: "Показать паспорт" })).not.toBeInTheDocument();
    expect(
      screen.getByText("Паспорт вписал другой магазин — целиком его видит только он"),
    ).toBeInTheDocument();
  });

  it("предел поиска — свой (М-5): работающий магазин — один, на проверке — другой, не оба", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    const first = renderApp("/clients/new");
    expect(await screen.findByText(t.clients.find.limitHint(false))).toBeInTheDocument();
    expect(screen.queryByText(t.clients.find.limitHint(true))).toBeNull();
    first.unmount();
    vi.mocked(api.getMe).mockReturnValue(
      sdkOk(
        meResponse({
          orgs: [{ id: SHOP_ID, name: "Электроника Назрань", role: "owner", status: "pending" }],
        }),
      ),
    );
    renderApp("/clients/new");
    expect(await screen.findByText(t.clients.find.limitHint(true))).toBeInTheDocument();
  });

  it("кассир: список и карточка есть, «Добавить», паспорт и заметка — нет", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    vi.mocked(api.listClients).mockReturnValue(sdkOk({ items: [CARD], total: 1, pageSize: 50 }));
    vi.mocked(api.getClient).mockReturnValue(sdkOk({ ...CARD, note: "платит по пятницам" }));
    const { user } = renderApp("/clients");
    // В строке — долг (цикл 12, А-3): просрочка пилюлей и остаток; хвоста паспорта нет.
    const row = (await screen.findByRole("link", { name: /Котиев Ислам/ }, SLOW)).closest("li");
    expect(row).toHaveTextContent(/Просрочка 15\s000\s₽/);
    expect(row).toHaveTextContent(/осталось 50\s414\s₽/);
    expect(row).not.toHaveTextContent("0042");
    await user.click(screen.getByRole("link", { name: /Котиев Ислам/ }));
    expect(await screen.findByText("платит по пятницам", undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Показать паспорт" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Сохранить заметку" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Добавить покупателя" })).not.toBeInTheDocument();
  });
});
