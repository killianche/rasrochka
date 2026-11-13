// Веб-версия демо (D-003: Expo web — не продукт): родных вкладок в браузере
// нет, NativeTabs рисует плавающую полосу поверх заголовка. Здесь — нижние
// вкладки Expo Router с тем же списком, что у родных (CLIENT_TABS — карта окон
// packages/rules/src/screens); панель — силуэт системной плавающей (TabBar
// кита, редизайн 10.11.2026).

import { CLIENT_SCREENS, CLIENT_TABS } from "@rasrochka/rules";
import { screenTitle } from "@rasrochka/texts";
import { icons, TabBar } from "@rasrochka/ui-native";
import { Tabs } from "expo-router/tabs";
import { BuyerGate } from "@/gate";

const TABS = CLIENT_TABS.map((tab) => ({
  name: tab.route,
  title: screenTitle(CLIENT_SCREENS[tab.key]),
  icon: icons.ICON_BY_NAME[tab.icon],
}));

export default function TabsLayout() {
  return (
    <BuyerGate>
      <Tabs
        screenOptions={{ headerShown: false }}
        tabBar={({ state, navigateToTab }) => (
          <TabBar
            items={TABS.map((tab) => {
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
          <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title }} />
        ))}
      </Tabs>
    </BuyerGate>
  );
}
