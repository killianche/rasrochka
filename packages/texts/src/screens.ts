// Название окна карты (D-115): реестр окон (packages/rules/src/screens) хранит
// путь в каталог — «buyer.tabs.home», здесь путь превращается в строку.
// Путь мимо строки — ошибка (тест screens.test.ts проверяет все окна).
import { ru } from "./ru/index";

export function screenTitle(screen: { title: string }): string {
  let node: unknown = ru;
  for (const part of screen.title.split(".")) {
    node =
      typeof node === "object" && node !== null && part in node
        ? (node as Record<string, unknown>)[part]
        : undefined;
  }
  if (typeof node !== "string") throw new Error(`screen title ${screen.title}: not a text`);
  return node;
}
