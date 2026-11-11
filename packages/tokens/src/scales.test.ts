import { describe, expect, it } from "vitest";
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
  it("градиент 145°, текст белый, вторичный белый 90 %, радиус 28, отступ 16", () => {
    expect(material.gradient).toEqual({ from: "#185E92", to: "#0B2C48", angle: 145 });
    expect(material.ink).toBe("#FFFFFF");
    expect(material.inkSecondary).toBe("rgba(255,255,255,0.9)");
    expect(material.radius).toBe(radius.hero);
    expect(material.padding).toBe(space.lg);
  });
  it("блик: белый 12 % → 0 к 60 % из правого верхнего угла", () => {
    expect(material.glint).toEqual({ color: "#FFFFFF", opacity: 0.12, stop: 0.6 });
  });
  it("глубина: тень в светлой теме, край 1 px в тёмной", () => {
    expect(material.edge).toBe("rgba(255,255,255,0.08)");
    expect(material.depth.light).toBe("0px 22px 44px -20px rgba(15,90,136,0.4)");
    expect(material.depth.dark).toBe("inset 0px 0px 0px 1px rgba(255,255,255,0.08)");
    // Шторка снизу экрана: та же тень, но вверх.
    expect(material.sheetDepth.light).toBe("0px -16px 40px -16px rgba(15,90,136,0.3)");
    expect(material.sheetDepth.dark).toBe(material.depth.dark);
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
