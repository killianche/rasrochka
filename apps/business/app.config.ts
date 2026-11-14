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
  // Обе темы светлые (D-104): системные шторки, выбор даты и меню — тоже светлые.
  userInterfaceStyle: "light",
  ios: {
    bundleIdentifier: "app.rasrochka.business.dev",
    supportsTablet: false,
  },
  android: {
    package: "app.rasrochka.business.dev",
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
