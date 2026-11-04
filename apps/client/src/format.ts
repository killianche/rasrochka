// Суммы и даты на экранах: копейки приходят числом из API, показ — ядро и
// каталог текстов (formatRub, formatDayMonth). Ничего не пересчитываем.
import { formatRub, rubAccessibilityLabel } from "@rasrochka/core";
import { formatDayMonth } from "@rasrochka/texts";

export const rub = (kop: number): string => formatRub(BigInt(kop));
export const rubSpoken = (kop: number): string => rubAccessibilityLabel(BigInt(kop));
export const day = (iso: string): string => formatDayMonth(iso);

/** Сегодня по Москве — дата перевода в «Сообщить об оплате» (как на сервере). */
export const mskToday = (): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Moscow" }).format(new Date());
