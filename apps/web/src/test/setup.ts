// Общая подготовка тестов: матчеры jest-dom и очистка DOM после каждого теста
// (без globals Testing Library сама не чистит).
import "@testing-library/jest-dom/vitest";
import { onlineManager } from "@tanstack/react-query";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { session } from "@/api/session";

afterEach(() => {
  cleanup();
  session.signOut();
  onlineManager.setOnline(true);
  sessionStorage.clear();
  localStorage.clear();
});

// jsdom не умеет того, на что опираются Radix и input-otp.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= () => {};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => {};
document.elementFromPoint ??= () => null;
window.scrollTo = () => {};
