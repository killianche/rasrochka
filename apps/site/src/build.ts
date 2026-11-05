// Сборка сайта (1.21): страницы из packages/texts, стили из packages/tokens +
// site.css → dist/. Без фреймворка и без шрифтов: страница — HTML и CSS,
// скрипт — только на «Удалении аккаунта».
//   pnpm --filter @rasrochka/site build
//   SITE_DEMO=1 SITE_CLIENT_URL=… SITE_CABINET_URL=… — демо (noindex)
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildTokensCss } from "@rasrochka/tokens";
import { buildSync } from "esbuild";
import { buildPages, type SiteConfig } from "./render";

const HERE = dirname(fileURLToPath(import.meta.url));

export function siteCss(): string {
  // Комментарии и переводы строк — вон: страница легче.
  return `${buildTokensCss()}\n${readFileSync(join(HERE, "site.css"), "utf8")}`
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\n\s*/g, "\n")
    .trim();
}

export function buildSite(out: string, config: SiteConfig): string[] {
  rmSync(out, { recursive: true, force: true });
  const css = siteCss();
  const written: string[] = [];
  for (const page of buildPages(config, css)) {
    const dir = join(out, page.path);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "index.html"), page.html);
    written.push(join(page.path, "index.html"));
  }
  // Скрипт удаления: formatRub ядра и вызовы API — одним файлом для браузера.
  buildSync({
    entryPoints: [join(HERE, "delete.ts")],
    outfile: join(out, "delete.js"),
    bundle: true,
    format: "esm",
    minify: true,
    target: "es2020",
    platform: "browser",
    legalComments: "none",
  });
  writeFileSync(
    join(out, "robots.txt"),
    config.demo ? "User-agent: *\nDisallow: /\n" : "User-agent: *\nAllow: /\n",
  );
  return written;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = join(HERE, "..", "dist");
  const files = buildSite(out, {
    demo: process.env.SITE_DEMO === "1",
    clientUrl: process.env.SITE_CLIENT_URL ?? "/",
    cabinetUrl: process.env.SITE_CABINET_URL ?? "/",
  });
  console.log(`сайт: ${files.length} страниц → ${out}`);
}
