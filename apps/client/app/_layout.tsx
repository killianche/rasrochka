// Корень приложения покупателя: шрифт Inter (09 §3; 700 — главная сумма `display`), тема (как в системе или
// выбранная в «Профиле»), безопасная область, react-query и вход. Пока шрифт
// и сохранённый вход грузятся — пустой экран, без вспышки системного шрифта.

import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { THEMES } from "@rasrochka/tokens";
import { type ThemeMode, ThemeProvider, useTheme } from "@rasrochka/ui-native";
import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { prefs } from "@/api/persist";
import { contractsQuery, createQueryClient, identityQuery } from "@/api/queries";
import { setupApi, store } from "@/api/session";
import { PushOpen } from "@/push";
import { WidgetSync } from "@/widget/widget-sync";

setupApi();
const queryClient = createQueryClient();
const THEME_MODES: readonly ThemeMode[] = THEMES;

/**
 * Телефон: Inter из сборки (TTF), экран ждёт шрифт — без вспышки системного.
 * Веб-версия демо: woff2 из public/fonts с font-display: swap — экран сразу.
 */
const FONTS: Record<string, number> =
  Platform.OS === "web"
    ? {}
    : { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold };

export default function RootLayout() {
  const [loaded, error] = useFonts(FONTS);
  const [ready, setReady] = useState(store.isHydrated());
  const [mode, setMode] = useState<ThemeMode | null>(null);
  // Крупный шрифт: на телефоне — системный Dynamic Type (fontScale). В веб-
  // версии демо его нет (fontScale = 1) — режим кита включается сохранённой
  // настройкой largeText (снимки на 200 %, shots-e1-6.mjs).
  const [largeText, setLargeText] = useState(false);
  useEffect(() => {
    void Promise.all([
      // «Кто я» и «Рассрочки» — сразу и параллельно, а не по очереди после
      // проверки входа (замер на слабом телефоне, как «Сегодня» кабинета).
      store.hydrate().then(() => {
        if (!store.hasSession()) return;
        void queryClient.prefetchQuery(identityQuery());
        void queryClient.prefetchQuery(contractsQuery());
      }),
      prefs.get("theme").then((v) => setMode(THEME_MODES.find((m) => m === v) ?? "light")),
      prefs.get("largeText").then((v) => setLargeText(v === "1")),
    ]).finally(() => setReady(true));
  }, []);
  if ((!loaded && !error) || !ready || mode === null) return null;
  return (
    <SafeAreaProvider>
      <ThemeProvider initialMode={mode} initialLargeText={largeText}>
        <QueryClientProvider client={queryClient}>
          <ThemedStack />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function ThemedStack() {
  const { colors, scheme } = useTheme();
  return (
    <>
      {/* Тёмная тема — светлые значки строки состояния. */}
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      {/* Касание напоминания о платеже — договор (E1.7). */}
      <PushOpen />
      {/* Виджет iOS и Live Activity «Платёж сегодня» (D-138); Android и веб — ничего. */}
      <WidgetSync />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}
      />
    </>
  );
}
