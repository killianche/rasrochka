import { describe, expect, it } from "vitest";
import { canAccess, homePath, type Viewer, visibleSections } from "./sections";

const org = (role: "owner" | "manager" | "cashier" | "viewer") => ({
  orgId: "0190a000-0000-7000-8000-000000000001",
  name: "Электроника Назрань",
  role,
});

const seller: Viewer = { platformRole: null, activeOrg: org("manager") };
const owner: Viewer = { platformRole: null, activeOrg: org("owner") };
const cashier: Viewer = { platformRole: null, activeOrg: org("cashier") };
const admin: Viewer = { platformRole: "superadmin", activeOrg: null };
const adminWithShop: Viewer = { platformRole: "moderator", activeOrg: org("owner") };
const nobody: Viewer = { platformRole: null, activeOrg: null };

const ids = (viewer: Viewer) => {
  const { cabinet, admin } = visibleSections(viewer);
  return { cabinet: cabinet.map((s) => s.id), admin: admin.map((s) => s.id) };
};

describe("меню по ролям", () => {
  it("продавец видит кабинет без тарифов и сотрудников и не видит админку", () => {
    expect(ids(seller)).toEqual({
      // Реквизиты для оплаты видит (покупатель спросит у прилавка), меняет — владелец.
      cabinet: [
        "today",
        "calculator",
        "contracts",
        "clients",
        "cash",
        "products",
        "payment-details",
        "reports",
      ],
      admin: [],
    });
  });

  it("владелец видит весь кабинет", () => {
    expect(ids(owner).cabinet).toEqual([
      "today",
      "calculator",
      "contracts",
      "clients",
      "cash",
      "products",
      "tariffs",
      "payment-details",
      "staff",
      "reports",
    ]);
  });

  it("админ платформы без магазина видит только админку", () => {
    expect(ids(admin)).toEqual({
      cabinet: [],
      admin: ["admin-overview", "admin-orgs", "admin-people", "admin-notifications", "admin-audit"],
    });
  });

  it("админ, который ещё и сотрудник магазина, видит оба раздела", () => {
    const { cabinet, admin } = ids(adminWithShop);
    expect(cabinet).toContain("tariffs");
    expect(admin).toContain("admin-audit");
  });
});

describe("доступ к разделу по адресу", () => {
  it("кассир не попадает в сотрудников, продавец — в аудит", () => {
    expect(canAccess(cashier, "staff")).toBe(false);
    expect(canAccess(seller, "admin-audit")).toBe(false);
    expect(canAccess(cashier, "today")).toBe(true);
  });

  it("без магазина и без роли платформы — никуда", () => {
    expect(ids(nobody)).toEqual({ cabinet: [], admin: [] });
    expect(canAccess(nobody, "today")).toBe(false);
  });
});

describe("стартовая страница после входа", () => {
  it("сотрудник — «Сегодня» (E1.5), админ — «Обзор»", () => {
    expect(homePath(seller)).toBe("/today");
    expect(homePath(cashier)).toBe("/today");
    expect(homePath(admin)).toBe("/admin");
    expect(homePath(adminWithShop)).toBe("/today");
  });

  it("если доступных разделов нет — null (экран «Нет доступа»)", () => {
    expect(homePath(nobody)).toBeNull();
  });
});
