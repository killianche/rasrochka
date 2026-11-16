// Фото документов в карточке клиента (E1.3б, D-049): размытые превью; снимок
// целиком — только после «Просмотр запишется в журнал», в окне без «скачать»,
// адрес blob отзывается при закрытии; добавить — одной кнопкой; убрать — тихо
// через «Ещё»; кассир блока не видит.
import * as api from "@rasrochka/api-client";
import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { MARK_A, meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));
vi.mock("@/features/products/photos", async (original) => ({
  ...(await original<typeof import("@/features/products/photos")>()),
  // В jsdom нет createImageBitmap и canvas: уменьшение снимка — заглушка.
  resizeDocument: vi.fn(async () => "AAAA"),
}));

const SLOW = { timeout: 3000 };
const PERSON = "0190a000-0000-7000-8000-0000000000d2";
const DOC = "0190a000-0000-7000-8000-0000000000e1";
const CARD = {
  id: PERSON,
  lastName: "Образцова",
  firstName: "Мадина",
  middleName: null,
  phone: "+79381234500",
  passportMasked: "•••• ••0042",
  createdAt: "2026-11-04T10:00:00.000Z",
  mark: MARK_A,
  birthDate: null,
  address: null,
  note: null,
  createdHere: true,
  history: [],
  debt: {
    remainingKop: 0,
    overdueKop: 0,
    overdueDays: 0,
    activeContracts: 0,
    next: null,
  },
};
const ONE = {
  items: [
    { id: DOC, preview: "data:image/webp;base64,AAAA", createdAt: "2026-11-09T10:00:00.000Z" },
  ],
};

const created = vi.fn(() => "blob:document");
const revoked = vi.fn();

beforeEach(() => {
  session.signIn(TOKENS);
  URL.createObjectURL = created;
  URL.revokeObjectURL = revoked;
  vi.mocked(api.getClient).mockReturnValue(sdkOk(CARD));
});

afterEach(() => {
  created.mockClear();
  revoked.mockClear();
});

async function openCard(role: "owner" | "manager" | "cashier") {
  vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role })));
  const view = renderApp(`/clients/${PERSON}`);
  expect(
    await screen.findByRole("heading", { level: 1, name: "Образцова Мадина" }, SLOW),
  ).toBeInTheDocument();
  await view.user.click(screen.getByRole("button", { name: /Подробнее/ }));
  return view;
}

describe("фото документов покупателя", () => {
  it("превью → «запишется в журнал» → снимок в окне без скачивания; закрыли — blob отозван", async () => {
    vi.mocked(api.listClientDocuments).mockReturnValue(sdkOk(ONE));
    vi.mocked(api.viewClientDocument).mockReturnValue(
      sdkOk(new Blob(["x"], { type: "image/webp" })),
    );
    const { user } = await openCard("owner");
    await user.click(await screen.findByRole("button", { name: "Фото документа 1" }, SLOW));
    // До подтверждения снимок не запрашивается.
    expect(api.viewClientDocument).not.toHaveBeenCalled();
    const confirm = await screen.findByRole("dialog", { name: "Открыть фото документа?" });
    expect(within(confirm).getByText("Просмотр запишется в журнал.")).toBeInTheDocument();
    await user.click(within(confirm).getByRole("button", { name: "Открыть" }));
    expect(api.viewClientDocument).toHaveBeenCalledWith(
      expect.objectContaining({ path: { personId: PERSON, documentId: DOC }, parseAs: "blob" }),
    );
    const viewer = await screen.findByRole("dialog", { name: "Фото документа" });
    expect(within(viewer).getByRole("img", { name: "Фото документа" })).toHaveAttribute(
      "src",
      "blob:document",
    );
    expect(within(viewer).queryByRole("link")).not.toBeInTheDocument();
    expect(within(viewer).queryByText(/Скачать/i)).not.toBeInTheDocument();
    await user.click(within(viewer).getByRole("button", { name: "Закрыть" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(revoked).toHaveBeenCalledWith("blob:document");
  });

  it("пусто: «Добавить фото» и одна строка подсказки; снимок уходит на сервер", async () => {
    vi.mocked(api.listClientDocuments).mockReturnValue(sdkOk({ items: [] }));
    vi.mocked(api.addClientDocument).mockReturnValue(sdkOk(ONE, 201));
    const { user } = await openCard("manager");
    expect(await screen.findByText("Добавить фото", undefined, SLOW)).toBeInTheDocument();
    expect(
      screen.getByText("Снимок паспорта или другого документа. Превью размыто."),
    ).toBeInTheDocument();
    await user.upload(
      screen.getByLabelText("Добавить фото"),
      new File(["x"], "passport.jpg", { type: "image/jpeg" }),
    );
    expect(api.addClientDocument).toHaveBeenCalledWith(
      expect.objectContaining({ path: { personId: PERSON }, body: { image: "AAAA" } }),
    );
    expect(await screen.findByRole("button", { name: "Фото документа 1" })).toBeInTheDocument();
  });

  it("убрать — через «Ещё» и подтверждение", async () => {
    vi.mocked(api.listClientDocuments).mockReturnValue(sdkOk(ONE));
    vi.mocked(api.viewClientDocument).mockReturnValue(
      sdkOk(new Blob(["x"], { type: "image/webp" })),
    );
    vi.mocked(api.deleteClientDocument).mockReturnValue(sdkOk({ items: [] }));
    const { user } = await openCard("owner");
    await user.click(await screen.findByRole("button", { name: "Фото документа 1" }, SLOW));
    await user.click(await screen.findByRole("button", { name: "Открыть" }));
    await screen.findByRole("img", { name: "Фото документа" });
    await user.click(screen.getByRole("button", { name: "Ещё действия: Фото документа" }));
    await user.click(await screen.findByRole("menuitem", { name: "Убрать фото" }));
    expect(screen.getByText("Убрать это фото насовсем?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Убрать фото" }));
    expect(api.deleteClientDocument).toHaveBeenCalledWith(
      expect.objectContaining({ path: { personId: PERSON, documentId: DOC } }),
    );
    expect(await screen.findByText("Добавить фото")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Фото документа 1" })).not.toBeInTheDocument();
  });

  it("кассир: блока нет, список не запрашивается", async () => {
    await openCard("cashier");
    expect(screen.queryByRole("heading", { name: "Документы" })).not.toBeInTheDocument();
    expect(api.listClientDocuments).not.toHaveBeenCalled();
  });
});
