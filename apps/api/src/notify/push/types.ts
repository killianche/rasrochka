// Общие типы push (D-131): сообщение, итог доставки на одно устройство.

/** Канал уведомлений Android по умолчанию (создаёт приложение, expo-notifications). */
export const ANDROID_CHANNEL_ID = "default";

export interface PushMessage {
  title: string;
  body: string;
  /**
   * Данные приложения строками (FCM и RuStore принимают только строки): тип
   * уведомления, id заявки, куда открыть по касанию. Без персональных данных.
   */
  data: Record<string, string>;
  /** Число на иконке приложения; не передаём, если считать нечего. */
  badge?: number;
}

export interface DeliveryResult {
  deviceToken: string;
  status: number;
  reason: string | null;
  /** Токен больше не действителен — устройство удалило приложение или это чужой токен. */
  gone: boolean;
}
