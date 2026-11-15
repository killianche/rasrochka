// Цель WidgetKit приложения покупателя (D-138): виджет «Ближайший платёж» и
// Live Activity «Платёж сегодня». Цель в Xcode создаёт плагин
// @bacons/apple-targets при `expo prebuild`; Swift-файлы этой папки — её
// исходники. App Group берётся из app.config.ts (ios.entitlements), цвет
// фона — токен canvas темы «Небо» («Премиум», D-143): тот же, что в Generated.swift.
// Тёмной темы нет (D-104): тёмный режим телефона вид виджета не меняет.
/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: "widget",
  name: "widget",
  displayName: "Рассрочка",
  bundleIdentifier: ".widget",
  deploymentTarget: "17.0",
  frameworks: ["SwiftUI", "WidgetKit", "ActivityKit"],
  colors: {
    $widgetBackground: { color: "#F6F7F9", darkColor: "#F6F7F9" },
    $accent: { color: "#1570A8", darkColor: "#1570A8" },
  },
  entitlements: {
    "com.apple.security.application-groups":
      config.ios.entitlements["com.apple.security.application-groups"],
  },
});
