// Тексты: состояния экрана (загрузка, ошибка, нет сети), тема, ожидание.
import { common } from "./common";
import { network } from "./network";

export const states = {
  loading: common.loadingShort,
  error: {
    /** Слова сети — t.network (одно понятие — один ключ, цикл 13). */
    offline: network.offline,
    loadFailed: common.loadFailed,
  },
  /** Светлая и тёмная темы «Строгого» (14.11.2026). */
  theme: {
    light: "Светлая",
    dark: "Тёмная",
  },
  wait: {
    /** «1 ч 05 мин» */
    hoursMinutes: (hours: number, minutes: string) => `${hours} ч ${minutes} мин`,
  },
} as const;
