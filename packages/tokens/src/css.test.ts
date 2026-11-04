import { describe, expect, it } from "vitest";
import { colors } from "./colors";
import { buildTokensCss, toCssVariables } from "./css";

describe("toCssVariables", () => {
  it("каждый цвет темы — переменная --color-<kebab>", () => {
    const light = toCssVariables("light");
    expect(light).toContain("--color-canvas: #FFFFFF;");
    expect(light).toContain("--color-surface-pressed: #E2E2E7;");
    expect(light).toContain("--color-brand-soft-ink: #005C45;");
    expect(light).toContain("color-scheme: light;");
    const dark = toCssVariables("dark");
    expect(dark).toContain("--color-canvas: #000000;");
    expect(dark).toContain("--color-hairline: rgba(255,255,255,0.12);");
    expect(dark).toContain("color-scheme: dark;");
    expect(light.match(/--color-/g)).toHaveLength(Object.keys(colors.light).length);
  });
});

describe("buildTokensCss", () => {
  const css = buildTokensCss();

  it("светлая — в :root, тёмная — по системе и по data-theme", () => {
    expect(css).toMatch(/:root \{[^}]*--color-canvas: #FFFFFF;/);
    expect(css).toMatch(
      /@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \{[^}]*--color-canvas: #000000;/,
    );
    expect(css).toMatch(/:root\[data-theme="dark"\] \{[^}]*--color-canvas: #000000;/);
    expect(css).toMatch(/:root\[data-theme="light"\] \{[^}]*--color-canvas: #FFFFFF;/);
  });

  it("общие шкалы: отступы, радиусы, шрифт, движение, материал", () => {
    expect(css).toContain("--space-md: 14px;");
    expect(css).toContain("--radius-full: 9999px;");
    // Шрифт — в rem: растёт с размером шрифта в настройках браузера.
    expect(css).toContain("--font-size-display: 3rem;");
    expect(css).toContain("--line-height-display: 3rem;");
    expect(css).toContain("--font-weight-body-strong: 600;");
    expect(css).toContain("--letter-spacing-display: -0.03rem;");
    expect(css).toContain('--font-sans: "Inter"');
    expect(css).toContain("--ease: cubic-bezier(0.16, 1, 0.3, 1);");
    expect(css).toContain("--duration-rise: 420ms;");
    expect(css).toContain("--material-bg: linear-gradient(145deg, #0B5E48 0%, #04241B 100%);");
  });

  it("тень материала только в светлой теме, край — в тёмной", () => {
    expect(css).toContain("--material-depth: 0px 16px 40px -16px rgba(0,92,69,0.35);");
    expect(css).toContain("--material-depth: inset 0px 0px 0px 1px rgba(255,255,255,0.08);");
    expect(css).toContain("--sheet-depth: 0px -16px 40px -16px rgba(0,92,69,0.35);");
  });

  it("помечен как сгенерированный", () => {
    expect(css.startsWith("/* Сгенерировано")).toBe(true);
  });
});
