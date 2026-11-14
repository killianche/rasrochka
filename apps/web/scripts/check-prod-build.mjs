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
  // Скан паспорта (D-136): движок — только по нажатию. Куски, которые грузит
  // index.html (скрипт и modulepreload), tesseract не содержат; файлы движка
  // и модели — в сборке, со своего адреса.
  const html = readFileSync(join(OUT, "index.html"), "utf8");
  const initial = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map((m) => m[1]);
  if (initial.length === 0) hits.push("index.html: не нашлись начальные куски");
  for (const file of initial) {
    if (/tesseract/i.test(readFileSync(join(OUT, file), "utf8"))) {
      hits.push(`${file}: движок распознавания паспорта в начальной загрузке`);
    }
  }
  const ocr = readdirSync(join(OUT, "ocr"), { recursive: true }).map(String);
  for (const need of ["worker.min.js", "rus.traineddata.gz", "tesseract-core-simd-lstm.wasm.js"]) {
    if (!ocr.some((f) => f.endsWith(need))) hits.push(`ocr/: нет ${need}`);
  }
  if (hits.length > 0) {
    console.error(
      `check-prod-build: в рабочей сборке есть вход по демо-ссылке или движок скана в начальной загрузке:\n  ${hits.join("\n  ")}`,
    );
    process.exitCode = 1;
  } else {
    console.log(
      "check-prod-build: входа по демо-ссылке нет; движок скана паспорта — отдельно, файлы /ocr на месте",
    );
  }
} finally {
  rmSync(OUT, { recursive: true, force: true });
}
