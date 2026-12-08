import { describe, expect, it } from "vitest";
import { buyerPreviewUrl, isAccountPreview } from "../src/preview-settings";

const sandbox = "https://cabinet.rasrochka-linear.98-159-103-13.sslip.io";

describe("TestFlight account preview", () => {
  it("enables fast sign-in only in the opted-in sandbox build", () => {
    expect(isAccountPreview("1", sandbox)).toBe(true);
    expect(isAccountPreview(undefined, sandbox)).toBe(false);
    expect(isAccountPreview("1", "https://example.com")).toBe(false);
    expect(isAccountPreview("1", `${sandbox}.example.com`)).toBe(false);
  });

  it("opens each buyer fixture exclusively at the sandbox buyer origin", () => {
    expect(buyerPreviewUrl("buyer")).toBe(
      "https://buyer.rasrochka-linear.98-159-103-13.sslip.io/demo/buyer?to=%2Finstallments",
    );
    expect(buyerPreviewUrl("buyer-two-stores")).toContain("/demo/buyer-two-stores?");
  });
});
