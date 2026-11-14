// «Приложение открыто» (E1.7, D-133): запуск и возврат в приложение отмечают
// напоминания о платеже прочитанными — SMS по ним уже не нужна (каскад 06 §1).
import { markNotificationsOpened } from "@rasrochka/api-client";
import { useEffect } from "react";
import { AppState } from "react-native";

export function useAppOpened(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const mark = () => void markNotificationsOpened({ throwOnError: false }).catch(() => {});
    mark();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") mark();
    });
    return () => sub.remove();
  }, [enabled]);
}
