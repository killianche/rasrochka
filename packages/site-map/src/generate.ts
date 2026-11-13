// Пересобрать карту окон после правки реестра (packages/rules/src/screens):
//   pnpm --filter @rasrochka/site-map generate
// Тест site-map.test.ts (pnpm check) падает, если карта отстала от реестра.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { SITE_MAP_HTML, SITE_MAP_MD } from "./files";
import { renderHtml, renderMarkdown } from "./render";

for (const [file, text] of [
  [SITE_MAP_MD, renderMarkdown()],
  [SITE_MAP_HTML, renderHtml()],
] as const) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  console.log(`site-map: ${file}`);
}
