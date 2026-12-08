// Тесты приложения магазина: контракты исходников (Node) и экраны —
// react-native-web в jsdom, как у приложения покупателя (apps/client) и UI-кита
// (packages/ui-native/vitest.config.ts). На сервере NODE_ENV=production задан
// глобально: без NODE_ENV: "test" React грузит производственную сборку без act().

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
    // У приложения и app-shell могут быть разные pnpm-экземпляры Expo Router.
    // В тестах экрана оба должны использовать один мок навигации.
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
