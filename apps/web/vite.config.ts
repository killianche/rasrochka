// Сборка веба (D-003): React + Tailwind 4, токены «Премиум» — CSS-переменными
// из @rasrochka/tokens. API в разработке и в preview — через прокси того же
// источника (/v1 → apps/api), поэтому браузеру не нужен CORS.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildTokensCss, buildWebThemesCss, size } from "@rasrochka/tokens";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** `listRow` → `list-row`. */
const kebab = (name: string) => name.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);

/**
 * tokens.css пакета токенов (тот же, что пишет его `build:css`) плюс размеры
 * элементов `--size-*` (поле 56, кнопка 48, строка 52…) — их tokens.css не отдаёт.
 * Размеры — в rem (56 px = 3.5rem при 16 px): при крупном шрифте в браузере поле
 * и кнопка растут вместе с текстом, а не обрезают его (разбор 2026-11-04, угол 2).
 * Плюс тёмная тема кабинета «Сейф» (D-144, `data-theme="seyf"`) — её знает только веб.
 */
export function webTokensCss(): string {
  const sizes = Object.entries(size).map(
    ([name, value]) => `  --size-${kebab(name)}: ${value / 16}rem;`,
  );
  return `${buildTokensCss()}\n${buildWebThemesCss()}\n:root {\n${sizes.join("\n")}\n}\n`;
}

/** Модуль `virtual:tokens.css`. */
function tokensCss(): Plugin {
  const id = "virtual:tokens.css";
  // Без «\0»: иначе CSS-плагин Vite не обрабатывает модуль как стиль.
  const resolved = "/@rasrochka/tokens.css";
  return {
    name: "rasrochka-tokens-css",
    resolveId(source) {
      return source === id ? resolved : undefined;
    },
    load(source) {
      return source === resolved ? webTokensCss() : undefined;
    },
  };
}

/**
 * Распознавание паспорта (D-136): воркер tesseract.js, ядро WebAssembly (только
 * LSTM: обычное, simd и relaxed-simd — воркер берёт подходящее браузеру) и
 * модель `rus` best_int — с нашего же сервера, `/ocr/<версия>/`, без CDN.
 * Сборка кладёт файлы в dist, разработка отдаёт их из node_modules.
 */
function ocrAssets(): Plugin {
  const require = createRequire(import.meta.url);
  const tesseract = dirname(require.resolve("tesseract.js/package.json"));
  const core = dirname(
    createRequire(join(tesseract, "package.json")).resolve("tesseract.js-core/package.json"),
  );
  const rus = dirname(require.resolve("@tesseract.js-data/rus/package.json"));
  const version = (dir: string) =>
    JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).version as string;
  // В адресе — версии всех трёх частей: файлы отдаются с вечным кэшем, и
  // обновлённое ядро или модель должны прийти по новому адресу.
  const base = `ocr/${version(tesseract)}-${version(core)}-${version(rus)}`;
  const files: Record<string, string> = {
    [`${base}/worker.min.js`]: join(tesseract, "dist/worker.min.js"),
    [`${base}/lang/rus.traineddata.gz`]: join(rus, "4.0.0_best_int/rus.traineddata.gz"),
  };
  for (const flavor of ["", "simd-", "relaxedsimd-"]) {
    const name = `tesseract-core-${flavor}lstm.wasm.js`;
    files[`${base}/core/${name}`] = join(core, name);
  }
  return {
    name: "rasrochka-ocr-assets",
    config: () => ({ define: { "import.meta.env.VITE_OCR_BASE": JSON.stringify(`/${base}`) } }),
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const file = files[(req.url ?? "").split("?")[0]?.slice(1) ?? ""];
        if (file === undefined) return next();
        res.setHeader(
          "Content-Type",
          file.endsWith(".js") ? "text/javascript" : "application/gzip",
        );
        res.end(readFileSync(file));
      });
    },
    generateBundle() {
      for (const [fileName, file] of Object.entries(files)) {
        this.emitFile({ type: "asset", fileName, source: readFileSync(file) });
      }
    },
  };
}

const apiTarget = process.env.API_PROXY_TARGET ?? "http://127.0.0.1:3200";
const proxy = { "/v1": { target: apiTarget, changeOrigin: false } };

export default defineConfig({
  plugins: [tokensCss(), ocrAssets(), react(), tailwindcss()],
  resolve: {
    alias: [
      { find: "@", replacement: fileURLToPath(new URL("./src", import.meta.url)) },
      // Готовая ESM-сборка tesseract.js (63 КБ, без зависимостей): исходник CJS
      // тянул бы regenerator-runtime и прочее в общий «vendor» (D-136).
      {
        find: /^tesseract\.js$/,
        replacement: createRequire(import.meta.url).resolve(
          "tesseract.js/dist/tesseract.esm.min.js",
        ),
      },
    ],
  },
  server: { host: "127.0.0.1", port: 5180, proxy },
  preview: { host: "127.0.0.1", port: 4180, proxy },
  build: {
    target: "es2023",
    // Шрифты — всегда файлами: CSP кабинета (font-src 'self') не пускает data:-шрифты,
    // а знак ₽ (1 КБ) Vite встроил бы в CSS.
    assetsInlineLimit: (file) => (file.endsWith(".woff2") ? false : undefined),
    rolldownOptions: {
      output: {
        // Библиотеки — отдельными файлами: кэшируются между выкладками кода.
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: "tanstack", test: /node_modules[\\/]@tanstack[\\/]/ },
            { name: "zod", test: /node_modules[\\/]zod[\\/]/ },
            // fflate (Excel/архив), uqr (QR) и tesseract.js (скан паспорта, D-136) нужны
            // одному окну — едут с ним, а не на старте.
            {
              name: "vendor",
              test: /^(?!.*[\\/](fflate|uqr|tesseract\.js)[\\/]).*node_modules[\\/]/,
            },
          ],
        },
      },
    },
  },
});
