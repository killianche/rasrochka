import { describe, expect, it, vi } from "vitest";
import { isAccountPreview, previewDestination } from "../src/preview-settings";

const sandbox = "https://cabinet.rasrochka-linear.98-159-103-13.sslip.io";

describe("TestFlight account preview", () => {
  it("enables fast sign-in only in the opted-in sandbox build", () => {
    expect(isAccountPreview("1", sandbox)).toBe(true);
    expect(isAccountPreview(undefined, sandbox)).toBe(false);
    expect(isAccountPreview("1", "https://example.com")).toBe(false);
    expect(isAccountPreview("1", `${sandbox}.example.com`)).toBe(false);
  });

  it.each(["1", undefined])("keeps all three native tabs with preview flag %s", async (flag) => {
    vi.stubEnv("EXPO_PUBLIC_PREVIEW_ACCOUNTS", flag);
    vi.stubEnv("EXPO_PUBLIC_API_URL", sandbox);
    vi.resetModules();
    try {
      const { accountPreviewEnabled } = await import("../src/preview-settings");
      expect(accountPreviewEnabled).toBe(flag === "1");
      const { storeTabs } = await import("../src/workspace-tabs");
      expect(storeTabs.map((tab) => tab.title)).toEqual(["Обзор", "Рассрочки", "Ещё"]);
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });

  it("opens the store and phone sign-in inside the native application", () => {
    expect(previewDestination("store")).toEqual({ kind: "merchant" });
    expect(previewDestination("phone")).toEqual({ kind: "phone" });
  });

  it("opens each buyer fixture exclusively at the sandbox buyer origin", () => {
    for (const profile of ["buyer", "buyer-two-stores"] as const) {
      expect(previewDestination(profile)).toEqual({
        kind: "browser",
        url: `https://buyer.rasrochka-linear.98-159-103-13.sslip.io/demo/${profile}?to=%2Finstallments`,
      });
    }
  });
});
