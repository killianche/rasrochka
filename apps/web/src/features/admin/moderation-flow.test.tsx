// Админка → «Проверка витрины» (E3.3, D-129): товар и логотип в очереди;
// «Показать» уходит решением approve; отказ — только с причиной; support
// только смотрит.
import * as api from "@rasrochka/api-client";
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { meResponse, SHOP_ID, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkFail, sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const SLOW = { timeout: 3000 };
const PRODUCT_ID = "0190a000-0000-7000-8000-0000000000a1";
const QUEUE = {
  productsTotal: 1,
  products: [
    {
      id: PRODUCT_ID,
      title: "Телевизор LG 43",
      description: "Smart TV",
      priceKop: 3_299_000,
      attributes: [{ name: "Диагональ", value: "43″" }],
      category: "Телевизоры",
      photos: [],
      shown: false,
      previousReason: "На фото человек",
      updatedAt: "2026-11-14T10:00:00.000Z",
      store: { id: SHOP_ID, name: "Электроника Назрань", trusted: false },
    },
  ],
  logos: [
    {
      orgId: SHOP_ID,
      name: "Электроника Назрань",
      fileId: "0190a000-0000-7000-8000-0000000000b1",
      url: "/v1/files/x",
      currentUrl: null,
    },
  ],
};

beforeEach(() => {
  session.signIn(TOKENS);
  vi.mocked(api.adminModerationQueue).mockReturnValue(sdkOk(QUEUE));
  vi.mocked(api.adminModerateProduct).mockReturnValue(sdkOk({ status: "listed" }));
  vi.mocked(api.adminModerateLogo).mockReturnValue(sdkOk({ status: "rejected" }));
});

describe("проверка витрины", () => {
  it("модератор: товар скрыт до проверки, прошлый отказ виден; «Показать» — approve", async () => {
    vi.mocked(api.getMe).mockReturnValue(
      sdkOk(meResponse({ role: null, platformRole: "moderator" })),
    );
    const { user } = renderApp("/admin/moderation");
    const item = (await screen.findByText("Телевизор LG 43", {}, SLOW)).closest(
      "li",
    ) as HTMLElement;
    expect(within(item).getByText("Скрыт до проверки")).toBeInTheDocument();
    expect(within(item).getByText("Прошлый отказ: «На фото человек»")).toBeInTheDocument();
    await user.click(within(item).getByRole("button", { name: "Показать" }));
    expect(api.adminModerateProduct).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: PRODUCT_ID },
        body: { decision: "approve", seenAt: "2026-11-14T10:00:00.000Z" },
      }),
    );
  });

  it("отказ логотипу — только с причиной", async () => {
    vi.mocked(api.getMe).mockReturnValue(
      sdkOk(meResponse({ role: null, platformRole: "moderator" })),
    );
    const { user } = renderApp("/admin/moderation");
    const logos = await screen.findByRole("region", { name: "Логотипы" }, SLOW);
    await user.click(within(logos).getByRole("button", { name: "Отклонить" }));
    const dialog = await screen.findByRole("dialog", { name: "Отклонить логотип" });
    await user.click(within(dialog).getByRole("button", { name: "Отклонить" }));
    expect(api.adminModerateLogo).not.toHaveBeenCalled();
    await user.type(within(dialog).getByRole("textbox"), "Фото человека");
    await user.click(within(dialog).getByRole("button", { name: "Отклонить" }));
    expect(api.adminModerateLogo).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: SHOP_ID },
        body: {
          decision: "reject",
          fileId: "0190a000-0000-7000-8000-0000000000b1",
          reason: "Фото человека",
        },
      }),
    );
  });

  it("товар поменяли после очереди — 409: причина на экране, очередь обновляется сама", async () => {
    vi.mocked(api.getMe).mockReturnValue(
      sdkOk(meResponse({ role: null, platformRole: "moderator" })),
    );
    vi.mocked(api.adminModerateProduct).mockReturnValue(
      sdkFail(409, "moderation.conflict", "Товар изменился"),
    );
    const { user } = renderApp("/admin/moderation");
    const item = (await screen.findByText("Телевизор LG 43", {}, SLOW)).closest(
      "li",
    ) as HTMLElement;
    const before = vi.mocked(api.adminModerationQueue).mock.calls.length;
    await user.click(within(item).getByRole("button", { name: "Показать" }));
    expect(await screen.findByText("Товар изменился")).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(vi.mocked(api.adminModerationQueue).mock.calls.length).toBeGreaterThan(before),
    );
  });

  it("support видит очередь без кнопок", async () => {
    vi.mocked(api.getMe).mockReturnValue(
      sdkOk(meResponse({ role: null, platformRole: "support" })),
    );
    renderApp("/admin/moderation");
    expect(await screen.findByText("Телевизор LG 43", {}, SLOW)).toBeInTheDocument();
    expect(screen.getByText("Решать могут superadmin и moderator")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Показать" })).not.toBeInTheDocument();
  });
});

describe("флаг витрины магазина (D-130)", () => {
  it("модератор скрывает товары магазина — уходит listed: false", async () => {
    vi.mocked(api.getMe).mockReturnValue(
      sdkOk(meResponse({ role: null, platformRole: "moderator" })),
    );
    vi.mocked(api.adminGetOrg).mockReturnValue(
      sdkOk({
        id: SHOP_ID,
        name: "Электроника Назрань",
        kind: "store",
        status: "active",
        inn: null,
        address: null,
        createdAt: "2026-11-03T10:00:00.000Z",
        owner: null,
        phone: null,
        reviewNote: null,
        reviewedAt: null,
        verifiedAt: "2026-11-03T10:00:00.000Z",
        counts: { staff: 1, products: 3, tariffs: 1 },
        showcase: { listed: true, trusted: true },
        staff: [],
        invites: [],
        innMatches: [],
        history: [],
      }),
    );
    vi.mocked(api.adminSetOrgShowcase).mockReturnValue(sdkOk({ listed: false }));
    const { user } = renderApp(`/admin/orgs/${SHOP_ID}`);
    const flag = await screen.findByRole("region", { name: "Витрина" }, SLOW);
    expect(within(flag).getByText(/Товары видны покупателям/)).toBeInTheDocument();
    await user.click(within(flag).getByRole("button", { name: "Скрыть товары с витрины" }));
    expect(api.adminSetOrgShowcase).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: SHOP_ID }, body: { listed: false } }),
    );
  });
});
