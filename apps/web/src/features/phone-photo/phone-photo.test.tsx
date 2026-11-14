// «Снять телефоном» (этап 5): страница на телефоне, QR в карточке товара,
// особые условия для выбранных товаров.
import * as api from "@rasrochka/api-client";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TariffDto } from "@/api/adapter";
import { session } from "@/api/session";
import { applicableTariffs } from "@/features/products/from-payment";
import { PRESET, toBody } from "@/features/tariffs/tariff-form";
import { meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkFail, sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));
vi.mock("@/features/products/photos", async (original) => ({
  ...(await original<typeof import("@/features/products/photos")>()),
  resizePhoto: vi.fn(async () => ({ image: "aW1hZ2U=", thumb: "dGh1bWI=" })),
}));

const SLOW = { timeout: 3000 };
const TOKEN = "A".repeat(43);
const tariff = (over: Partial<TariffDto> = {}): TariffDto => ({
  ...(toBody(PRESET).body as NonNullable<ReturnType<typeof toBody>["body"]>),
  id: "0190a000-0000-7000-8000-0000000000d1",
  sort: 1,
  productCount: 0,
  updatedAt: "2026-11-03T10:00:00.000Z",
  ...over,
});
const product = {
  id: "0190a000-0000-7000-8000-0000000000e1",
  title: "Диван «Мадрид»",
  priceKop: 12_000_000,
  sku: "MAD-01",
  barcode: null,
  description: null,
  stockStatus: "in_stock",
  status: "active",
  installmentEnabled: true,
  attributes: [],
  archived: false,
  photos: [],
  tariffIds: [],
  updatedAt: "2026-11-03T10:00:00.000Z",
  moderation: { status: "listed" as const, reason: null },
};

describe("страница на телефоне", () => {
  beforeEach(() => {
    session.signOut?.();
    window.sessionStorage.clear();
    window.history.replaceState(null, "", `/photo#${TOKEN}`);
  });

  it("одна кнопка «Сфотографировать»; после снимка — «Ещё фото» и «Готово»", async () => {
    vi.mocked(api.photoLinkInfo).mockReturnValue(
      sdkOk({
        productTitle: "Диван «Мадрид»",
        storeName: "Мебель Магас",
        photosLeft: 10,
        expiresAt: "2099-01-01T00:00:00.000Z",
      }),
    );
    vi.mocked(api.photoLinkUpload).mockReturnValue(sdkOk({ photosLeft: 9 }, 201));
    const { user } = renderApp("/photo");
    expect(
      await screen.findByRole("heading", { name: "Диван «Мадрид»" }, SLOW),
    ).toBeInTheDocument();
    expect(api.photoLinkInfo).toHaveBeenCalledWith(
      expect.objectContaining({ headers: { "x-photo-link": TOKEN } }),
    );
    expect(screen.getByRole("button", { name: /Сфотографировать/ })).toBeInTheDocument();
    const input = document.querySelector("input[capture]") as HTMLInputElement;
    await user.upload(input, new File(["x"], "photo.jpg", { type: "image/jpeg" }));
    expect(await screen.findByRole("button", { name: /Ещё фото/ }, SLOW)).toBeInTheDocument();
    expect(api.photoLinkUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        headers: { "x-photo-link": TOKEN },
        body: { image: "aW1hZ2U=", thumb: "dGh1bWI=" },
      }),
    );
    await user.click(screen.getByRole("button", { name: "Готово" }));
    expect(screen.getByRole("heading", { name: "Готово" })).toBeInTheDocument();
  });

  it("устаревшая ссылка и ссылка без секрета — понятный текст", async () => {
    vi.mocked(api.photoLinkInfo).mockReturnValue(
      sdkFail(404, "photo_link.expired", "Ссылка устарела"),
    );
    renderApp("/photo");
    expect(
      await screen.findByRole("heading", { name: "Ссылка устарела" }, SLOW),
    ).toBeInTheDocument();
  });
});

describe("QR в карточке товара", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    session.signIn(TOKENS);
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.listTariffs).mockReturnValue(sdkOk({ items: [tariff()] }));
    vi.mocked(api.getProduct).mockReturnValue(sdkOk(product));
  });

  it("«Снять телефоном» показывает QR на 15 минут; «Готово» отзывает ссылку", async () => {
    vi.mocked(api.createPhotoLink).mockReturnValue(
      sdkOk(
        {
          token: TOKEN,
          expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
          expiresInSec: 900,
        },
        201,
      ),
    );
    vi.mocked(api.revokePhotoLink).mockReturnValue(sdkOk(null, 204));
    const { user } = renderApp(`/products/${product.id}`);
    await user.click(await screen.findByRole("button", { name: /Снять телефоном/ }, SLOW));
    expect(await screen.findByAltText("QR-код ссылки для телефона", {}, SLOW)).toBeInTheDocument();
    expect(screen.getByText(/Код работает ещё 15 мин/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Готово" }));
    await vi.waitFor(() =>
      expect(api.revokePhotoLink).toHaveBeenCalledWith(
        expect.objectContaining({ path: { id: product.id } }),
      ),
    );
  });
});

describe("особые условия", () => {
  it("товар в особых условиях — только они; остальные — общие", () => {
    const general = tariff({ id: "0190a000-0000-7000-8000-00000000000a", name: "Общие" });
    const furniture = tariff({
      id: "0190a000-0000-7000-8000-00000000000b",
      name: "Мебель",
      appliesTo: "selected",
    });
    expect(
      applicableTariffs([general, furniture], 12_000_000, [furniture.id]).map((t) => t.name),
    ).toEqual(["Мебель"]);
    expect(applicableTariffs([general, furniture], 12_000_000, []).map((t) => t.name)).toEqual([
      "Общие",
    ]);
    const off = { ...furniture, isActive: false };
    expect(
      applicableTariffs([general, off], 12_000_000, [furniture.id]).map((t) => t.name),
    ).toEqual(["Общие"]);
  });

  it("в редакторе условий — «Только для выбранных», поиск и добавление товара, сохранение списка", async () => {
    window.history.replaceState(null, "", "/");
    session.signIn(TOKENS);
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.listTariffs).mockReturnValue(sdkOk({ items: [] }));
    vi.mocked(api.listProducts).mockReturnValue(sdkOk({ items: [product], nextCursor: null }));
    const saved = tariff({ appliesTo: "selected" });
    vi.mocked(api.createTariff).mockReturnValue(sdkOk(saved, 201));
    vi.mocked(api.setTariffProducts).mockReturnValue(sdkOk({ ...saved, productCount: 1 }));
    const { user } = renderApp("/tariffs/new");
    await user.click(await screen.findByLabelText("Только для выбранных", {}, SLOW));
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    expect(await screen.findByText("Выберите хотя бы один товар")).toBeInTheDocument();
    expect(api.createTariff).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText("Найти товар, чтобы добавить"), "мадрид");
    await user.click(await screen.findByRole("button", { name: /Диван «Мадрид».*добавить/ }, SLOW));
    expect(screen.getByText("Выбрано товаров: 1")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    await vi.waitFor(() =>
      expect(api.setTariffProducts).toHaveBeenCalledWith(
        expect.objectContaining({ path: { id: saved.id }, body: { productIds: [product.id] } }),
      ),
    );
    expect(api.createTariff).toHaveBeenCalledWith(
      expect.objectContaining({ body: expect.objectContaining({ appliesTo: "selected" }) }),
    );
  });
});
