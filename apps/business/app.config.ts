// Бизнес-приложение для магазинов (Expo SDK 58). Только каркас для галереи UI-кита /dev/ui;
// навигация, вход и вкладки — эпик E0.7.
//
// ВРЕМЕННО: название и знак бренда не выбраны (D-001) — «Рассрочка Бизнес» и
// идентификатор `app.rasrochka.business.dev` заменить после решения владельца.

import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "Рассрочка Бизнес",
  slug: "rasrochka-business",
  scheme: "rasrochka-business",
  version: "0.0.0",
  orientation: "portrait",
  // Обе темы обязательны (09 §1): система решает, ручной режим — в приложении.
  userInterfaceStyle: "automatic",
  ios: {
    bundleIdentifier: "app.rasrochka.business.dev",
    supportsTablet: false,
  },
  android: {
    package: "app.rasrochka.business.dev",
  },
  // Веб-сборка только для снимков галереи на сервере (D-003: Expo web — не продукт).
  web: {
    bundler: "metro",
    output: "single",
  },
  plugins: ["expo-router"],
};

export default config;
