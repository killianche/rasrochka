// Онлайн-оплата магазина (фаза 4, п. 1, D-135): пункт меню у имени только
// владельцу; подключение — shopId и ключ ЮKassa (ключ назад не показывается),
// адрес уведомлений, «Требуют внимания» — деньги пришли, а в график не легли.
import * as api from "@rasrochka/api-client";
import { t } from "@rasrochka/texts";
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const SLOW = { timeout: 3000 };
const S = t.onlinePay.settings;
const off = {
  enabled: false,
  provider: null,
  shopId: null,
  testMode: false,
  receipts: false,
  connectedAt: null,
  connectedByName: null,
  webhookUrl: "https://api.example/v1/webhooks/payments/yookassa",
  fakeAvailable: false,
  attempts: [],
};
const attempt = (over: Record<string, unknown> = {}) => ({
  id: "0190a000-0000-7000-8000-0000000000a1",
  contractId: "0190a000-0000-7000-8000-0000000000c1",
  amountKop: 710_000,
  status: "succeeded",
  confirmationUrl: null,
  paymentId: "0190a000-0000-7000-8000-0000000000b1",
  problem: null,
  number: "А-000012",
  createdAt: "2026-11-14T07:00:00.000Z",
  ...over,
});

beforeEach(() => {
  session.signIn(TOKENS);
});

async function openSheet() {
  const { user } = renderApp("/today");
  await user.click(await screen.findByRole("button", { name: t.shell.userMenu }, SLOW));
  await user.click(await screen.findByRole("menuitem", { name: S.menu }));
  return { user, sheet: await screen.findByRole("dialog", { name: S.title }) };
}

describe("Онлайн-оплата магазина", () => {
  it("владелец подключает ЮKassa: shopId и ключ уходят на сервер, ответ — адрес уведомлений", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getOrgOnlinePay).mockReturnValue(sdkOk(off));
    vi.mocked(api.setOrgOnlinePay).mockReturnValue(
      sdkOk({ ...off, enabled: true, provider: "yookassa", shopId: "123456", testMode: true }),
    );
    const { user, sheet } = await openSheet();
    expect(await within(sheet).findByText(S.off)).toBeInTheDocument();
    await user.type(within(sheet).getByLabelText(S.shopId), "123456");
    await user.type(within(sheet).getByLabelText(S.secret), "test_key");
    await user.click(within(sheet).getByRole("button", { name: S.connect }));
    expect(api.setOrgOnlinePay).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { provider: "yookassa", shopId: "123456", secret: "test_key" },
      }),
    );
    expect(await within(sheet).findByText(S.onTest)).toBeInTheDocument();
    expect(within(sheet).getByText(off.webhookUrl)).toBeInTheDocument();
    expect(within(sheet).queryByDisplayValue("test_key")).toBeNull();
  });

  it("«Требуют внимания» — оплата, которая не легла в график, с причиной", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.getOrgOnlinePay).mockReturnValue(
      sdkOk({
        ...off,
        enabled: true,
        provider: "fake",
        shopId: "demo",
        attempts: [
          attempt({ problem: "contract_closed", paymentId: null }),
          attempt({ id: "0190a000-0000-7000-8000-0000000000a2" }),
        ],
      }),
    );
    const { sheet } = await openSheet();
    expect(await within(sheet).findByText(S.problems)).toBeInTheDocument();
    expect(
      within(sheet).getByText(new RegExp(S.problem.contract_closed as string)),
    ).toBeInTheDocument();
    expect(within(sheet).getByText(S.onFake)).toBeInTheDocument();
  });

  it("продавцу пункта нет", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    const { user } = renderApp("/today");
    await user.click(await screen.findByRole("button", { name: t.shell.userMenu }, SLOW));
    expect(await screen.findByRole("menuitem", { name: t.common.logout })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: S.menu })).toBeNull();
  });
});
