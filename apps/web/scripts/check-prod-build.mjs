// Рабочая сборка кабинета без входа по демо-ссылке (просьба владельца
// 04.11.2026): собирает кабинет без VITE_DEMO_LOGIN во временную папку и
// ищет следы страницы и адреса. Нашлось — ошибка `pnpm check`.
//   node apps/web/scripts/check-prod-build.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const WEB = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = mkdtempSync(join(tmpdir(), "rasrochka-web-prod-"));
const FORBIDDEN = ["/auth/demo-login", "DemoLoginPage", "/demo/$who"];

try {
  const env = { ...process.env, NODE_ENV: "production" };
  delete env.VITE_DEMO_LOGIN;
  execFileSync(
    "npx",
    [
      "vite",
      "build",
      "--configLoader",
      "runner",
      "--outDir",
      OUT,
      "--emptyOutDir",
      "--logLevel",
      "error",
    ],
    { cwd: WEB, env, stdio: ["ignore", "ignore", "inherit"] },
  );
  const hits = [];
  for (const file of readdirSync(join(OUT, "assets"))) {
    const text = readFileSync(join(OUT, "assets", file), "utf8");
    for (const needle of FORBIDDEN) if (text.includes(needle)) hits.push(`${file}: ${needle}`);
  }
  if (hits.length > 0) {
    console.error(
      `check-prod-build: в рабочей сборке есть вход по демо-ссылке:\n  ${hits.join("\n  ")}`,
    );
    process.exitCode = 1;
  } else {
    console.log("check-prod-build: в рабочей сборке входа по демо-ссылке нет");
  }
} finally {
  rmSync(OUT, { recursive: true, force: true });
}
