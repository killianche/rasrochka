// Веб-версия демо (D-003: Expo web — не продукт): родных вкладок в браузере
// нет, NativeTabs рисует плавающую полосу поверх заголовка. Здесь — нижние
// вкладки Expo Router с теми же названиями и иконками UI-кита; панель — силуэт
// системной плавающей (TabBar кита, редизайн 10.11.2026).

import { t } from "@rasrochka/texts";
import { icons, type LucideIcon, TabBar } from "@rasrochka/ui-native";
import { Tabs } from "expo-router/tabs";
import { BuyerGate } from "@/gate";

const T = t.buyer.tabs;

const TABS: readonly { name: string; title: string; icon: LucideIcon }[] = [
  { name: "index", title: T.installments, icon: icons.CreditCard },
  { name: "catalog", title: T.catalog, icon: icons.ShoppingBag },
  { name: "payments", title: T.payments, icon: icons.CalendarDays },
  { name: "profile", title: T.profile, icon: icons.UserRound },
];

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
