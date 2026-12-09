import { describe, expect, it } from "vitest";
import { accountPreviewUrl, isAccountPreview } from "../src/preview-settings";

const sandbox = "https://cabinet.rasrochka-linear.98-159-103-13.sslip.io";

describe("TestFlight account preview", () => {
  it("enables fast sign-in only in the opted-in sandbox build", () => {
    expect(isAccountPreview("1", sandbox)).toBe(true);
    expect(isAccountPreview(undefined, sandbox)).toBe(false);
    expect(isAccountPreview("1", "https://example.com")).toBe(false);
    expect(isAccountPreview("1", `${sandbox}.example.com`)).toBe(false);
  });

  it("opens the store at the current Linear workspace", () => {
    expect(accountPreviewUrl("store")).toBe(
      sandbox + "/demo/owner-electronics?to=%2Ftoday",
    );
  });

  it("keeps phone sign-in in the same merchant cabinet", () => {
    expect(accountPreviewUrl("phone")).toBe(sandbox + "/login");
  });

  it("opens each buyer fixture exclusively at the sandbox buyer origin", () => {
    expect(accountPreviewUrl("buyer")).toBe(
      "https://buyer.rasrochka-linear.98-159-103-13.sslip.io/demo/buyer?to=%2Finstallments",
    );
    expect(accountPreviewUrl("buyer-two-stores")).toContain("/demo/buyer-two-stores?");
  });
});
