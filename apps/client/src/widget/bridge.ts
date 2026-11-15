// Мост к нативному модулю виджета (D-138). Android и веб-демо: виджета iOS
// нет — моста нет, синхронизация ничего не делает. iOS — bridge.ios.ts.
export interface WidgetBridge {
  /** Снимок JSON в App Group и перерисовка виджетов; null — стереть. */
  write(json: string | null): void;
  /**
   * Live Activity «Платёж сегодня» к плану одним вызовом (без гонки «конец»
   * и «старт»): активности с другим ключом заканчиваются; с этим ключом —
   * обновляется или запускается (смахнутая покупателем в тот же день — нет);
   * key = null — закончить все.
   */
  activitySync(key: string | null, contentJson: string | null): void;
}

export const widgetBridge: WidgetBridge | null = null;
