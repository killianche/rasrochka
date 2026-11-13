// Окружение тестов: в jsdom нет matchMedia, а его читают react-native-web
// (системная тема) и Reanimated (системное уменьшение движения).

import { cleanup } from "@testing-library/react";
import { createElement, Fragment, type ReactNode } from "react";
import { afterEach, vi } from "vitest";

// Жесты (react-native-gesture-handler) тянут исходники React Native с Flow-типами,
// их jsdom не разбирает. Свайп в тестах — заглушка: карточка, а кнопки под ней —
// только когда тест «открыл» свайп (`globalThis.swipeOpen = true`).
declare global {
  var swipeOpen: boolean | undefined;
}
vi.mock("react-native-gesture-handler", () => ({
  GestureHandlerRootView: ({ children }: { children: ReactNode }) =>
    createElement(Fragment, null, children),
}));
vi.mock("react-native-gesture-handler/ReanimatedSwipeable", () => ({
  default: ({
    children,
    renderRightActions,
  }: {
    children: ReactNode;
    renderRightActions?: (...args: unknown[]) => ReactNode;
  }) =>
    createElement(
      Fragment,
      null,
      children,
      globalThis.swipeOpen ? renderRightActions?.(null, null, { close: () => {} }) : null,
    ),
}));

if (typeof window !== "undefined" && !window.matchMedia) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

// В jsdom размер окна 0×0: react-native-web без visualViewport берёт его из
// clientWidth/clientHeight. Ставим экран iPhone, иначе шторке некуда выезжать.
if (typeof document !== "undefined") {
  Object.defineProperty(document.documentElement, "clientWidth", {
    configurable: true,
    value: 390,
  });
  Object.defineProperty(document.documentElement, "clientHeight", {
    configurable: true,
    value: 844,
  });
}

afterEach(() => {
  globalThis.swipeOpen = false;
  cleanup();
});
