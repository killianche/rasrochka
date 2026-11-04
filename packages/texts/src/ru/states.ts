// Тексты: состояния экрана (загрузка, ошибка, нет сети), тема, ожидание.
import { common } from "./common";

export const states = {
  loading: common.loadingShort,
  error: {
    offline: "Нет связи",
    loadFailed: common.loadFailed,
  },
  offline: {
    /** «Нет связи — показаны данные на 14:32» */
    dataAt: (time: string) => `Нет связи — показаны данные на ${time}`,
    noData: "Нет связи. Проверьте интернет",
  },
  theme: {
    system: "Как в системе",
    light: "Светлая",
    dark: "Тёмная",
  },
  wait: {
    /** «1 ч 05 мин» */
    hoursMinutes: (hours: number, minutes: string) => `${hours} ч ${minutes} мин`,
  },
} as const;
