// Корень приложения магазина: шрифт Inter (три начертания из 09 §3 и жирное 700 для главной цифры «Сегодня»), тема (как
// в системе или выбранная в «Ещё»), безопасная область, react-query, вход.
// Пока шрифт и сохранённый вход грузятся — пустой экран, без вспышки шрифта.

// Начертания по одному: корень @expo-google-fonts/inter тянет в сборку все 18 файлов.
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { BUSINESS_SCREENS, modalScreens } from "@rasrochka/rules";
import { linearColors, THEMES } from "@rasrochka/tokens";
import { type ThemeMode, ThemePalette, ThemeProvider, useTheme } from "@rasrochka/ui-native";
import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Appearance } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { syncClock } from "@/device";
import { accountPreviewEnabled } from "@/preview-settings";
import { PushOpen } from "@/push";
import { createQueryClient } from "@/queries";
import { app, prefs, setupApi } from "@/session";

setupApi();
const queryClient = createQueryClient();
const THEME_MODES: readonly ThemeMode[] = THEMES;

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<ThemeMode | null>(null);
  const [largeText, setLargeText] = useState(false);
  useEffect(() => {
    void Promise.all([
      accountPreviewEnabled ? Promise.resolve() : app.hydrate(),
      prefs
        .get("theme")
        .then((v) =>
          setMode(
            THEME_MODES.find((m) => m === v) ??
              (accountPreviewEnabled && Appearance.getColorScheme() === "dark" ? "tetrad" : "nebo"),
          ),
        ),
      prefs.get("largeText").then((v) => setLargeText(v === "1")),
      syncClock(),
    ]).finally(() => setReady(true));
  }, []);
  if ((!loaded && !error) || !ready || mode === null) return null;
  return (
    <SafeAreaProvider>
      <ThemeProvider initialMode={mode} initialLargeText={largeText}>
        <QueryClientProvider client={queryClient}>
          <AppStack />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function AppStack() {
  const { mode } = useTheme();
  if (!accountPreviewEnabled) return <ThemedStack />;
  return (
    <ThemePalette colors={mode === "tetrad" ? linearColors.dark : linearColors.light}>
      <ThemedStack />
    </ThemePalette>
  );
}

function ThemedStack() {
  const { colors, mode } = useTheme();
  return (
    <>
      <StatusBar style={accountPreviewEnabled && mode === "tetrad" ? "light" : "dark"} />
      {/* Касание push «Новая заявка» — экран заявки (D-131). */}
      <PushOpen />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}
      >
        {modalScreens(BUSINESS_SCREENS).map((name) => (
          <Stack.Screen key={name} name={name} options={{ presentation: "modal" }} />
        ))}
      </Stack>
    </>
  );
}
