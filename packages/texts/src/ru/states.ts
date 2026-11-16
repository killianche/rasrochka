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
  /**
   * Темы на выбор: две светлые (D-104), тёмная «Сейф» веб-кабинета (D-144) и её
   * светлая пара «Сейф · день» (D-147) — в переключателе коротко «День».
   */
  theme: {
    seyf: "Сейф",
    seyfDay: "День",
    nebo: "Небо",
    tetrad: "Тетрадь",
  },
  wait: {
    /** «1 ч 05 мин» */
    hoursMinutes: (hours: number, minutes: string) => `${hours} ч ${minutes} мин`,
  },
} as const;
