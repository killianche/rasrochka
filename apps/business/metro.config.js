// Metro приложения магазина: настройки Expo по умолчанию и одна подмена —
// переключатель демо «Представить, что нет сети» (src/demo-offline.tsx) попадает
// в сборку только при EXPO_PUBLIC_DEMO=1 (сборка демо, deploy/demo/build.sh);
// иначе — пустой src/demo-offline.off.tsx. Проверка — scripts/check-prod-build.mjs.
const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const DEMO = process.env.EXPO_PUBLIC_DEMO === "1";
const OFF = path.join(__dirname, "src/demo-offline.off.tsx");

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (process.env.EXPO_PUBLIC_PREVIEW_ACCOUNTS === "1" && moduleName === "@/preview-entry") {
    return { type: "sourceFile", filePath: path.join(__dirname, "preview/account-entry.tsx") };
  }
  if (!DEMO && /(^@\/|\/)demo-offline$/.test(moduleName)) {
    return { type: "sourceFile", filePath: OFF };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
