// Публичный API токенов «Строгий» (14.11.2026, docs/09-design-system.md).
export {
  COLOR_TOKENS,
  type ColorToken,
  type ColorTokens,
  colors,
  THEMES,
  type ThemeName,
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
export { buildTokensCss, toCssVariables } from "./css";
export { controlEdge, depth, edge } from "./depth";
export { type FieldColor, field, fieldColors } from "./field";
export { material, NO_SHADOW } from "./material";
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
