// Приложение покупателя (Expo SDK 58, E1.6): вход, «Рассрочки», договор,
// «Платежи», «Профиль» — только данные, оплат в приложении нет (D-097);
// галерея UI-кита — /dev/ui. Веб-версия — только демо (D-003).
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
  // Обе темы светлые (D-104): системные шторки, выбор даты и меню — тоже светлые.
  userInterfaceStyle: "light",
  ios: {
    bundleIdentifier: "app.rasrochka.client.dev",
    supportsTablet: false,
    // Команда Apple для подписи цели виджета (EAS подставит сама); нет — плагин предупредит.
    ...(process.env.APPLE_TEAM_ID ? { appleTeamId: process.env.APPLE_TEAM_ID } : {}),
    // Виджет «Ближайший платёж» (D-138): общее хранилище приложения и виджета.
    // Тот же App Group — в src/widget/ids.ts и цели targets/widget (сверяет тест).
    entitlements: {
      "com.apple.security.application-groups": ["group.app.rasrochka.client.dev"],
    },
    // Live Activity «Платёж сегодня» запускает само приложение (ActivityKit).
    infoPlist: { NSSupportsLiveActivities: true },
  },
  android: {
    package: "app.rasrochka.client.dev",
  },
  // Веб-сборка только для снимков галереи на сервере (D-003: Expo web — не продукт).
  web: {
    bundler: "metro",
    output: "single",
    lang: "ru",
  },
  // Экраны — в общем файле: без сети веб-версия не может догрузить экран и
  // падала в белый экран вместо «Нет сети» (проверка 09.11.2026).
  // expo-notifications — напоминания о платеже (E1.7, D-133).
  // @bacons/apple-targets — цель WidgetKit из targets/widget (D-138); нативная
  // часть приложения — локальный модуль modules/rasrochka-widget (автолинковка).
  plugins: [
    ["expo-router", { asyncRoutes: { web: false } }],
    "expo-notifications",
    "@bacons/apple-targets",
  ],
};

export default config;
