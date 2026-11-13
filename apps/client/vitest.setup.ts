// Окружение тестов: в jsdom нет matchMedia, а его читают react-native-web
// (системная тема) и Reanimated (системное уменьшение движения).

import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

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
  cleanup();
});
