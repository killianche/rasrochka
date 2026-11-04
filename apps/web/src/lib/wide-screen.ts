// Широкий экран (lg, от 1024 px): боковое меню; уже — шапка и нижняя панель.
// Рисуем только одно меню, а не прячем второе стилями: в разметке и для
// экранного диктора нет двух одинаковых «Разделов». Без matchMedia — широкий.
import { useSyncExternalStore } from "react";

const QUERY = "(min-width: 64rem)";

function media(): MediaQueryList | null {
  return typeof globalThis.matchMedia === "function" ? globalThis.matchMedia(QUERY) : null;
}

function subscribe(onChange: () => void): () => void {
  const list = media();
  list?.addEventListener("change", onChange);
  return () => list?.removeEventListener("change", onChange);
}

export function useWideScreen(): boolean {
  return useSyncExternalStore(subscribe, () => media()?.matches ?? true);
}
