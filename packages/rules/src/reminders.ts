// «Напомнить со своего телефона» (E1.11, D-048; 03 1.29): продавец отправляет
// готовый текст сам — меню «Поделиться» на телефоне, «Скопировать», WhatsApp и
// SMS на компьютере. Платформа ничего не шлёт и не платит за каналы; в журнал
// договора пишется только факт «напомнили» (функция базы, 0032). Без давления:
// не больше perContractDay напоминаний по договору за бизнес-день.
//
//   «Пусть напоминает и наблюдатель»     → contracts.remind: EVERY (permissions.ts)
//   «Не больше одного в день»            → REMINDERS.perContractDay: 1

/** Как продавец отправил текст — contract_events.payload.channel. */
export const REMINDER_CHANNELS = ["share", "copy", "whatsapp", "sms"] as const;
export type ReminderChannel = (typeof REMINDER_CHANNELS)[number];

export const REMINDERS = {
  /** Напоминаний по одному договору за бизнес-день. */
  perContractDay: 3,
} as const;

/** Номер для ссылки WhatsApp: только цифры (+7 938… → 7938…). */
export function waPhone(phoneE164: string): string {
  return phoneE164.replace(/\D/g, "");
}

/** Чат WhatsApp с номером (без текста): кнопка рядом со «Позвонить». */
export function whatsappUrl(phoneE164: string): string {
  return `https://wa.me/${waPhone(phoneE164)}`;
}

/** Адрес магазина на карте (Яндекс Карты поиском по адресу, docs/07 §2). */
export function mapUrl(address: string): string {
  return `https://yandex.ru/maps/?text=${encodeURIComponent(address)}`;
}
