// Журнал уведомлений админки (E1.7, D-134): строки — код, канал, итог,
// магазин, без текста и номера; фильтр канала уходит в запрос; праздники —
// добавить и убрать может superadmin/moderator, support только смотрит.
// SMS-напоминания магазина — пункт меню у имени только владельцу.
import * as api from "@rasrochka/api-client";
import { t } from "@rasrochka/texts";
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { meResponse, SHOP_ID, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const SLOW = { timeout: 3000 };
const N = t.admin.notifications;
const H = t.admin.holidays;

const row = (over: Record<string, unknown> = {}) => ({
  id: "0190a000-0000-7000-8000-0000000000f1",
  at: "2026-11-14T07:00:00.000Z",
  scheduledFor: "2026-11-14T07:00:00.000Z",
  sentAt: "2026-11-14T07:00:05.000Z",
  code: "payment.due_today",
  channel: "sms",
  status: "sent",
  error: null,
  attempts: 1,
  org: { id: SHOP_ID, name: "Электроника Назрань" },
  ...over,
});

beforeEach(() => {
  session.signIn(TOKENS);
  vi.mocked(api.adminNotifications).mockReturnValue(
    sdkOk({
      items: [
        row(),
        row({
          id: "0190a000-0000-7000-8000-0000000000f2",
          code: "guarantor.overdue",
          channel: "push",
          status: "cancelled",
          error: "no_device",
          sentAt: null,
        }),
      ],
      nextBefore: null,
    }),
  );
  vi.mocked(api.adminHolidays).mockReturnValue(
    sdkOk({ items: [{ day: "2027-03-09", name: "Ураза-байрам" }] }),
  );
  vi.mocked(api.adminSmsUsage).mockReturnValue(
    sdkOk({
      month: "2026-11",
      total: 12,
      items: [{ org: { id: SHOP_ID, name: "Электроника Назрань" }, sent: 12, failed: 1 }],
    }),
  );
});

describe("журнал отправок", () => {
  it("код и итог словами, магазин ссылкой; фильтр канала — в запрос", async () => {
    vi.mocked(api.getMe).mockReturnValue(
      sdkOk(meResponse({ role: null, platformRole: "support" })),
    );
    const { user } = renderApp("/admin/notifications");
    expect(
      await screen.findByText(
        (_, el) =>
          el?.textContent?.startsWith("День платежа · SMS") === true && el.tagName === "SPAN",
        undefined,
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Снято — нет телефона с приложением/)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Электроника Назрань" }).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("radio", { name: "SMS" }));
    expect(api.adminNotifications).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: { channel: "sms" } }),
    );

    await user.click(screen.getByRole("radio", { name: N.tabs.sms }));
    expect(await screen.findByText(N.smsTotal(12))).toBeInTheDocument();
    expect(screen.getByText(/не ушло 1/)).toBeInTheDocument();
  });

  it("праздники: support только смотрит; superadmin добавляет и убирает", async () => {
    vi.mocked(api.getMe).mockReturnValue(
      sdkOk(meResponse({ role: null, platformRole: "support" })),
    );
    const first = renderApp("/admin/notifications");
    await first.user.click(await screen.findByRole("radio", { name: N.tabs.holidays }, SLOW));
    expect(await screen.findByText("Ураза-байрам")).toBeInTheDocument();
    expect(screen.getByText(H.readOnly)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: H.add })).toBeNull();
    first.unmount();

    vi.mocked(api.getMe).mockReturnValue(
      sdkOk(meResponse({ role: null, platformRole: "superadmin" })),
    );
    vi.mocked(api.adminRemoveHoliday).mockReturnValue(sdkOk({ items: [] }));
    vi.mocked(api.adminAddHoliday).mockReturnValue(
      sdkOk({ items: [{ day: "2027-03-09", name: "Ураза-байрам" }] }),
    );
    const { user } = renderApp("/admin/notifications");
    await user.click(await screen.findByRole("radio", { name: N.tabs.holidays }, SLOW));
    await user.click(await screen.findByRole("button", { name: /Убрать праздник «Ураза-байрам»/ }));
    expect(api.adminRemoveHoliday).toHaveBeenCalledWith(
      expect.objectContaining({ path: { day: "2027-03-09" } }),
    );
    expect(await screen.findByText(H.emptyTitle)).toBeInTheDocument();
  });
});

describe("SMS-напоминания магазина", () => {
  it("владелец: пункт в меню у имени → выключить; счётчик за месяц", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getOrgReminderSms).mockReturnValue(
      sdkOk({ enabled: true, byDefault: true, smsThisMonth: 7 }),
    );
    vi.mocked(api.setOrgReminderSms).mockReturnValue(
      sdkOk({ enabled: false, byDefault: false, smsThisMonth: 7 }),
    );
    const { user } = renderApp("/admin/notifications");
    await user.click(await screen.findByRole("button", { name: t.shell.userMenu }, SLOW));
    await user.click(await screen.findByRole("menuitem", { name: t.org.reminderSms.menu }));
    const sheet = await screen.findByRole("dialog", { name: t.org.reminderSms.menu });
    expect(await within(sheet).findByText(t.org.reminderSms.month(7))).toBeInTheDocument();
    expect(within(sheet).getByText(t.org.reminderSms.byDefault)).toBeInTheDocument();
    await user.click(within(sheet).getByRole("radio", { name: t.org.reminderSms.offOption }));
    expect(api.setOrgReminderSms).toHaveBeenCalledWith(
      expect.objectContaining({ body: { enabled: false } }),
    );
    expect(await within(sheet).findByText(t.org.reminderSms.off)).toBeInTheDocument();
  });

  it("продавцу пункта нет", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    const { user } = renderApp("/admin/notifications");
    await user.click(await screen.findByRole("button", { name: t.shell.userMenu }, SLOW));
    expect(await screen.findByRole("menuitem", { name: t.common.logout })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: t.org.reminderSms.menu })).toBeNull();
  });
});
