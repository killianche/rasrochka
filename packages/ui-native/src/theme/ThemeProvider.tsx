// Тема «Revolut Премиум»: две светлые темы на выбор человека (D-104) — «Небо» и
// «Тетрадь», и два dev-переключателя для галереи /dev/ui: крупный шрифт ×2 и
// «Уменьшить движение». Системная тёмная схема вид не меняет. Значения — только
// из @rasrochka/tokens.

import { type ColorTokens, colors, type ThemeName } from "@rasrochka/tokens";
import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import { useWindowDimensions } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

/** Выбор человека: «Небо» или «Тетрадь». */
export type ThemeMode = ThemeName;

/** Во сколько раз крупнее текст в режиме «Крупный шрифт» галереи. */
export const LARGE_TEXT_SCALE = 2;

export interface Theme {
  /** Выбранная тема. */
  mode: ThemeMode;
  /** Итоговая тема (то же, что mode; имя оставлено для компонентов). */
  scheme: ThemeName;
  colors: ColorTokens;
  /** Множитель шрифта поверх системного Dynamic Type (dev-переключатель). */
  textScale: number;
  /** Итог: системное «Уменьшение движения» или dev-переключатель. */
  reduceMotion: boolean;
  largeText: boolean;
  forceReduceMotion: boolean;
  setMode: (mode: ThemeMode) => void;
  setLargeText: (on: boolean) => void;
  setForceReduceMotion: (on: boolean) => void;
}

const ThemeContext = createContext<Theme | null>(null);

export interface ThemeProviderProps {
  children: ReactNode;
  initialMode?: ThemeMode;
  initialLargeText?: boolean;
  initialReduceMotion?: boolean;
}

export function ThemeProvider({
  children,
  initialMode = "nebo",
  initialLargeText = false,
  initialReduceMotion = false,
}: ThemeProviderProps) {
  const systemReduceMotion = useReducedMotion();
  const [mode, setMode] = useState<ThemeMode>(initialMode);
  const [largeText, setLargeText] = useState(initialLargeText);
  const [forceReduceMotion, setForceReduceMotion] = useState(initialReduceMotion);

  const scheme: ThemeName = mode;

  const theme = useMemo<Theme>(
    () => ({
      mode,
      scheme,
      colors: colors[scheme],
      textScale: largeText ? LARGE_TEXT_SCALE : 1,
      reduceMotion: systemReduceMotion || forceReduceMotion,
      largeText,
      forceReduceMotion,
      setMode,
      setLargeText,
      setForceReduceMotion,
    }),
    [mode, scheme, largeText, forceReduceMotion, systemReduceMotion],
  );

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

/** С какого общего множителя шрифта строки перестраиваются под крупный текст. */
export const LARGE_TEXT_LAYOUT_SCALE = 1.3;

/**
 * Крупный текст: системный Dynamic Type (`fontScale`) × dev-множитель галереи.
 * Строки «слева — справа» тогда переносят правую часть ниже, а сегменты встают
 * по два в ряд; при обычном размере раскладка плотная, как в макете.
 */
export function useLargeTextLayout(): boolean {
  return useTextScale() >= LARGE_TEXT_LAYOUT_SCALE;
}

/** Общий множитель текста: системный Dynamic Type × dev-переключатель галереи. */
export function useTextScale(): number {
  const { textScale } = useTheme();
  const { fontScale } = useWindowDimensions();
  return textScale * fontScale;
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error("useTheme() вызван вне <ThemeProvider>");
  return theme;
}

export function ThemePalette({ colors, children }: { colors: ColorTokens; children: ReactNode }) {
  const parent = useTheme();
  const theme = useMemo(() => ({ ...parent, colors }), [parent, colors]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}
