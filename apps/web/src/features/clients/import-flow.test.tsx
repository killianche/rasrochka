// «Перенос из тетради» в кабинете (E2.5, D-121): файл → проверка по строкам →
// загрузка тем же файлом и колонками → отчёт; про историю и рейтинг сказано.
import * as api from "@rasrochka/api-client";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "@/api/session";
import { meResponse, TOKENS } from "@/test/fixtures";
import { renderApp } from "@/test/render-app";
import { sdkOk } from "@/test/sdk";

vi.mock("@rasrochka/api-client", () => import("@/test/api-client-mock"));

const SLOW = { timeout: 3000 };

const report = (over: Record<string, unknown> = {}) => ({
  importId: null,
  fileName: "тетрадь.xlsx",
  needsMapping: false,
  headerRow: 1,
  columns: [
    { index: 0, header: "ФИО", field: "fullName", samples: ["Евлоев Магомед"] },
    { index: 1, header: "Телефон", field: "phone", samples: ["89281234567"] },
  ],
  stats: { total: 3, ready: 2, errors: 1, existing: 0, warnings: 0, contracts: 1 },
  rows: [
    {
      row: 4,
      status: "error",
      issues: [
        {
          field: "phone",
          code: "phoneBad",
          level: "error",
          text: "Телефон «12345» — нужен мобильный: 8 928 123-45-67.",
        },
      ],
      cells: ["Плохой Номер", "12345"],
    },
  ],
  result: null,
  ...over,
});

describe("перенос из тетради", () => {
  beforeEach(() => {
    session.signIn(TOKENS);
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "owner" })));
    vi.mocked(api.listClientImports).mockReturnValue(sdkOk({ items: [] }));
  });

  it("файл → проверка с ошибками по строкам → «Загрузить 2 строки» → отчёт", async () => {
    vi.mocked(api.checkClientImport).mockReturnValue(sdkOk(report()));
    vi.mocked(api.runClientImport).mockReturnValue(
      sdkOk(
        report({
          importId: "0190a000-0000-7000-8000-0000000000f1",
          result: {
            clientsCreated: 2,
            clientsLinked: 0,
            clientsExisting: 0,
            contractsCreated: 1,
            contractsExisting: 0,
            errors: 1,
          },
        }),
        201,
      ),
    );
    const { user } = renderApp("/clients/import");
    const input = (await screen.findByText("Выбрать файл", {}, SLOW))
      .closest("label")
      ?.querySelector("input") as HTMLInputElement;
    await user.upload(input, new File(["x"], "тетрадь.xlsx"));
    expect(await screen.findByText("Проверка · тетрадь.xlsx", {}, SLOW)).toBeInTheDocument();
    expect(api.checkClientImport).toHaveBeenCalledWith(
      expect.objectContaining({ body: { fileName: "тетрадь.xlsx", contentBase64: "eA==" } }),
    );
    expect(screen.getByText(/нужен мобильный/)).toBeInTheDocument();
    // Сказано, что перенесённые не идут в историю и рейтинг.
    expect(screen.getByText(/не идут в общую историю и рейтинг/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Загрузить 2 строки" }));
    expect(api.runClientImport).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          fileName: "тетрадь.xlsx",
          contentBase64: "eA==",
          columns: [
            { index: 0, field: "fullName" },
            { index: 1, field: "phone" },
          ],
        },
      }),
    );
    expect(await screen.findByText("Готово", {}, SLOW)).toBeInTheDocument();
    expect(screen.getByText("2 покупателя, 1 рассрочка")).toBeInTheDocument();
  });

  it("не владелец — окно закрыто", async () => {
    vi.mocked(api.getMe).mockReturnValue(sdkOk(meResponse({ role: "manager" })));
    renderApp("/clients/import");
    expect(await screen.findByText("Перенос — у владельца", {}, SLOW)).toBeInTheDocument();
    expect(api.checkClientImport).not.toHaveBeenCalled();
  });
});
