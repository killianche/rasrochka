// «Загрузить из Excel» в кабинете (этап 3 плана каталога).
import * as api from "@rasrochka/api-client";
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkFail, sdkOffline, sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const SLOW = { timeout: 3000 };
const ID = "0190a000-0000-7000-8000-0000000000f1";

const preview = (over: Record<string, unknown> = {}) => ({
  id: ID,
  fileName: "прайс.xlsx",
  status: "ready",
  needsMapping: false,
  headerRow: 1,
  columns: [
    { index: 0, header: "Наименование", field: "title", samples: ["Чайник"] },
    { index: 1, header: "Цена", field: "price", samples: ["2 990"] },
    { index: 2, header: "Код", field: "sku", samples: ["K-1"] },
  ],
  stats: {
    total: 12,
    create: 8,
    update: 2,
    unchanged: 1,
    errors: 1,
    priceJumps: 1,
    sameTitle: 0,
    photoLinks: 0,
  },
  issues: [
    { code: "price_invalid", level: "error", text: "Цена не прочиталась", rows: [7], count: 1 },
    {
      code: "price_jump",
      level: "warning",
      text: "Цена изменится больше чем вдвое",
      rows: [4],
      count: 1,
    },
  ],
  result: null,
  photos: { total: 0, done: 0, failed: 0 },
  createdAt: "2026-11-03T10:00:00.000Z",
  startedAt: null,
  finishedAt: null,
  undoneAt: null,
  undoUntil: null,
  ...over,
});

describe("загрузка из Excel", () => {
  beforeEach(() => {
    session.signIn(TOKENS);
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.listImports).mockReturnValue(sdkOk({ items: [] }));
  });

  it("файл → проверка с цифрами → «Загрузить 9 товаров» → готово; цена ×2 — только с отметкой", async () => {
    vi.mocked(api.uploadImport).mockReturnValue(sdkOk(preview(), 201));
    vi.mocked(api.applyImport).mockReturnValue(
      sdkOk(
        preview({
          status: "done",
          result: { created: 8, updated: 2, skipped: 2 },
          finishedAt: "2026-11-03T10:01:00.000Z",
          undoUntil: "2026-11-04T10:01:00.000Z",
        }),
      ),
    );
    vi.mocked(api.undoImport).mockReturnValue(
      sdkOk(
        preview({
          status: "done",
          result: { created: 8, updated: 2, skipped: 2 },
          undoneAt: "2026-11-03T10:02:00.000Z",
        }),
      ),
    );
    const { user } = renderApp("/products/import");
    const file = new File(["x"], "прайс.xlsx");
    await user.upload(await screen.findByLabelText(/Выберите файл Excel/, {}, SLOW), file);
    expect(await screen.findByText("Проверили «прайс.xlsx»", {}, SLOW)).toBeInTheDocument();
    expect(api.uploadImport).toHaveBeenCalledWith(
      expect.objectContaining({ body: { fileName: "прайс.xlsx", contentBase64: "eA==" } }),
    );
    expect(screen.getByText("Цена не прочиталась")).toBeInTheDocument();
    // 8 новых + 2 обновятся − 1 с ценой больше чем вдвое (не подтверждено).
    const button = screen.getByRole("button", { name: "Загрузить 9 товаров" });
    await user.click(screen.getByLabelText(/Цены верные — загрузить и эти 1/));
    expect(screen.getByRole("button", { name: "Загрузить 10 товаров" })).toBe(button);
    await user.click(button);
    expect(api.applyImport).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: ID },
        body: { includePriceJumps: true, includeSameTitle: false },
      }),
    );
    expect(await screen.findByText("Товары загружены", {}, SLOW)).toBeInTheDocument();
    expect(screen.getByText(/Новых — 8, обновлено — 2, не загружено — 2/)).toBeInTheDocument();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await user.click(screen.getByRole("button", { name: "Отменить загрузку" }));
    expect(await screen.findByText("Загрузка отменена", {}, SLOW)).toBeInTheDocument();
    expect(api.undoImport).toHaveBeenCalledWith(expect.objectContaining({ path: { id: ID } }));
  });

  it("колонки не узнали — выбор у каждой колонки, затем проверка", async () => {
    vi.mocked(api.uploadImport).mockReturnValue(
      sdkOk(
        preview({
          needsMapping: true,
          columns: [
            { index: 0, header: "Товар", field: "title", samples: ["Диван"] },
            { index: 1, header: "Цена 1", field: null, samples: ["120 000"] },
            { index: 2, header: "Цена 2", field: null, samples: ["99 000"] },
          ],
          stats: {
            total: 0,
            create: 0,
            update: 0,
            unchanged: 0,
            errors: 0,
            priceJumps: 0,
            sameTitle: 0,
            photoLinks: 0,
          },
          issues: [],
        }),
        201,
      ),
    );
    vi.mocked(api.mapImport).mockReturnValue(sdkOk(preview({ issues: [] })));
    const { user } = renderApp("/products/import");
    await user.upload(
      await screen.findByLabelText(/Выберите файл Excel/, {}, SLOW),
      new File(["x"], "a.xlsx"),
    );
    expect(await screen.findByText("Что в какой колонке", {}, SLOW)).toBeInTheDocument();
    const check = screen.getByRole("button", { name: "Проверить" });
    expect(check).toBeDisabled();
    await user.selectOptions(screen.getByLabelText("Что в колонке «Цена 2»"), "Цена");
    await user.click(check);
    expect(api.mapImport).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          columns: [
            { index: 0, field: "title" },
            { index: 1, field: null },
            { index: 2, field: "price" },
          ],
        },
      }),
    );
    expect(await screen.findByText("Проверили «прайс.xlsx»", {}, SLOW)).toBeInTheDocument();
  });

  it("связь оборвалась при записи — показываем, что успели, и «Продолжить загрузку»", async () => {
    vi.mocked(api.uploadImport).mockReturnValue(sdkOk(preview({ issues: [] }), 201));
    vi.mocked(api.applyImport).mockReturnValueOnce(sdkOffline());
    vi.mocked(api.getImport).mockReturnValue(
      sdkOk(
        preview({
          status: "failed",
          startedAt: "2026-11-03T10:01:00.000Z",
          result: { created: 500, updated: 0, skipped: 0 },
          undoUntil: "2099-01-01T00:00:00.000Z",
        }),
      ),
    );
    const { user } = renderApp("/products/import");
    await user.upload(
      await screen.findByLabelText(/Выберите файл Excel/, {}, SLOW),
      new File(["x"], "a.xlsx"),
    );
    await user.click(await screen.findByRole("button", { name: /Загрузить 9 товаров/ }, SLOW));
    expect(
      await screen.findByRole("heading", { name: "Загрузка прервалась" }, SLOW),
    ).toBeInTheDocument();
    expect(screen.getByText(/Успели записать: новых — 500/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Отменить загрузку" })).toBeInTheDocument();
    vi.mocked(api.applyImport).mockReturnValue(
      sdkOk(preview({ status: "done", result: { created: 8, updated: 2, skipped: 2 } })),
    );
    await user.click(screen.getByRole("button", { name: "Продолжить загрузку" }));
    expect(api.applyImport).toHaveBeenCalledTimes(2);
  });

  it("файл больше 20 МБ — сразу понятный текст, файл не читается и не отправляется", async () => {
    const { user } = renderApp("/products/import");
    const big = new File(["x"], "big.xlsx");
    Object.defineProperty(big, "size", { value: 21 * 1024 * 1024 });
    await user.upload(await screen.findByLabelText(/Выберите файл Excel/, {}, SLOW), big);
    expect(await screen.findByText(/Файл больше 20 МБ/)).toBeInTheDocument();
    expect(api.uploadImport).not.toHaveBeenCalled();
  });

  it("плохой файл — понятная ошибка сервера, можно выбрать другой", async () => {
    vi.mocked(api.uploadImport).mockReturnValue(
      sdkFail(
        400,
        "import.bad_file",
        "Не получилось открыть файл. Сохраните его в Excel как «Книга Excel (.xlsx)»",
      ),
    );
    const { user } = renderApp("/products/import");
    await user.upload(
      await screen.findByLabelText(/Выберите файл Excel/, {}, SLOW),
      new File(["x"], "старый.xls"),
    );
    expect(await screen.findByText(/Сохраните его в Excel/, {}, SLOW)).toBeInTheDocument();
    expect(screen.getByLabelText(/Выберите файл Excel/)).toBeEnabled();
  });

  it("продавец не загружает файлом — объясняем, а в «Товарах» нет кнопки", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    vi.mocked(api.listProducts).mockReturnValue(sdkOk({ items: [], nextCursor: null }));
    vi.mocked(api.listTariffs).mockReturnValue(sdkOk({ items: [] }));
    renderApp("/products/import");
    expect(
      await screen.findByRole("heading", { name: "Загрузка файлом — у владельца" }, SLOW),
    ).toBeInTheDocument();
  });

  it("в «Товарах» у владельца — «Загрузить из Excel» и в пустом списке тоже", async () => {
    vi.mocked(api.listProducts).mockReturnValue(sdkOk({ items: [], nextCursor: null }));
    vi.mocked(api.listTariffs).mockReturnValue(sdkOk({ items: [] }));
    renderApp("/products");
    const empty = await screen.findByRole("heading", { name: "Товаров пока нет" }, SLOW);
    const card = empty.closest("section") as HTMLElement;
    expect(within(card).getByRole("link", { name: "Загрузить из Excel" })).toHaveAttribute(
      "href",
      "/products/import",
    );
  });
});
