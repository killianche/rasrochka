// Цель WidgetKit приложения покупателя (D-138): виджет «Ближайший платёж» и
// Live Activity «Платёж сегодня». Цель в Xcode создаёт плагин
// @bacons/apple-targets при `expo prebuild`; Swift-файлы этой папки — её
// исходники. App Group берётся из app.config.ts (ios.entitlements), цвет
// фона — токен canvas («Строгий», D-127): тот же, что в Generated.swift.
/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: "widget",
  name: "widget",
  displayName: "Рассрочка",
  bundleIdentifier: ".widget",
  deploymentTarget: "17.0",
  frameworks: ["SwiftUI", "WidgetKit", "ActivityKit"],
  colors: {
    $widgetBackground: { color: "#FFFFFF", darkColor: "#0B0D10" },
    $accent: { color: "#0F66A3", darkColor: "#4AA8E8" },
  },
  entitlements: {
    "com.apple.security.application-groups":
      config.ios.entitlements["com.apple.security.application-groups"],
  },
});
