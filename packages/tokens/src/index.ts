// Публичный API токенов «Revolut Премиум» (D-050, docs/09-design-system.md).
export {
  COLOR_TOKENS,
  type ColorToken,
  type ColorTokens,
  colors,
  THEMES,
  type ThemeName,
  WEB_THEMES,
  type WebThemeName,
  webColors,
} from "./colors";
export {
  type ColorRef,
  type ContrastPair,
  composite,
  contrast,
  contrastPairs,
  glowPeak,
  parseColor,
  type Rgba,
  resolvePair,
} from "./contrast";
export { buildTokensCss, buildWebThemesCss, toCssVariables } from "./css";
export { depth, edge } from "./depth";
export { type FieldColor, field, fieldColors } from "./field";
export { linearColors } from "./linear";
export { material } from "./material";
export {
  type CubicBezier,
  type FontWeight,
  fontFamily,
  heroUnit,
  motion,
  radius,
  size,
  space,
  type TypeStyle,
  type TypeToken,
  typography,
  webFontStack,
} from "./scales";
export { TONES, type Tone, toneColors } from "./tones";
