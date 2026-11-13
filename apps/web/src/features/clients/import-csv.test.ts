import { describe, expect, it } from "vitest";
import { errorsCsv } from "./import-csv";

describe("CSV «Строки с ошибками»", () => {
  it("только строки с ошибками; заголовки файла + «Что исправить»; BOM и «;»", () => {
    const csv = errorsCsv(
      ["ФИО", "Телефон"],
      [
        { row: 2, status: "ready", cells: ["Евлоев Магомед", "89281234567"], issues: [] },
        {
          row: 3,
          status: "error",
          cells: ["Костоев; Ислам", "12345"],
          issues: [
            { level: "error", text: "Телефон «12345» — нужен мобильный." },
            { level: "warning", text: "не ошибка" },
          ],
        },
      ],
      "Что исправить",
    );
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv.slice(1).split("\r\n")).toEqual([
      "ФИО;Телефон;Что исправить",
      '"Костоев; Ислам";12345;Телефон «12345» — нужен мобильный.',
      "",
    ]);
  });

  it("формула в ячейке становится текстом, кавычки удваиваются", () => {
    const csv = errorsCsv(
      ["A"],
      [{ row: 2, status: "error", cells: ['=HYPERLINK("x")'], issues: [] }],
      "Что",
    );
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
  });
});
