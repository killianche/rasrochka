// Каталог текстов (D-073). Один на язык; сейчас язык один — русский. Экран,
// маршрут API и приложение берут текст отсюда: t.common.retry,
// t.domain.role.viewer, t.api.products.notFound. Русский текст в коде вне
// каталога не пропустит проверка scripts/check-texts.mjs (pnpm check).
import { ru } from "./ru/index";

export { ru };

/** Форма каталога: второй язык обязан повторить все ключи и параметры. */
export type Catalog = typeof ru;

/** Тексты текущего языка. */
export const t: Catalog = ru;

export * from "./format";
export type { LegalDoc, LegalDocName, LegalSection } from "./ru/legal";
export type { ReminderInfo, ReminderLine } from "./ru/notifications";
export type { ChangePeriod } from "./ru/visual";
export { screenTitle } from "./screens";
