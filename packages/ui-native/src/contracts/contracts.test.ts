// @vitest-environment node
// Контракты исходников UI-кита. Проверяются тестом, а не памяткой: правила,
// которые однажды нарушили, легко нарушить снова в следующем компоненте.

import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  ANIMATED,
  animatedStyleKeys,
  collectSourceFiles,
  findColorLiterals,
  findForbiddenWords,
  findRoutesWithoutTopInset,
  textInputBlocks,
} from "./index";

const SRC = fileURLToPath(new URL("..", import.meta.url));
const sources = collectSourceFiles(SRC).filter(
  (file) => !/\.test\.tsx?$/.test(file) && !file.includes("/contracts/"),
);
const read = (file: string) => readFileSync(file, "utf8");
const rel = (file: string) => relative(SRC, file);

describe("помощники контрактов", () => {
  it("находят литералы цвета: hex, rgb/rgba, hsl и имена цветов в стилях", () => {
    expect(findColorLiterals('const a = "#FFF"; const b = "#0b5e48";')).toEqual([
      "#FFF",
      "#0b5e48",
    ]);
    expect(findColorLiterals('style={{ color: "rgba(0, 0, 0, 0.4)" }}')).toEqual([
      "rgba(0, 0, 0, 0.4)",
    ]);
    expect(findColorLiterals('backgroundColor: "white"')).toEqual(['backgroundColor: "white"']);
    expect(findColorLiterals('color="red"')).toEqual(['color="red"']);
    expect(findColorLiterals("hsl(120, 50%, 50%)")).toEqual(["hsl(120, 50%, 50%)"]);
  });

  it("не считают цветом прозрачность, токены и номера задач", () => {
    expect(findColorLiterals('backgroundColor: "transparent"')).toEqual([]);
    expect(findColorLiterals("color: colors.ink")).toEqual([]);
    expect(findColorLiterals("// задача #12 и #348")).toEqual([]);
    expect(findColorLiterals('const id = "row#1";')).toEqual([]);
  });

  it("находят запрещённые слова в любом падеже", () => {
    expect(findForbiddenWords("Это не кредит и не заём")).toEqual(["кредит", "заём"]);
    expect(findForbiddenWords("Процентная ставка, переплата и пени")).toEqual([
      "Процент",
      "ставка",
      "переплата",
      "пени",
    ]);
    expect(findForbiddenWords("Наценка 6 478 ₽, пенсионер, открепить, кредиторов нет")).toEqual([
      "кредит",
    ]);
  });

  it("выделяют блоки <TextInput …/> и пропускают тип useRef<TextInput>", () => {
    const src = "const r = useRef<TextInput>(null);\n<TextInput\n  style={{ fontSize: 16 }}\n/>";
    expect(textInputBlocks(src)).toEqual(["<TextInput\n  style={{ fontSize: 16 }}\n/>"]);
  });

  it("признак анимации ловит Reanimated, layout-анимации и анимации ядра RN", () => {
    for (const src of [
      "useAnimatedStyle(() => ({}))",
      "x.value = withSpring(1)",
      "x.value = withDecay({ velocity: 1 })",
      "<Animated.View entering={FadeIn} />",
      "<Animated.View exiting={FadeOut} />",
      "LayoutAnimation.easeInEaseOut()",
      "Animated.timing(v, { toValue: 1 })",
    ]) {
      expect({ src, animated: ANIMATED.test(src) }).toEqual({ src, animated: true });
    }
    expect(ANIMATED.test('import Animated from "react-native-reanimated";')).toBe(false);
  });

  it("достают ключи из useAnimatedStyle", () => {
    const src =
      "const a = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ translateY: y.value }] }));";
    expect(animatedStyleKeys(src)).toEqual(["opacity", "transform", "translateY"]);
  });

  it("находят маршруты без отступа от чёлки", () => {
    const app = mkdtempSync(join(tmpdir(), "rasrochka-routes-"));
    mkdirSync(join(app, "dev"));
    writeFileSync(join(app, "_layout.tsx"), "export default function L() { return null; }");
    writeFileSync(join(app, "index.tsx"), 'return <Redirect href="/dev/ui" />;');
    writeFileSync(join(app, "dev", "ui.tsx"), 'return <UiGallery app="client" />;');
    writeFileSync(join(app, "plain.tsx"), "return <View><Text>Под часами</Text></View>;");
    writeFileSync(join(app, "inset.tsx"), "const insets = useSafeAreaInsets(); insets.top;");
    expect(findRoutesWithoutTopInset(app)).toEqual(["plain.tsx"]);
  });
});

describe("контракт: литералов цвета в компонентах нет", () => {
  it("все цвета приходят из @rasrochka/tokens", () => {
    const offenders = sources.flatMap((file) =>
      findColorLiterals(read(file)).map((hit) => `${rel(file)}: ${hit}`),
    );
    expect(offenders).toEqual([]);
  });
});

describe("контракт: запрещённые слова", () => {
  it("в UI-ките нет «кредит», «заём», «процент», «ставка», «переплата», «пеня»", () => {
    const offenders = sources.flatMap((file) =>
      findForbiddenWords(read(file)).map((hit) => `${rel(file)}: ${hit}`),
    );
    expect(offenders).toEqual([]);
  });
});

describe("контракт полей ввода (из xtrud)", () => {
  // На iOS lineHeight у однострочного TextInput уходит в maximumLineHeight
  // UITextField, и текст съезжает вниз (facebook/react-native#39145).
  it("однострочному TextInput не задают lineHeight и стиль типографики", () => {
    const offenders: string[] = [];
    for (const file of sources) {
      for (const block of textInputBlocks(read(file))) {
        if (block.includes("multiline")) continue;
        if (/lineHeight|typography\.|textStyle\(/.test(block)) offenders.push(rel(file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it("Input задаёт lineHeight только на вебе, и только один раз", () => {
    const source = read(join(SRC, "components/Input.tsx"));
    expect(source.match(/lineHeight:/g) ?? []).toHaveLength(1);
    expect(source).toMatch(/Platform\.OS === "web" \? \{ lineHeight:/);
  });

  it("SearchField по правилам Apple: очистка, клавиша поиска, тема клавиатуры", () => {
    const source = read(join(SRC, "components/SearchField.tsx"));
    expect(source).toContain("clearButtonMode=");
    expect(source).toContain('returnKeyType="search"');
    expect(source).toContain("keyboardAppearance=");
    expect(source).toContain("Keyboard.dismiss()");
    expect(source).not.toMatch(/lineHeight:/);
  });

  it("поле и поиск — одной высоты поля (size.input, 52 pt, 09 §4.1)", () => {
    expect(read(join(SRC, "components/Input.tsx"))).toContain("size.input");
    expect(read(join(SRC, "components/SearchField.tsx"))).toMatch(/minHeight: size\.input/);
    expect(read(join(SRC, "components/FormFields.tsx"))).toContain("minHeight: field.height");
  });
});

describe("контракт движения: только transform и opacity", () => {
  it("useAnimatedStyle возвращает только opacity и transform", () => {
    const allowed = new Set([
      "opacity",
      "transform",
      "translateX",
      "translateY",
      "scale",
      "scaleX",
      "rotate",
    ]);
    const offenders = sources.flatMap((file) =>
      animatedStyleKeys(read(file))
        .filter((key) => !allowed.has(key))
        .map((key) => `${rel(file)}: ${key}`),
    );
    expect(offenders).toEqual([]);
  });

  it("каждый анимированный компонент слушает уменьшение движения", () => {
    const offenders = sources
      .filter((file) => ANIMATED.test(read(file)))
      .filter((file) => !read(file).includes("reduceMotion"))
      .map(rel);
    expect(offenders).toEqual([]);
  });
});

describe("контракт отступа от чёлки", () => {
  it("Screen сам учитывает insets.top, галерея построена на Screen", () => {
    const screen = read(join(SRC, "components/Screen.tsx"));
    expect(screen).toContain("useSafeAreaInsets");
    expect(screen).toContain("insets.top");
    expect(read(join(SRC, "gallery/UiGallery.tsx"))).toContain("<Screen");
  });
});

describe("контракт уменьшения движения", () => {
  it("каждый анимированный файл импортирован в motion/reduced-motion.test.tsx", () => {
    const motionDir = join(SRC, "motion");
    const motionTest = read(join(motionDir, "reduced-motion.test.tsx"));
    const animated = sources.filter((file) => ANIMATED.test(read(file)));
    expect(animated.length).toBeGreaterThan(0);
    const untested = animated
      .filter((file) => {
        const path = relative(motionDir, file).replace(/\.tsx?$/, "");
        const specifier = path.startsWith("..") ? path : `./${path}`;
        return !motionTest.includes(`from "${specifier}"`);
      })
      .map(rel);
    expect(untested).toEqual([]);
  });
});
