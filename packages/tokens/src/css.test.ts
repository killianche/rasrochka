import { describe, expect, it } from "vitest";
import { colors } from "./colors";
import { buildTokensCss, buildWebThemesCss, toCssVariables } from "./css";

describe("toCssVariables", () => {
  it("каждый цвет темы — переменная --color-<kebab>, обе темы светлые", () => {
    const nebo = toCssVariables("nebo");
    expect(nebo).toContain("--color-canvas: #F6F7F9;");
    expect(nebo).toContain("--color-surface-pressed: #E9E9EB;");
    expect(nebo).toContain("--color-brand-soft-ink: #0F5A88;");
    expect(nebo).toContain("--color-material-from: #125A8E;");
    expect(nebo).toContain("color-scheme: light;");
    const tetrad = toCssVariables("tetrad");
    expect(tetrad).toContain("--color-canvas: #FFFFFF;");
    expect(tetrad).toContain("--color-line: #2B3542;");
    expect(tetrad).toContain("color-scheme: light;");
    expect(nebo.match(/^--color-/gm)).toHaveLength(Object.keys(colors.nebo).length);
  });

  it("контур и сдвинутая тень — только в «Тетради»", () => {
    expect(toCssVariables("nebo")).toContain("--edge-width: 0px;");
    expect(toCssVariables("nebo")).toContain("--shadow-button: 0 0 #0000;");
    expect(toCssVariables("tetrad")).toContain("--edge-width: 1.5px;");
    expect(toCssVariables("tetrad")).toContain("--shadow-button: 3px 3px 0px 0px #2B3542;");
    expect(toCssVariables("tetrad")).toContain("--shadow-card: 3px 3px 0px 0px #CFE4F3;");
  });

  it("материал героя — ссылки на палитру темы", () => {
    const nebo = toCssVariables("nebo");
    expect(nebo).toContain("--material-ink: var(--color-material-ink);");
    expect(nebo).toContain(
      "--material-bg: radial-gradient(110% 80% at 100% 0%, rgba(110,200,248,0.2) 0%, transparent 60%), linear-gradient(145deg, #125A8E 0%, #0D3A5E 100%);",
    );
    expect(toCssVariables("tetrad")).toContain("--material-edge-width: 1.5px;");
  });
});

describe("buildTokensCss", () => {
  const css = buildTokensCss();

  it("«Небо» — в :root, «Тетрадь» — по data-theme, тёмной темы нет", () => {
    expect(css).toMatch(/:root \{[^}]*--color-canvas: #F6F7F9;/);
    expect(css).toMatch(/:root\[data-theme="tetrad"\] \{[^}]*--color-canvas: #FFFFFF;/);
    expect(css).not.toContain("prefers-color-scheme");
    expect(css).not.toContain("color-scheme: dark");
  });

  it("общие шкалы: отступы, радиусы, шрифт, движение", () => {
    expect(css).toContain("--space-md: 14px;");
    expect(css).toContain("--radius-full: 9999px;");
    // Шрифт — в rem: растёт с размером шрифта в настройках браузера.
    expect(css).toContain("--font-size-display: 3.5rem;");
    expect(css).toContain("--line-height-display: 3.5rem;");
    expect(css).toContain("--font-weight-body-strong: 600;");
    expect(css).toContain("--letter-spacing-display: -0.14rem;");
    expect(css).toContain('--font-sans: "Inter"');
    expect(css).toContain("--ease: cubic-bezier(0.16, 1, 0.3, 1);");
    expect(css).toContain("--duration-rise: 420ms;");
  });

  it("глубина материала и шторки по темам", () => {
    expect(css).toContain("--material-depth: 0px 24px 48px -24px rgba(18,90,142,0.55);");
    expect(css).toContain("--material-depth: 5px 5px 0px 0px #1570A8;");
    expect(css).toContain("--sheet-depth: 0px -16px 40px -16px rgba(15,90,136,0.3);");
  });

  it("помечен как сгенерированный", () => {
    expect(css.startsWith("/* Сгенерировано")).toBe(true);
  });
});

describe("buildWebThemesCss: «Сейф» только для веб-кабинета (D-144)", () => {
  const css = buildWebThemesCss();

  it("блок по data-theme=seyf, тёмная схема, те же имена переменных", () => {
    expect(css).toMatch(/^:root\[data-theme="seyf"\] \{/);
    expect(css).toContain("color-scheme: dark;");
    expect(css).toContain("--color-canvas: #0B0B0D;");
    expect(css).toContain("--color-brand: #DCBB82;");
    expect(css).toContain("--color-good: #93C9A5;");
    const names = (block: string) => block.match(/--[a-z0-9-]+(?=:)/g)?.sort();
    const dark = css.slice(0, css.indexOf(':root[data-theme="seyfDay"]'));
    expect(names(dark)).toEqual(names(toCssVariables("nebo")));
  });

  it("«Сейф · день» (D-147) — свой блок, светлая схема, те же имена переменных", () => {
    const from = css.indexOf(':root[data-theme="seyfDay"]');
    // После блока темы идёт блок тёмной просрочки (D-153) — его проверяет late.test.ts.
    const day = css.slice(from, css.indexOf(':root[data-theme="seyfDay"] .stack-card'));
    expect(day).toMatch(/^:root\[data-theme="seyfDay"\] \{/);
    expect(day).toContain("color-scheme: light;");
    expect(day).toContain("--color-canvas: #F4F4F2;");
    expect(day).toContain("--color-brand: #1C1C1A;");
    expect(day).toContain("--color-action: #1C1C1A;");
    const names = (block: string) => block.match(/--[a-z0-9-]+(?=:)/g)?.sort();
    expect(names(day)).toEqual(names(toCssVariables("nebo")));
  });

  it("общий tokens.css «Сейф» не несёт", () => {
    expect(buildTokensCss()).not.toContain("seyf");
  });
});
