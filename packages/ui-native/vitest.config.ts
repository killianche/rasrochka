// Тесты UI-кита: Vitest (единый раннер репозитория) + react-native-web в jsdom.
// `react-native` подменяется на `react-native-web`, веб-версии модулей Expo и
// SVG берутся по расширению `.web.*` — так же, как их собирает Metro для веба.

import { createRequire } from "node:module";
import { dirname } from "node:path";
import { defineConfig } from "vitest/config";

const require = createRequire(import.meta.url);
// Модулям Expo (expo-image, expo-linear-gradient) из пакета `expo` нужны только
// реэкспорты expo-modules-core. Сам `expo` тянет рантайм Metro (react-refresh,
// async-require), который в Vitest не нужен и падает.
const expoDir = dirname(require.resolve("expo/package.json"));
const expoModulesCore = createRequire(`${expoDir}/package.json`).resolve("expo-modules-core");

const WEB_EXTENSIONS = [
  ".web.tsx",
  ".web.ts",
  ".web.mjs",
  ".web.js",
  ".tsx",
  ".ts",
  ".mjs",
  ".js",
  ".json",
];

export default defineConfig({
  define: {
    __DEV__: "true",
    "process.env.EXPO_OS": JSON.stringify("web"),
  },
  resolve: {
    alias: [
      { find: /^react-native$/, replacement: "react-native-web" },
      { find: /^expo$/, replacement: expoModulesCore },
      // Так же делает Metro в Expo SDK 58: в RN 0.88 нет пакета assets-registry.
      {
        find: /^@react-native\/assets-registry\/registry(\.js)?$/,
        replacement: "react-native-web/asset-registry",
      },
    ],
    extensions: WEB_EXTENSIONS,
    // ESM-сборки (`module`) вместо CommonJS: require() в CJS идёт мимо алиаса.
    mainFields: ["browser", "module", "jsnext:main", "jsnext", "main"],
  },
  test: {
    environment: "jsdom",
    // На сервере NODE_ENV=production задан глобально: без этого React грузит
    // производственную сборку, в которой нет act() для Testing Library.
    env: { NODE_ENV: "test" },
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    setupFiles: ["./vitest.setup.ts"],
    server: {
      deps: {
        // Пакеты RN приходят исходниками с JSX и импортом `react-native`:
        // их надо пропустить через Vite, иначе Node не применит алиас.
        inline: [/react-native/, /expo/, /lucide-react-native/],
      },
    },
  },
});
