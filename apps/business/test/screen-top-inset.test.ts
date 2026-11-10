// @vitest-environment node
// Контракт xtrud: ни один экран не рисует под часами. Каждый маршрут app/
// учитывает insets.top сам, через обёртку UI-кита или только перенаправляет.

import { fileURLToPath } from "node:url";
import { findRoutesWithoutTopInset } from "@rasrochka/ui-native/contracts";
import { describe, expect, it } from "vitest";

const APP_DIR = fileURLToPath(new URL("../app", import.meta.url));

describe("контракт отступа от чёлки", () => {
  it("каждый экран учитывает верхнюю безопасную область", () => {
    expect(findRoutesWithoutTopInset(APP_DIR)).toEqual([]);
  });
});
