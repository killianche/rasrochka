// Веб-версия демо (D-003: Expo web — не продукт): нижние вкладки Expo Router с
// теми же названиями, иконками и правами, что у родных (BUSINESS_TABS).
import { BUSINESS_TABS, canOrg } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { fontFamily, size } from "@rasrochka/tokens";
import { Icon, icons, useTheme } from "@rasrochka/ui-native";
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
  const { colors } = useTheme();
  const me = useMe();
  const role = me.org?.role ?? null;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.mute,
        tabBarStyle: {
          backgroundColor: colors.canvas,
          borderTopColor: colors.hairline,
          minHeight: size.listRow + size.touch / 2,
        },
        tabBarLabelStyle: { fontFamily: fontFamily["500"] },
      }}
    >
      {BUSINESS_TABS.map((tab) => {
        const allowed = tab.action === null || canOrg(role, tab.action);
        return (
          <Tabs.Screen
            key={tab.key}
            name={tab.key === "today" ? "index" : tab.key}
            options={{
              title: t.business.tabs[tab.key],
              // Нет права — вкладки нет (маршрут остаётся, но в панели не виден).
              ...(allowed ? {} : { href: null }),
              tabBarIcon: ({ color }) => (
                <Icon icon={icons.ICON_BY_NAME[tab.icon]} color={String(color)} />
              ),
            }}
          />
        );
      })}
    </Tabs>
  );
}
