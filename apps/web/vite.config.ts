// Сборка веба (D-003): React + Tailwind 4, токены «Премиум» — CSS-переменными
// из @rasrochka/tokens. API в разработке и в preview — через прокси того же
// источника (/v1 → apps/api), поэтому браузеру не нужен CORS.
import { fileURLToPath } from "node:url";
import { buildTokensCss, size } from "@rasrochka/tokens";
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
 */
export function webTokensCss(): string {
  const sizes = Object.entries(size).map(
    ([name, value]) => `  --size-${kebab(name)}: ${value / 16}rem;`,
  );
  return `${buildTokensCss()}\n:root {\n${sizes.join("\n")}\n}\n`;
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

const apiTarget = process.env.API_PROXY_TARGET ?? "http://127.0.0.1:3200";
const proxy = { "/v1": { target: apiTarget, changeOrigin: false } };

export default defineConfig({
  plugins: [tokensCss(), react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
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
            // fflate (Excel/архив) и uqr (QR) нужны одному экрану — едут с ним, а не на старте.
            { name: "vendor", test: /^(?!.*[\\/](fflate|uqr)[\\/]).*node_modules[\\/]/ },
          ],
        },
      },
    },
  },
});
