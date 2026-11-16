// Тона статусов (09 §2.4–2.6, цикл 10): один набор цветов на статусы платежа,
// буквы клиента и картинки. Зелёный, жёлтый и красный у платежа и у буквы —
// одни и те же: «вовремя» = А, «с опозданием» = Б, «просрочен» = В.
// Знак (✓, !, буква) рисуется всегда — цвет не единственный носитель смысла.
import type { ColorToken } from "./colors";

export const TONES = ["good", "warning", "danger", "neutral", "pending", "stop", "down"] as const;
export type Tone = (typeof TONES)[number];

/** Знак (точка, буква, полоса), его подложка и текст на подложке. */
export const toneColors: Readonly<
  Record<Tone, { mark: ColorToken; soft: ColorToken; ink: ColorToken }>
> = {
  /**
   * Оплачен вовремя, буква А, оплаченная часть полосы. Свои токены `good*`: в светлых
   * темах они равны бренду, в «Сейфе» веба (D-144) — шалфей, а бренд там — латунь.
   */
  good: { mark: "good", soft: "goodSoft", ink: "goodInk" },
  /**
   * Оплачен с опозданием, частично, буква Б. Знак — свой токен `warning` (D-151): в «Сейфе · день»
   * светлее текста (янтарь, а не коричневый), в остальных темах равен `warningInk`.
   */
  warning: { mark: "warning", soft: "warningSoft", ink: "warningInk" },
  /** Просрочен, буква В. */
  danger: { mark: "danger", soft: "dangerSoft", ink: "dangerInk" },
  /** Впереди, отменён, прощён, буква Н (истории нет). */
  neutral: { mark: "mute", soft: "surface2", ink: "mute" },
  /** Сегодня, ждёт подтверждения: контур фирменного цвета. */
  pending: { mark: "brand", soft: "badge", ink: "badgeInk" },
  /** «Не оформлять» — перечёркнутый круг ⊘ цветом опасности (11.11.2026; был квадрат). */
  stop: { mark: "danger", soft: "dangerSoft", ink: "dangerInk" },
  /**
   * Первый взнос (D-103, голос владельца 12.11.2026 «у первого взноса должен быть
   * отдельный дизайн… везде»): свой сиреневый — в полосах, плитках и строках.
   */
  down: { mark: "down", soft: "downSoft", ink: "downInk" },
};
