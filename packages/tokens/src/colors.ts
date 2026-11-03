// Цвета «Revolut Премиум» (D-050). Источник истины для кода; таблица в
// docs/09-design-system.md §2.2 обязана совпадать — это проверяет тест.
// Значения записаны ровно как в таблице, чтобы сравнение было посимвольным.

export const COLOR_TOKENS = [
  "canvas",
  "surface",
  "surfacePressed",
  "sheet",
  "thumb",
  "ink",
  "mute",
  "hairline",
  "fieldEdge",
  "brand",
  "onBrand",
  "brandPressed",
  "brandSoft",
  "brandSoftInk",
  "badge",
  "badgeInk",
  "outline",
  "danger",
  "dangerInk",
  "dangerSoft",
  "warningInk",
  "warningSoft",
  "scrim",
  "grabber",
  "photoEdge",
] as const;

export type ColorToken = (typeof COLOR_TOKENS)[number];
export type ColorTokens = Readonly<Record<ColorToken, string>>;
export type ThemeName = "light" | "dark";

const light: ColorTokens = {
  canvas: "#FFFFFF",
  surface: "#F4F4F4",
  surfacePressed: "#E2E2E7",
  sheet: "#FFFFFF",
  thumb: "#F4F4F4",
  ink: "#191C1F",
  mute: "#505A63",
  hairline: "#E2E2E7",
  fieldEdge: "#8D969E",
  brand: "#007A5C",
  onBrand: "#FFFFFF",
  brandPressed: "#005C45",
  brandSoft: "#E6F4EF",
  brandSoftInk: "#005C45",
  badge: "#D9EEE5",
  badgeInk: "#005C45",
  outline: "#191C1F",
  danger: "#E23B4A",
  dangerInk: "#8B0000",
  dangerSoft: "#FDECEC",
  warningInk: "#9A5200",
  warningSoft: "#FFF1DE",
  scrim: "rgba(0,0,0,0.4)",
  grabber: "#C9C9CD",
  photoEdge: "rgba(25,28,31,0.06)",
};

const dark: ColorTokens = {
  canvas: "#000000",
  surface: "#16181A",
  surfacePressed: "#323435",
  sheet: "#16181A",
  thumb: "#000000",
  ink: "#FFFFFF",
  mute: "#B8B8B8",
  hairline: "rgba(255,255,255,0.12)",
  fieldEdge: "#8D969E",
  brand: "#00A87E",
  onBrand: "#000000",
  brandPressed: "#009572",
  brandSoft: "#001E17",
  brandSoftInk: "#00A87E",
  badge: "#122F2A",
  badgeInk: "#00A87E",
  outline: "#FFFFFF",
  danger: "#E23B4A",
  dangerInk: "#FF7B86",
  dangerSoft: "#371E22",
  warningInk: "#FFB340",
  warningSoft: "#3B3120",
  scrim: "rgba(0,0,0,0.6)",
  grabber: "rgba(255,255,255,0.12)",
  photoEdge: "rgba(255,255,255,0.08)",
};

export const colors: Readonly<Record<ThemeName, ColorTokens>> = { light, dark };
