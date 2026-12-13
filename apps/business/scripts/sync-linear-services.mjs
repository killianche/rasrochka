// Run from the project with the approved Linear reference files present.
import { readFileSync, writeFileSync } from "node:fs";

const ref = new URL("../../../docs/design-refs/linear/", import.meta.url);
const read = (file) => readFileSync(new URL(file, ref), "utf8");
const glyphs = read("today-view.js").split("const accentGlyphs={")[1].split("};")[0];
const css = read("merchant-workspace.css");
const assets = {};
for (const key of ["calculator", "create", "requests", "cash"]) {
  const svg = glyphs.match(new RegExp(`^[ ]*${key}:'([^']+)'`, "m"))?.[1];
  if (!svg || /<(?!(?:\/?g|rect|path|circle)\b)/.test(svg)) throw Error(key);
  const colors = {};
  for (const theme of ["light", "dark"]) {
    const selector = `${theme === "dark" ? "[data-theme=dark] " : ""}.layout-accent .hub-${key}{`;
    const line = css.split("\n").find((l) => l.startsWith(selector));
    if (!line) throw Error(selector);
    const props = Object.fromEntries(
      [...line.matchAll(/--(\w+):(#[a-f0-9]+)/gi)].map(([, k, v]) => [k, v]),
    );
    colors[theme] = { ...colors.light, ...props };
  }
  assets[key] = { svg, ...colors };
}
const out = new URL("../src/linear-services.json", import.meta.url);
const content = `${JSON.stringify(assets, null, 2)}\n`;
if (process.argv.includes("--check")) {
  if (readFileSync(out, "utf8") !== content)
    throw Error("Linear service icons differ from the approved source");
} else writeFileSync(out, content);
