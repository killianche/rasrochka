// Веб-версия демо (D-003: Expo web — не продукт): родных вкладок в браузере
// нет, NativeTabs рисует плавающую полосу поверх заголовка. Здесь — нижние
// вкладки Expo Router с тем же списком, что у родных (CLIENT_TABS — карта окон
// packages/rules/src/screens); панель — силуэт системной плавающей (TabBar
// кита, редизайн 10.11.2026).

import { CLIENT_SCREENS, CLIENT_TABS, MARKETPLACE_TABS } from "@rasrochka/rules";
import { screenTitle } from "@rasrochka/texts";
import { icons, TabBar } from "@rasrochka/ui-native";
import { Tabs } from "expo-router/tabs";
import { useMarketplaceOn } from "@/api/queries";
import { BuyerGate } from "@/gate";

const TABS = CLIENT_TABS.map((tab) => ({
  name: tab.route,
  title: screenTitle(CLIENT_SCREENS[tab.key]),
  icon: icons.ICON_BY_NAME[tab.icon],
}));

export default function TabsLayout() {
  // Витрина выключена в окружении (D-130) — вкладки «Товары» нет.
  const marketplace = useMarketplaceOn();
  const hidden = (name: string) =>
    !marketplace &&
    CLIENT_TABS.some(
      (t) => t.route === name && (MARKETPLACE_TABS as readonly string[]).includes(t.key),
    );
  return (
    <BuyerGate>
      <Tabs
        screenOptions={{ headerShown: false }}
        tabBar={({ state, navigateToTab }) => (
          <TabBar
            items={TABS.filter((tab) => !hidden(tab.name)).map((tab) => {
              const index = state.routes.findIndex((r) => r.name === tab.name);
              const route = state.routes[index];
              return {
                key: tab.name,
                label: tab.title,
                icon: tab.icon,
                focused: state.index === index,
                onPress: () => {
                  if (route) navigateToTab(route.key);
                },
              };
            })}
          />
        )}
      >
        {TABS.map((tab) => (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            options={{ title: tab.title, ...(hidden(tab.name) ? { href: null } : {}) }}
          />
        ))}
      </Tabs>
    </BuyerGate>
  );
}
