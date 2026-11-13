// Веб-версия демо (D-003: Expo web — не продукт): нижние вкладки Expo Router с
// теми же названиями, иконками и правами, что у родных (BUSINESS_TABS). Панель
// — силуэт системной плавающей (TabBar кита, редизайн 10.11.2026).
import { BUSINESS_SCREENS, BUSINESS_TABS, canOrg } from "@rasrochka/rules";
import { screenTitle } from "@rasrochka/texts";
import { icons, TabBar } from "@rasrochka/ui-native";
import { Tabs } from "expo-router/tabs";
import { BusinessGate, useMe } from "@/gate";

export default function TabsLayout() {
  return (
    <BusinessGate>
      <WebTabs />
    </BusinessGate>
  );
}

function WebTabs() {
  const me = useMe();
  const role = me.org?.role ?? null;
  const allowed = new Set(
    BUSINESS_TABS.filter((tab) => tab.action === null || canOrg(role, tab.action)).map(
      (tab) => tab.key,
    ),
  );
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigateToTab }) => (
        <TabBar
          items={BUSINESS_TABS.filter((tab) => allowed.has(tab.key)).map((tab) => {
            const index = state.routes.findIndex((r) => r.name === tab.route);
            const route = state.routes[index];
            return {
              key: tab.key,
              label: screenTitle(BUSINESS_SCREENS[tab.key]),
              icon: icons.ICON_BY_NAME[tab.icon],
              focused: state.index === index,
              onPress: () => {
                if (route) navigateToTab(route.key);
              },
            };
          })}
        />
      )}
    >
      {BUSINESS_TABS.map((tab) => (
        <Tabs.Screen
          key={tab.key}
          name={tab.route}
          options={{
            title: screenTitle(BUSINESS_SCREENS[tab.key]),
            // Нет права — вкладки нет (маршрут остаётся, но в панели не виден).
            ...(allowed.has(tab.key) ? {} : { href: null }),
          }}
        />
      ))}
    </Tabs>
  );
}
