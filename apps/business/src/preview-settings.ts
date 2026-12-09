const sandbox = "rasrochka-linear.98-159-103-13.sslip.io";
const cabinet = `https://cabinet.${sandbox}`;

export function isAccountPreview(flag?: string, apiUrl?: string): boolean {
  return flag === "1" && (apiUrl === cabinet || apiUrl === `${cabinet}/`);
}

export const accountPreviewEnabled = isAccountPreview(
  process.env.EXPO_PUBLIC_PREVIEW_ACCOUNTS,
  process.env.EXPO_PUBLIC_API_URL,
);

export type PreviewProfile = "phone" | "store" | "buyer" | "buyer-two-stores";

export function accountPreviewUrl(profile: PreviewProfile): string {
  if (profile === "phone") return new URL("/login", cabinet).toString();
  const store = profile === "store";
  const url = store
    ? new URL("/demo/owner-electronics", cabinet)
    : new URL(`https://buyer.${sandbox}/demo/${profile}`);
  url.searchParams.set("to", store ? "/today" : "/installments");
  return url.toString();
}
