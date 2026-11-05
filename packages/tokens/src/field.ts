// Поле формы (09 §4.1, цикл 10): один вид на веб (кабинет, админка, сайт, демо)
// и приложения. Высота — `size.input`; цвета — ссылки на токены палитры, чтобы
// «поменять рамку поля везде» было правкой одной строки здесь.
import type { ColorToken } from "./colors";
import { radius, size, space, typography } from "./scales";

export const field = {
  /** Поле, выбор, дата, кнопки счётчика. */
  height: size.input,
  /** Многострочное поле — от трёх строк. */
  textareaMinHeight: 112,
  radius: radius.md,
  /** Край в покое и в фокусе / при ошибке. */
  edge: size.hairline,
  edgeActive: size.selectedEdge,
  /** Отступ текста от края. */
  paddingX: space.lg,
  /** Подпись → поле → подсказка. */
  labelGap: space.sm,
  /** Между полями формы. */
  gap: space.xl,
  /** Не меньше 16: иначе iOS Safari увеличивает страницу при фокусе. */
  fontSize: typography.body.fontSize,
  /** Значок справа (стрелка выбора, календарь). */
  icon: size.iconMedium,
  /** Счётчик не шире; на телефоне — во всю колонку, если она уже. */
  stepperMaxWidth: 240,
} as const;

/** Цвета поля по состояниям — имена токенов палитры (колонка «Где» в 09 §2.2). */
export const fieldColors = {
  fill: "canvas",
  ink: "ink",
  placeholder: "mute",
  edge: "fieldEdge",
  focus: "brand",
  error: "danger",
  errorInk: "dangerInk",
  /** Выключено и «только чтение»: заливка surface, текст mute. */
  disabledFill: "surface",
  disabledInk: "mute",
  /** Кнопки счётчика. */
  stepperFill: "surface",
  stepperFillPressed: "surfacePressed",
} as const satisfies Record<string, ColorToken>;

export type FieldColor = keyof typeof fieldColors;
