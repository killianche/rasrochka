// Бизнес-приложение для магазинов (Expo SDK 58).

import type { ExpoConfig } from "expo/config";

// Expo resolves the explicit TypeScript filename when it evaluates the config in Node.
const { isAccountPreview }: typeof import("./src/preview-settings") = require("./src/preview-settings.ts");

const apiUrl = process.env.EXPO_PUBLIC_API_URL;
const githubRelease = process.env.RASROCHKA_GITHUB_RELEASE === "1";
const release = process.env.EAS_BUILD === "true" || githubRelease;
if (githubRelease && !isAccountPreview(process.env.EXPO_PUBLIC_PREVIEW_ACCOUNTS, apiUrl)) {
  throw new Error("Для учебной сборки нужен действующий кабинет Linear и включённый выбор аккаунта.");
}

if (release && !apiUrl?.startsWith("https://")) {
  throw new Error("Укажите HTTPS-адрес API в EXPO_PUBLIC_API_URL для сборки магазина.");
}

const config: ExpoConfig = {
  name: "Рассрочка Way",
  slug: "rasrochka-business",
  scheme: "rasrochka-business",
  version: "0.1.0",
  icon: "./assets/one-icon.png",
  orientation: "portrait",
  // Экраны Linear выбирают светлую или тёмную палитру по настройке устройства.
  userInterfaceStyle: "automatic",
  ios: {
    bundleIdentifier: process.env.IOS_BUNDLE_IDENTIFIER || "app.rasrochka.business.dev",
    ...(process.env.IOS_BUILD_NUMBER ? { buildNumber: process.env.IOS_BUILD_NUMBER } : {}),
    ...(githubRelease ? { entitlements: { "aps-environment": "production" } } : {}),
    supportsTablet: false,
  },
  android: {
    package: process.env.ANDROID_PACKAGE || "app.rasrochka.business.dev",
    adaptiveIcon: {
      foregroundImage: "./assets/one-adaptive-foreground.png",
      backgroundImage: "./assets/one-adaptive-background.png",
      monochromeImage: "./assets/one-adaptive-foreground.png",
      backgroundColor: "#1570A8",
    },
    ...(process.env.ANDROID_VERSION_CODE
      ? { versionCode: Number(process.env.ANDROID_VERSION_CODE) }
      : {}),
    // Push на Android (FCM, D-131): файл проекта Firebase приложения магазина —
    // путь в окружении сборки; без него сборка идёт, но токена push не будет.
    ...(process.env.GOOGLE_SERVICES_JSON
      ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON }
      : {}),
  },
  // Веб-сборка только для снимков галереи на сервере (D-003: Expo web — не продукт).
  web: {
    bundler: "metro",
    output: "single",
  },
  // Экраны — в общем файле, без догрузки по требованию: без сети веб-версия не
  // может догрузить экран («Принять», «Касса») и падала в белый экран (проверка 09.11.2026).
  // Push «Новая заявка» (D-131): разрешение, токен APNs/FCM, касание → экран заявки.
  plugins: [["expo-router", { asyncRoutes: { web: false } }], "expo-notifications"],
};

export default config;
