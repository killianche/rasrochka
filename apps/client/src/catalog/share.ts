// «Поделиться» ссылкой на товар или магазин (E3.10, D-126): на телефоне —
// системное меню (Share), в вебе — navigator.share, если он есть, иначе ссылка
// копируется («Ссылка скопирована»). Отмена меню — не ошибка.
import * as Clipboard from "expo-clipboard";
import { Platform, Share } from "react-native";

export type ShareResult = "shared" | "copied" | "cancelled";

export async function shareLink(message: string, url: string): Promise<ShareResult> {
  if (Platform.OS !== "web") {
    // iOS кладёт url отдельно (превью), Android — только текст.
    const res = await Share.share(Platform.OS === "ios" ? { message, url } : { message });
    return res.action === Share.dismissedAction ? "cancelled" : "shared";
  }
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ text: message, url });
      return "shared";
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return "cancelled";
    }
  }
  await Clipboard.setStringAsync(url);
  return "copied";
}
