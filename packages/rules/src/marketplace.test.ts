import { describe, expect, it } from "vitest";
import { MARKETPLACE } from "./marketplace";

// Разделы — дерево в базе (0055, D-110): автоподбор проверяют тесты API на
// PostgreSQL (catalog-tree.test.ts), здесь — только числа ленты.
describe("витрина площадки: правила ленты", () => {
  it("страница не больше предела, порядок ленты — три варианта", () => {
    expect(MARKETPLACE.pageSize).toBeLessThanOrEqual(MARKETPLACE.pageMax);
    expect(MARKETPLACE.sorts).toEqual(["new", "price_asc", "price_desc"]);
    expect(MARKETPLACE.categoriesCacheMs).toBeGreaterThan(0);
  });
});
