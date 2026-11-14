import { describe, expect, it } from "vitest";
import { colors } from "./colors";
import { buildTokensCss, toCssVariables } from "./css";

describe("toCssVariables", () => {
  it("каждый цвет темы — переменная --color-<kebab>; светлая и тёмная схемы", () => {
    const light = toCssVariables("light");
    expect(light).toContain("--color-canvas: #FFFFFF;");
    expect(light).toContain("--color-surface-pressed: #ECEEF1;");
    expect(light).toContain("--color-brand-soft-ink: #0B4F80;");
    expect(light).toContain("--color-material-from: #2B3542;");
    expect(light).toContain("color-scheme: light;");
    const dark = toCssVariables("dark");
    expect(dark).toContain("--color-canvas: #0B0D10;");
    expect(dark).toContain("--color-material-from: #1C2129;");
    expect(dark).toContain("color-scheme: dark;");
    expect(light.match(/^--color-/gm)).toHaveLength(Object.keys(colors.light).length);
  });

  it("«Строгий»: тонкий контур карточек вместо теней, у кнопок контура нет", () => {
    for (const theme of ["light", "dark"] as const) {
      const css = toCssVariables(theme);
      expect(css).toContain("--edge-width: 1px;");
      expect(css).toContain("--control-edge-width: 0px;");
      expect(css).toContain("--shadow-card: 0 0 #0000;");
      expect(css).toContain("--shadow-button: 0 0 #0000;");
    }
  });

  it("плашка героя — ровный цвет без блика, ссылки на палитру темы", () => {
    const light = toCssVariables("light");
    expect(light).toContain("--material-ink: var(--color-material-ink);");
    expect(light).toContain("linear-gradient(145deg, #2B3542 0%, #2B3542 100%);");
    expect(light).toContain("--material-edge-width: 0px;");
    expect(toCssVariables("dark")).toContain("--material-edge-width: 1px;");
  });
});

describe("buildTokensCss", () => {
  const css = buildTokensCss();

  it("светлая — в :root, тёмная — по data-theme", () => {
    expect(css).toMatch(/:root \{[^}]*--color-canvas: #FFFFFF;/);
    expect(css).toMatch(/:root\[data-theme="dark"\] \{[^}]*--color-canvas: #0B0D10;/);
    expect(css).not.toContain("prefers-color-scheme");
  });

  it("общие шкалы: отступы, радиусы, шрифт, движение", () => {
    expect(css).toContain("--space-md: 14px;");
    expect(css).toContain("--radius-full: 9999px;");
    expect(css).toContain("--radius-control: 8px;");
    // Шрифт — в rem: растёт с размером шрифта в настройках браузера.
    expect(css).toContain("--font-size-display: 2.75rem;");
    expect(css).toContain("--line-height-display: 3rem;");
    expect(css).toContain("--font-weight-body-strong: 600;");
    expect(css).toContain("--text-transform-label: uppercase;");
    expect(css).toContain('--font-sans: "Inter"');
    expect(css).toContain("--ease: cubic-bezier(0.16, 1, 0.3, 1);");
    expect(css).toContain("--duration-rise: 420ms;");
  });

  it("плашка без тени, шторка — с лёгкой тенью вверх", () => {
    expect(css).toContain("--material-depth: 0px 0px 0px 0px rgba(0,0,0,0);");
    expect(css).toContain("--sheet-depth: 0px -12px 32px -16px rgba(15,20,25,0.18);");
  });

  it("помечен как сгенерированный", () => {
    expect(css.startsWith("/* Сгенерировано")).toBe(true);
  });
});
