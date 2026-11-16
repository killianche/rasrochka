import { describe, expect, it } from "vitest";
import { colors } from "./colors";
import { fontFamily, material, motion, radius, size, space, typography } from "./index";

describe("типографика 09 §3", () => {
  it("размер, строка, вес и трекинг по таблице", () => {
    expect(typography).toEqual({
      display: { fontSize: 56, lineHeight: 56, fontWeight: "700", letterSpacing: -2.24 },
      stat: { fontSize: 28, lineHeight: 32, fontWeight: "600", letterSpacing: -0.7 },
      title: { fontSize: 28, lineHeight: 34, fontWeight: "600", letterSpacing: -0.7 },
      heading: { fontSize: 19, lineHeight: 24, fontWeight: "600", letterSpacing: -0.23 },
      bodyStrong: { fontSize: 16, lineHeight: 24, fontWeight: "600", letterSpacing: 0.16 },
      body: { fontSize: 16, lineHeight: 24, fontWeight: "400", letterSpacing: 0.24 },
      small: { fontSize: 14, lineHeight: 20, fontWeight: "400", letterSpacing: 0 },
      smallStrong: { fontSize: 14, lineHeight: 20, fontWeight: "600", letterSpacing: 0 },
      caption: { fontSize: 13, lineHeight: 18, fontWeight: "400", letterSpacing: 0 },
      label: { fontSize: 14, lineHeight: 18, fontWeight: "500", letterSpacing: 0 },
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
    expect(radius).toEqual({ sm: 8, md: 12, lg: 20, xl: 28, hero: 28, full: 9999 });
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

describe("материальная карточка 09 §2.3", () => {
  it("градиент 145°, радиус 28, отступ 16, блик гаснет к 60 %", () => {
    expect(material.angle).toBe(145);
    expect(material.glowStop).toBe(0.6);
    expect(material.radius).toBe(radius.hero);
    expect(material.padding).toBe(space.lg);
  });
  it("«Небо»: белый текст на синем; «Тетрадь»: тёмный текст на светлой плашке с контуром", () => {
    expect(colors.nebo.materialInk).toBe("#FFFFFF");
    expect(colors.tetrad.materialInk).toBe("#10324D");
    expect(colors.tetrad.materialFrom).toBe(colors.tetrad.materialTo);
    expect(material.edgeWidth).toEqual({ nebo: 1, tetrad: 1.5, seyf: 1, seyfDay: 1 });
    expect(material.depth.tetrad).toBe("5px 5px 0px 0px #1570A8");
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
