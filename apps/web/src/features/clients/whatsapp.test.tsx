// WhatsApp рядом со «Позвонить» (D-101): кнопка есть, только если номер
// указан; номер клиента — в форме и в «Подробнее»; номер магазина — в меню
// у имени, только владельцу.
import * as api from "@rasrochka/api-client";
import { t } from "@rasrochka/texts";
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { MARK_A, meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const SLOW = { timeout: 3000 };
const PERSON = "0190a000-0000-7000-8000-0000000000d1";
const CARD = {
  id: PERSON,
  lastName: "Котиев",
  firstName: "Ислам",
  middleName: null,
  phone: "+79381234567",
  whatsapp: null as string | null,
  passportMasked: null,
  createdAt: "2026-11-04T10:00:00.000Z",
  mark: MARK_A,
  birthDate: null,
  address: null,
  note: "платит по пятницам",
  createdHere: true,
  history: [],
  debt: { remainingKop: 0, overdueKop: 0, overdueDays: 0, activeContracts: 0, next: null },
};
const WA_LABEL = t.today.whatsappLabel("Котиев Ислам");

beforeEach(() => {
  session.signIn(TOKENS);
  vi.mocked(api.listContracts).mockReturnValue(sdkOk({ items: [], total: 0, pageSize: 50 }));
});

describe("WhatsApp покупателя", () => {
  it("номер есть — ссылка wa.me в новой вкладке рядом со звонком; нет — кнопки нет", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "cashier" })));
    vi.mocked(api.getClient).mockReturnValue(sdkOk({ ...CARD, whatsapp: "+79387654321" }));
    const first = renderApp(`/clients/${PERSON}`);
    const link = await screen.findByRole("link", { name: WA_LABEL }, SLOW);
    expect(link).toHaveAttribute("href", "https://wa.me/79387654321");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
    // Кассир номер не меняет — поля нет.
    expect(screen.queryByRole("button", { name: t.clients.card.whatsappSave })).toBeNull();
    first.unmount();

    vi.mocked(api.getClient).mockReturnValue(sdkOk(CARD));
    renderApp(`/clients/${PERSON}`);
    expect(
      await screen.findByRole("link", { name: /Позвонить: Котиев Ислам/ }, SLOW),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: WA_LABEL })).toBeNull();
  });

  it("владелец вписывает номер в «Подробнее»: «Тот же номер» и «Сохранить»", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getClient).mockReturnValue(sdkOk(CARD));
    vi.mocked(api.setClientWhatsapp).mockReturnValue(sdkOk({ ...CARD, whatsapp: "+79381234567" }));
    const { user } = renderApp(`/clients/${PERSON}`);
    await user.click(await screen.findByRole("button", { name: t.clients.form.samePhone }, SLOW));
    await user.click(screen.getByRole("button", { name: t.clients.card.whatsappSave }));
    expect(api.setClientWhatsapp).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { personId: PERSON },
        body: { whatsapp: "+79381234567" },
      }),
    );
    expect(await screen.findByRole("link", { name: WA_LABEL })).toHaveAttribute(
      "href",
      "https://wa.me/79381234567",
    );
  });

  it("новый покупатель: WhatsApp необязателен; «Тот же номер» — в тело запроса", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.lookupPerson).mockReturnValue(
      sdkOk({ found: false, person: null, leftToday: 49 }),
    );
    vi.mocked(api.createClient).mockReturnValue(sdkOk({ client: CARD }, 201));
    vi.mocked(api.getClient).mockReturnValue(sdkOk(CARD));
    const { user } = renderApp("/clients/new");
    await user.type(
      await screen.findByLabelText("Телефон покупателя", undefined, SLOW),
      "9381234567",
    );
    await user.click(screen.getByRole("button", { name: "Найти" }));
    await user.type(await screen.findByLabelText("Фамилия", undefined, SLOW), "Котиев");
    await user.type(screen.getByLabelText("Имя"), "Ислам");
    await user.click(screen.getByRole("button", { name: t.clients.form.samePhone }));
    await user.click(screen.getByRole("button", { name: "Сохранить покупателя" }));
    expect(api.createClient).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ phone: "+79381234567", whatsapp: "+79381234567" }),
      }),
    );
  });
});

describe("WhatsApp магазина", () => {
  it("владелец: пункт в меню у имени → лист с номером → сохранить", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getClient).mockReturnValue(sdkOk(CARD));
    const cities = [
      { id: 1, name: "Назрань" },
      { id: 2, name: "Магас" },
    ];
    vi.mocked(api.getOrgContacts).mockReturnValue(
      sdkOk({ phone: null, whatsapp: null, cityId: null, cities }),
    );
    vi.mocked(api.setOrgCity).mockReturnValue(
      sdkOk({ phone: null, whatsapp: null, cityId: 2, cities }),
    );
    vi.mocked(api.setOrgWhatsapp).mockReturnValue(
      sdkOk({ phone: null, whatsapp: "+79280001122", cityId: 2, cities }),
    );
    const { user } = renderApp(`/clients/${PERSON}`);
    await user.click(await screen.findByRole("button", { name: t.shell.userMenu }, SLOW));
    await user.click(await screen.findByRole("menuitem", { name: t.org.whatsapp.menu }));
    const sheet = await screen.findByRole("dialog", { name: t.org.whatsapp.menu });
    await user.type(await within(sheet).findByLabelText(t.org.whatsapp.label), "9280001122");
    // Город магазина (D-125) — в том же листе.
    await user.selectOptions(within(sheet).getByLabelText(t.org.whatsapp.city), "Магас");
    await user.click(within(sheet).getByRole("button", { name: t.common.save }));
    expect(api.setOrgCity).toHaveBeenCalledWith(expect.objectContaining({ body: { cityId: 2 } }));
    expect(api.setOrgWhatsapp).toHaveBeenCalledWith(
      expect.objectContaining({ body: { whatsapp: "+79280001122" } }),
    );
  });

  it("продавцу пункта нет", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    vi.mocked(api.getClient).mockReturnValue(sdkOk(CARD));
    const { user } = renderApp(`/clients/${PERSON}`);
    await user.click(await screen.findByRole("button", { name: t.shell.userMenu }, SLOW));
    expect(await screen.findByRole("menuitem", { name: t.common.logout })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: t.org.whatsapp.menu })).toBeNull();
  });
});
