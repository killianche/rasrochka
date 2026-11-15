// Имена, общие для приложения, плагина и Swift-цели виджета (D-138). В
// Swift они попадают через Generated.swift (widget:swift), в app.config.ts и
// targets/widget/expo-target.config.js — те же строки; совпадение проверяет
// test/widget.test.ts. ВРЕМЕННО: App Group повторяет временный bundle id (D-001).
export const WIDGET = {
  /** Схема ссылок приложения (app.config.ts `scheme`). */
  scheme: "rasrochka-client",
  /** App Group: общее хранилище приложения и виджета. */
  appGroup: "group.app.rasrochka.client.dev",
  /** Ключ снимка в UserDefaults группы; версия — в имени. */
  storageKey: "nextPayment.v1",
  /** Вид виджета (WidgetKit `kind`). */
  kind: "PaymentWidget",
  /**
   * Снимок старше стольких часов при просрочке или прошедшем сроке — без
   * суммы и «Обновите в приложении»: долг могли погасить в магазине.
   */
  staleAfterHours: 72,
} as const;
