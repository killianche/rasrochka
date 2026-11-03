// Эталоны из docs/spec для разностных тестов. Эталон рассрочки при импорте печатает
// свои примеры в консоль — на время загрузки console.log заглушён.
import { vi } from "vitest";

const mute = vi.spyOn(console, "log").mockImplementation(() => undefined);
let installments: typeof import("../../../docs/spec/installments.reference.mjs");
let rating: typeof import("../../../docs/spec/rating.reference.mjs");
try {
  installments = await import("../../../docs/spec/installments.reference.mjs");
  rating = await import("../../../docs/spec/rating.reference.mjs");
} finally {
  mute.mockRestore();
}

export const ref = installments;
export const refRating = rating;
