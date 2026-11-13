// Куда кладётся карта: документ и страница для владельца (publish.sh → /karta/).
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
export const SITE_MAP_MD = `${ROOT}docs/site-map.md`;
export const SITE_MAP_HTML = `${ROOT}docs/prototype/karta/index.html`;
