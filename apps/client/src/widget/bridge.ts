// Мост к нативному модулю виджета (D-138). Android и веб-демо: виджета iOS
// нет — моста нет, синхронизация ничего не делает. iOS — bridge.ios.ts.
export interface WidgetBridge {
  /** Снимок JSON в App Group и перерисовка виджетов; null — стереть. */
  write(json: string | null): void;
  /** Ключ идущей Live Activity «Платёж сегодня»; null — нет. */
  activityCurrent(): string | null;
  activityStart(key: string, contentJson: string): void;
  activityUpdate(contentJson: string): void;
  /** Закончить все Live Activity приложения сразу. */
  activityEnd(): void;
}

export const widgetBridge: WidgetBridge | null = null;
