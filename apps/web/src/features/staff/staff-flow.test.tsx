// «Сотрудники» (E1.8): список, приглашение по номеру с ролью, смена роли,
// отключение с подтверждением; приглашённый видит «Вас пригласили» и принимает.
import * as api from "@rasrochka/api-client";
import { t } from "@rasrochka/texts";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { meResponse, SHOP_ID, TOKENS, USER_ID } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const CASHIER = "0190a000-0000-7000-8000-00000000c0c0";
const staff = () => ({
  members: [
    {
      userId: USER_ID,
      name: "Руслан К.",
      phoneMasked: "+7 (928) •••-••-01",
      role: "owner",
      status: "active",
      since: "2026-11-01T09:00:00.000Z",
      isMe: true,
    },
    {
      userId: CASHIER,
      name: "Тимур А.",
      phoneMasked: "+7 (938) •••-••-07",
      role: "cashier",
      status: "active",
      since: "2026-11-04T09:00:00.000Z",
      isMe: false,
    },
  ],
  invites: [
    {
      id: "0190a000-0000-7000-8000-00000000a001",
      phoneMasked: "+7 (999) •••-••-11",
      role: "manager",
      name: null,
      createdAt: "2026-11-05T09:00:00.000Z",
      expiresAt: "2026-11-08T09:00:00.000Z",
      invitedByName: "Руслан К.",
    },
  ],
});

beforeEach(() => {
  session.signIn(TOKENS);
  vi.mocked(api.listStaff).mockReturnValue(sdkOk(staff()));
});

describe("«Сотрудники» владельца", () => {
  it("список и ждущие ответа; роли с тем, что может каждая — по матрице прав", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    renderApp("/staff");
    // Ленивая страница под нагрузкой полного прогона грузится дольше секунды.
    const members = await screen.findByRole("region", { name: t.staff.members }, { timeout: 5000 });
    expect(within(members).getByText("Тимур А.")).toBeInTheDocument();
    expect(within(members).getByText(/\+7 \(938\) •••-••-07/)).toBeInTheDocument();
    const invites = screen.getByRole("region", { name: t.staff.invites });
    expect(within(invites).getByText(/Продавец · до 8 ноября/)).toBeInTheDocument();
    // Сотрудники уже есть — форма за одной кнопкой (цикл 13).
    expect(screen.queryByLabelText(t.staff.invite.phone)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: t.staff.invite.open }));
    // Кассир — «принимать деньги», без «оформлять договоры».
    const cashier = screen.getByRole("radio", { name: /Кассир/ });
    const label = cashier.closest("label")?.textContent ?? "";
    expect(label).toContain(t.domain.actionPhrase["payments.accept"]);
    expect(label).not.toContain(t.domain.actionPhrase["contracts.create"]);
  });

  it("пригласить по номеру кассиром → запрос с номером +7… и ролью; сообщение о сроке", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.inviteStaff).mockReturnValue(sdkOk({ id: "x", again: false }));
    const { user } = renderApp("/staff");
    await user.click(
      await screen.findByRole("button", { name: t.staff.invite.open }, { timeout: 5000 }),
    );
    await user.type(await screen.findByLabelText(t.staff.invite.phone), "89381112233");
    await user.click(screen.getByRole("radio", { name: /Кассир/ }));
    await user.click(screen.getByRole("button", { name: t.staff.invite.submit }));
    expect(api.inviteStaff).toHaveBeenCalledWith(
      expect.objectContaining({ body: { phone: "+79381112233", role: "cashier", name: null } }),
    );
    expect(
      await screen.findByText(/Приглашение отправлено на \+7 \(938\) •••-••-33/),
    ).toBeInTheDocument();
  });

  it("отключить доступ — только после подтверждения; смена роли — сразу", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.disableStaff).mockReturnValue(sdkOk({ ok: true }));
    vi.mocked(api.setStaffRole).mockReturnValue(sdkOk({ ok: true }));
    const { user } = renderApp("/staff");
    const role = await screen.findByLabelText("Роль: Тимур А.");
    await user.selectOptions(role, "viewer");
    expect(api.setStaffRole).toHaveBeenCalledWith(
      expect.objectContaining({ path: { userId: CASHIER }, body: { role: "viewer" } }),
    );
    await user.click(screen.getByRole("button", { name: t.staff.disable }));
    expect(api.disableStaff).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(t.staff.disableTitle("Тимур А."))).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: t.staff.disableConfirm }));
    expect(api.disableStaff).toHaveBeenCalledWith(
      expect.objectContaining({ path: { userId: CASHIER } }),
    );
    // У своей строки владельца нет «Отключить» и выбора роли.
    expect(screen.queryByLabelText("Роль: Руслан К.")).not.toBeInTheDocument();
  });

  it("продавец по адресу /staff — «Нет доступа»", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    renderApp("/staff");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Нет доступа" }),
    ).toBeInTheDocument();
    expect(api.listStaff).not.toHaveBeenCalled();
  });
});

describe("приглашённый", () => {
  it("«Вас пригласили в «…» кассиром» → «Принять» → сразу в этот магазин", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: null })));
    vi.mocked(api.listMyInvites).mockReturnValue(
      sdkOk({
        items: [
          {
            id: "0190a000-0000-7000-8000-00000000a002",
            orgId: SHOP_ID,
            orgName: "Электроника Назрань",
            role: "cashier",
            invitedByName: "Руслан К.",
            expiresAt: "2026-11-08T09:00:00.000Z",
          },
        ],
      }),
    );
    vi.mocked(api.acceptInvite).mockReturnValue(sdkOk({ orgId: SHOP_ID, already: false }));
    vi.mocked(api.switchOrg).mockReturnValue(
      sdkOk({
        accessToken: "access-2",
        accessExpiresAt: TOKENS.accessExpiresAt,
        org: { id: SHOP_ID, role: "cashier" },
      }),
    );
    const { user } = renderApp("/");
    expect(await screen.findByRole("heading", { name: t.staff.invited.title })).toBeInTheDocument();
    expect(
      screen.getByText(t.staff.invited.text("Электроника Назрань", "cashier", "Руслан К.")),
    ).toBeInTheDocument();
    // Магазинов у человека нет — «Позже» не предлагаем.
    expect(screen.queryByRole("button", { name: t.staff.invited.later })).not.toBeInTheDocument();
    await act(async () => {
      await user.click(screen.getByRole("button", { name: t.staff.invited.accept }));
    });
    expect(api.acceptInvite).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: "0190a000-0000-7000-8000-00000000a002" } }),
    );
    expect(api.switchOrg).toHaveBeenCalledWith(
      expect.objectContaining({ body: { orgId: SHOP_ID } }),
    );
  });
});
