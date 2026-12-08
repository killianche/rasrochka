const sandbox = "rasrochka-linear.98-159-103-13.sslip.io";
const cabinet = `https://cabinet.${sandbox}`;

export function isAccountPreview(flag?: string, apiUrl?: string): boolean {
  return flag === "1" && (apiUrl === cabinet || apiUrl === `${cabinet}/`);
}

export const accountPreviewEnabled = isAccountPreview(
  process.env.EXPO_PUBLIC_PREVIEW_ACCOUNTS,
  process.env.EXPO_PUBLIC_API_URL,
);

export type BuyerPreview = "buyer" | "buyer-two-stores";

export function buyerPreviewUrl(profile: BuyerPreview): string {
  const url = new URL(`https://buyer.${sandbox}/demo/${profile}`);
  url.searchParams.set("to", "/installments");
  return url.toString();
}
