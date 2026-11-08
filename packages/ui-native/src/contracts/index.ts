// Проверки исходников для контрактных тестов UI-кита и приложений.
// Только для Node (тесты): из приложения этот модуль не импортируется.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";

/** Все .ts/.tsx файлы папки, рекурсивно. */
/**
 * Признаки анимации в исходнике: Reanimated (стили, тайминги, пружины,
 * layout-анимации entering/exiting) и анимации ядра React Native. Одно правило
 * для обоих контрактов: «слушает уменьшение движения» и «проверен в
 * reduced-motion.test.tsx».
 */
export const ANIMATED =
  /useAnimatedStyle|useAnimatedReaction|withTiming|withRepeat|withSpring|withDecay|\bentering=|\bexiting=|LayoutAnimation|Animated\.(?:timing|spring|decay)/;

export function collectSourceFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) collectSourceFiles(full, acc);
    else if ([".ts", ".tsx"].includes(extname(full))) acc.push(full);
  }
  return acc.sort();
}

// Hex только внутри строки: «#348» в комментарии — номер задачи, а не цвет.
const HEX_IN_STRING = /["'`](#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8}))["'`]/gi;
const COLOR_FUNCTION = /\b(?:rgba?|hsla?)\([^)]*\)/gi;
const COLOR_PROPS =
  "color|backgroundColor|borderColor|borderTopColor|borderBottomColor|tintColor|shadowColor|stroke|fill|placeholderTextColor|selectionColor|cursorColor";
const NAMED_COLOR = new RegExp(
  `\\b(?:${COLOR_PROPS})\\s*[:=]\\s*["'](?!transparent["']|currentColor["'])[a-zA-Z]+["']`,
  "g",
);

/** Литералы цвета в исходнике: hex в строке, rgb()/hsl(), имя цвета в стиле. */
export function findColorLiterals(source: string): string[] {
  return [
    ...[...source.matchAll(HEX_IN_STRING)].map((m) => m[1] ?? m[0]),
    ...[...source.matchAll(COLOR_FUNCTION)].map((m) => m[0]),
    ...[...source.matchAll(NAMED_COLOR)].map((m) => m[0]),
  ];
}

// Слова, которых нет в интерфейсе (CLAUDE.md): по основе, в любом падеже.
// Граница слева нужна, чтобы «доставка» и «узнаём» не считались нарушением.
const FORBIDDEN =
  /кредит|(?<![а-яё])за[её]м|(?<![а-яё])займ|процент|(?<![а-яё])ставк[а-яё]*|переплат[а-яё]*|(?<![а-яё])пен(?:я|и|ю|ей|е|ям|ями|ях)(?![а-яё])/gi;

export function findForbiddenWords(source: string): string[] {
  return [...source.matchAll(FORBIDDEN)].map((m) => m[0]);
}

/**
 * Каждый JSX-блок `<TextInput … />` как кусок текста. `useRef<TextInput>` —
 * тип, а не элемент: за именем обязателен пробел или перенос строки.
 */
export function textInputBlocks(source: string): string[] {
  const blocks: string[] = [];
  const opening = /<TextInput[\s\n]/g;
  let match = opening.exec(source);
  while (match) {
    const end = source.indexOf("/>", match.index);
    if (end === -1) break;
    blocks.push(source.slice(match.index, end + 2));
    opening.lastIndex = end + 2;
    match = opening.exec(source);
  }
  return blocks;
}

/** Ключи объектов внутри каждого `useAnimatedStyle(...)` файла. */
export function animatedStyleKeys(source: string): string[] {
  const keys: string[] = [];
  const opening = /useAnimatedStyle\(/g;
  let match = opening.exec(source);
  while (match) {
    let depth = 1;
    let i = match.index + match[0].length;
    for (; i < source.length && depth > 0; i++) {
      if (source[i] === "(") depth++;
      else if (source[i] === ")") depth--;
    }
    const body = source.slice(match.index + match[0].length, i - 1);
    for (const key of body.matchAll(/[{,]\s*([A-Za-z_]\w*)\s*:/g)) keys.push(key[1] as string);
    opening.lastIndex = i;
    match = opening.exec(source);
  }
  return keys;
}

/**
 * Признаки того, что маршрут не рисует под часами: сам читает `insets.top`,
 * отдаёт экран обёртке, которая это делает, или только перенаправляет.
 */
export const TOP_INSET_MARKERS = [
  "insets.top",
  "SafeAreaView",
  "<Redirect",
  'contentInsetAdjustmentBehavior="automatic"',
  // Обёртки UI-кита: внутри useSafeAreaInsets + insets.top (проверено тестом).
  "<Screen",
  "<UiGallery",
  // Общий вход приложений (@rasrochka/app-shell): внутри — <Screen>.
  "<LoginScreen",
] as const;

/** Файлы маршрутов `app/`, которые не учитывают верхнюю безопасную область. */
export function findRoutesWithoutTopInset(appDir: string): string[] {
  return collectSourceFiles(appDir)
    .filter((file) => file.endsWith(".tsx"))
    .map((file) => relative(appDir, file))
    .filter((rel) => {
      const name = rel.split("/").pop() ?? rel;
      return !name.startsWith("_layout") && !name.startsWith("+");
    })
    .filter((rel) => {
      const source = readFileSync(join(appDir, rel), "utf8");
      return !TOP_INSET_MARKERS.some((marker) => source.includes(marker));
    });
}
