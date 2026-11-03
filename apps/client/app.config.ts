// Клиентское приложение (Expo SDK 58). Только каркас для галереи UI-кита /dev/ui;
// навигация, вход и вкладки — эпик E0.7.
//
// ВРЕМЕННО: название и знак бренда не выбраны (D-001) — «Рассрочка» и
// идентификатор `app.rasrochka.client.dev` заменить после решения владельца.

import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "Рассрочка",
  slug: "rasrochka-client",
  scheme: "rasrochka-client",
  version: "0.0.0",
  orientation: "portrait",
  // Обе темы обязательны (09 §1): система решает, ручной режим — в приложении.
  userInterfaceStyle: "automatic",
  ios: {
    bundleIdentifier: "app.rasrochka.client.dev",
    supportsTablet: false,
  },
  android: {
    package: "app.rasrochka.client.dev",
  },
  // Веб-сборка только для снимков галереи на сервере (D-003: Expo web — не продукт).
  web: {
    bundler: "metro",
    output: "single",
  },
  plugins: ["expo-router"],
};

export default config;
