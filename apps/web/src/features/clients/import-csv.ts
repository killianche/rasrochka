// «Строки с ошибками» переноса из тетради (E2.5, D-121) — CSV для Excel:
// разделитель «;», BOM (кириллица в Excel), заголовки файла + «Что исправить».
// Файл собирается в браузере из ответа проверки: сервер файл не хранит (паспорта).

export interface ErrorRow {
  row: number;
  status: string;
  cells: string[];
  issues: Array<{ level: string; text: string }>;
}

/** Ячейка CSV: формула («=…», «+…», табуляция в начале) в Excel выполнится — делаем её текстом. */
function cell(raw: string): string {
  const s = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function errorsCsv(headers: string[], rows: ErrorRow[], issuesTitle: string): string {
  const width = Math.max(headers.length, ...rows.map((r) => r.cells.length));
  const head = [...Array.from({ length: width }, (_, i) => headers[i] ?? ""), issuesTitle];
  const lines = rows
    .filter((r) => r.status === "error")
    .map((r) => [
      ...Array.from({ length: width }, (_, i) => r.cells[i] ?? ""),
      r.issues
        .filter((i) => i.level === "error")
        .map((i) => i.text)
        .join(" "),
    ]);
  return `\uFEFF${[head, ...lines].map((line) => line.map(cell).join(";")).join("\r\n")}\r\n`;
}

export function saveText(fileName: string, text: string, type = "text/csv;charset=utf-8"): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
