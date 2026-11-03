// Пишет dist/tokens.css для веба (E0.8): pnpm --filter @rasrochka/tokens build:css

import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildTokensCss } from "../src/index";

const out = fileURLToPath(new URL("../dist/tokens.css", import.meta.url));
mkdirSync(fileURLToPath(new URL("../dist/", import.meta.url)), { recursive: true });
writeFileSync(out, buildTokensCss());
console.log(`tokens.css → ${out}`);
