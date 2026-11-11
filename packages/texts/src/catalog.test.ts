import { ORG_ROLES } from "@rasrochka/rules";
import { describe, expect, it } from "vitest";
import { t } from "./index";

describe("каталог", () => {
  it("отказ по матрице прав следует за матрицей", () => {
    expect(t.domain.deniedBy("tariffs.manage")).toBe(
      "Менять варианты рассрочки может только владелец",
    );
    expect(t.domain.deniedBy("products.edit")).toBe("Менять товары могут владелец и продавец");
    expect(t.domain.installment.whoSetsTariffs()).toBe("Их настраивает владелец магазина.");
  });
  it("у каждой роли есть название и дательный падеж", () => {
    for (const r of ORG_ROLES) {
      expect(t.domain.role[r]).toBeTruthy();
      expect(t.domain.roleDative[r]).toBeTruthy();
    }
  });
});
