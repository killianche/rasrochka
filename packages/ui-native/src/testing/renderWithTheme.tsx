// Тестовая обвязка: тема и безопасная область, как в приложении.

import { type RenderOptions, render } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ThemeProvider, type ThemeProviderProps } from "../theme/ThemeProvider";

/** Экран iPhone 390 × 844 с чёлкой и полосой «домой». */
export const TEST_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

type TestTheme = Omit<ThemeProviderProps, "children">;

function Providers({ theme, children }: { theme: TestTheme; children: ReactNode }) {
  return (
    <SafeAreaProvider initialMetrics={TEST_METRICS}>
      <ThemeProvider {...theme}>{children}</ThemeProvider>
    </SafeAreaProvider>
  );
}

export function renderWithTheme(ui: ReactElement, theme: TestTheme = {}, options?: RenderOptions) {
  const result = render(<Providers theme={theme}>{ui}</Providers>, options);
  // rerender() тоже оборачиваем, чтобы новый элемент остался внутри темы.
  return {
    ...result,
    rerender: (next: ReactElement) => result.rerender(<Providers theme={theme}>{next}</Providers>),
  };
}

/** Неразрывный пробел: разряды и рубль в суммах. */
export const NB = " ";
