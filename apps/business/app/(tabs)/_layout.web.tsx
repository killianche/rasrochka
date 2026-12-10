// Веб-версия демо (D-003: Expo web — не продукт): нижние вкладки Expo Router с
// теми же названиями, иконками и правами, что у родных (BUSINESS_TABS). Панель
// — силуэт системной плавающей (TabBar кита, редизайн 10.11.2026).
import { canOrg } from "@rasrochka/rules";
import { icons, TabBar } from "@rasrochka/ui-native";
import { Tabs } from "expo-router/tabs";
import { BusinessGate, useMe } from "@/gate";
import { storeTabs } from "@/workspace-tabs";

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
    storeTabs
      .filter((tab) => tab.action === null || canOrg(role, tab.action))
      .map((tab) => tab.key),
  );
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigateToTab }) => (
        <TabBar
          items={storeTabs
            .filter((tab) => allowed.has(tab.key))
            .map((tab) => {
              const index = state.routes.findIndex((r) => r.name === tab.route);
              const route = state.routes[index];
              return {
                key: tab.key,
                label: tab.title,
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
      {storeTabs.map((tab) => (
        <Tabs.Screen
          key={tab.key}
          name={tab.route}
          options={{
            title: tab.title,
            // Нет права — вкладки нет (маршрут остаётся, но в панели не виден).
            ...(allowed.has(tab.key) ? {} : { href: null }),
          }}
        />
      ))}
    </Tabs>
  );
}
