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

export function previewDestination(profile: PreviewProfile) {
  if (profile === "store") return { kind: "merchant" } as const;
  if (profile === "phone") return { kind: "phone" } as const;
  const url = new URL(`https://buyer.${sandbox}/demo/${profile}`);
  url.searchParams.set("to", "/installments");
  return { kind: "browser", url: url.toString() } as const;
}
