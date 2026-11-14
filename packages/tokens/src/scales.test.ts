import { describe, expect, it } from "vitest";
import { colors } from "./colors";
import { fontFamily, material, motion, radius, size, space, typography } from "./index";

describe("типографика 09 §3", () => {
  it("размер, строка, вес и трекинг по таблице", () => {
    expect(typography).toEqual({
      display: { fontSize: 44, lineHeight: 48, fontWeight: "700", letterSpacing: -1.32 },
      stat: { fontSize: 24, lineHeight: 28, fontWeight: "600", letterSpacing: -0.48 },
      title: { fontSize: 24, lineHeight: 30, fontWeight: "700", letterSpacing: -0.48 },
      heading: { fontSize: 17, lineHeight: 22, fontWeight: "600", letterSpacing: -0.17 },
      bodyStrong: { fontSize: 16, lineHeight: 24, fontWeight: "600", letterSpacing: 0 },
      body: { fontSize: 16, lineHeight: 24, fontWeight: "400", letterSpacing: 0 },
      small: { fontSize: 14, lineHeight: 20, fontWeight: "400", letterSpacing: 0 },
      smallStrong: { fontSize: 14, lineHeight: 20, fontWeight: "600", letterSpacing: 0 },
      caption: { fontSize: 13, lineHeight: 18, fontWeight: "400", letterSpacing: 0 },
      label: {
        fontSize: 13,
        lineHeight: 16,
        fontWeight: "600",
        letterSpacing: 1.04,
        textTransform: "uppercase",
      },
    });
  });

  it("минимальный текст — 13", () => {
    for (const style of Object.values(typography))
      expect(style.fontSize).toBeGreaterThanOrEqual(13);
  });

  it("у каждого веса шкалы есть начертание Inter", () => {
    for (const style of Object.values(typography)) {
      expect(fontFamily[style.fontWeight]).toMatch(/^Inter_/);
    }
    expect(fontFamily).toEqual({
      "400": "Inter_400Regular",
      "500": "Inter_500Medium",
      "600": "Inter_600SemiBold",
      "700": "Inter_700Bold",
    });
  });
});

describe("форма 09 §4", () => {
  it("отступы", () => {
    expect(space).toEqual({ xxs: 4, xs: 6, sm: 8, md: 14, lg: 16, xl: 24, xxl: 32, xxxl: 48 });
  });
  it("радиусы", () => {
    expect(radius).toEqual({
      sm: 4,
      md: 8,
      lg: 10,
      xl: 16,
      hero: 12,
      control: 8,
      chip: 6,
      avatar: 8,
      full: 9999,
    });
  });
  it("размеры элементов: кнопка 48, поле 52, цель нажатия ≥ 44", () => {
    expect(size.button).toBe(48);
    expect(size.input).toBe(52);
    expect(size.touch).toBe(44);
    expect(size.quickAction).toBe(48);
    expect(size.photo).toBe(48);
    expect(size.photoLarge).toBe(64);
    expect(size.initials).toBe(56);
    expect(size.progress).toBe(4);
    expect(size.listRow).toBe(52);
    expect(size.icon).toBe(24);
    expect(size.quickActionMinWidth).toBe(72);
  });
});

describe("главная плашка 09 §2.3", () => {
  it("радиус 12, отступ 16", () => {
    expect(material.radius).toBe(radius.hero);
    expect(material.radius).toBe(12);
    expect(material.padding).toBe(space.lg);
  });
  it("«Строгий»: графит в светлой, тёмно-серая на тон светлее фона в тёмной, без градиента", () => {
    expect(colors.light.materialFrom).toBe("#2B3542");
    expect(colors.dark.materialFrom).toBe("#1C2129");
    for (const theme of ["light", "dark"] as const) {
      expect(colors[theme].materialFrom).toBe(colors[theme].materialTo);
    }
    expect(colors.dark.materialFrom).not.toBe(colors.dark.canvas);
    expect(material.edgeWidth).toEqual({ light: 0, dark: 1 });
  });
});

describe("движение 09 §6", () => {
  it("кривая и длительности", () => {
    expect(motion).toEqual({
      ease: [0.16, 1, 0.3, 1],
      rise: 420,
      riseOffset: 12,
      step: 60,
      count: 800,
      fill: 380,
      sheet: 420,
      scrim: 320,
      press: 120,
      pressScale: 0.97,
      settle: 1200,
      chartFill: 300,
      dotIn: 180,
      float: 4200,
      floatOffset: 6,
      rowStep: 40,
      ringDraw: 1000,
      pulse: 2000,
      swipe: 240,
    });
    // Парение (цикл 14): медленно и чуть-чуть — не отвлекает от суммы.
    expect(motion.float).toBeGreaterThanOrEqual(3000);
    expect(motion.floatOffset).toBeLessThanOrEqual(8);
    // Картинки (цикл 10): 150–300 мс.
    for (const ms of [motion.chartFill, motion.dotIn]) {
      expect(ms).toBeGreaterThanOrEqual(150);
      expect(ms).toBeLessThanOrEqual(300);
    }
  });
});
