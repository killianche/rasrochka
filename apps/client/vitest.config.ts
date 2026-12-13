// Тесты приложения покупателя: контракты исходников (Node) и экраны —
// react-native-web в jsdom, как UI-кит (packages/ui-native/vitest.config.ts).
// На сервере NODE_ENV=production задан глобально: без NODE_ENV: "test" React
// грузит производственную сборку без act() для Testing Library.

import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const require = createRequire(import.meta.url);
const expoDir = dirname(require.resolve("expo/package.json"));
const expoModulesCore = createRequire(`${expoDir}/package.json`).resolve("expo-modules-core");
const SRC = fileURLToPath(new URL("./src", import.meta.url));

export default defineConfig({
  define: {
    __DEV__: "true",
    "process.env.EXPO_OS": JSON.stringify("web"),
  },
  resolve: {
    // Приложение и app-shell должны использовать один мок навигации в тестах.
    dedupe: ["expo-router"],
    alias: [
      { find: /^@\/(.*)$/, replacement: `${SRC}/$1` },
      { find: /^react-native$/, replacement: "react-native-web" },
      { find: /^expo$/, replacement: expoModulesCore },
      {
        find: /^@react-native\/assets-registry\/registry(\.js)?$/,
        replacement: "react-native-web/asset-registry",
      },
    ],
    extensions: [
      ".web.tsx",
      ".web.ts",
      ".web.mjs",
      ".web.js",
      ".tsx",
      ".ts",
      ".mjs",
      ".js",
      ".json",
    ],
    mainFields: ["browser", "module", "jsnext:main", "jsnext", "main"],
  },
  test: {
    environment: "jsdom",
    env: { NODE_ENV: "test" },
    include: ["test/**/*.test.ts", "test/**/*.test.tsx"],
    setupFiles: ["./vitest.setup.ts"],
    server: { deps: { inline: [/react-native/, /expo/, /lucide-react-native/] } },
  },
});
