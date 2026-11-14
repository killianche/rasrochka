// Push в приложении магазина (D-131): после входа — разрешение и токен
// телефона (APNs на iOS, FCM на Android) в POST /v1/me/devices; касание push
// «Новая заявка» открывает заявку (/request/:id, ?org — магазин заявки).
// В вебе push нет — push.web.ts.
import { registerDevice } from "@rasrochka/api-client";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";
import { pushHref } from "./push-href";

export { pushHref };

// Пришёл, пока приложение открыто, — показать сверху, как обычно.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let registeredFor: string | null = null;

/** Вышли из приложения — при следующем входе токен уйдёт заново (к новой сессии). */
export function forgetPush(): void {
  registeredFor = null;
}

/** Токен этого телефона — на сервер, один раз за запуск на человека. Отказ — молча. */
export async function registerPush(userId: string): Promise<void> {
  if (registeredFor === userId) return;
  registeredFor = userId;
  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "default",
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    const current = await Notifications.getPermissionsAsync();
    const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
    if (!granted) return;
    const token = await Notifications.getDevicePushTokenAsync();
    const ios = token.type === "ios";
    await registerDevice({
      body: {
        provider: ios ? "apns" : "fcm",
        token: String(token.data),
        app: "business",
        platform: ios ? "ios" : "android",
        appVersion: Constants.expoConfig?.version ?? undefined,
        osVersion: String(Platform.Version),
      },
      throwOnError: false,
    });
  } catch {
    // Нет сборки с push (Expo Go, симулятор) или сети — попробуем при следующем запуске.
    registeredFor = null;
  }
}

/** Уже открытые касания: корень пересоздали — старую заявку снова не открываем. */
const opened = new Set<string>();

/** Касание push (и запуск приложения касанием) — открыть заявку. */
export function PushOpen() {
  const router = useRouter();
  useEffect(() => {
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const key = response.notification.request.identifier;
      if (opened.has(key)) return;
      opened.add(key);
      const href = pushHref(response.notification.request.content.data);
      if (href) router.push(href as never);
    };
    void Notifications.getLastNotificationResponseAsync().then(open);
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [router]);
  return null;
}
