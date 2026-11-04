// Веб-версия демо (D-003: Expo web — не продукт): родных вкладок в браузере
// нет, NativeTabs рисует плавающую полосу поверх заголовка. Здесь — нижние
// вкладки Expo Router с теми же названиями и иконками UI-кита.

import { t } from "@rasrochka/texts";
import { fontFamily, size } from "@rasrochka/tokens";
import { Icon, icons, useTheme } from "@rasrochka/ui-native";
import { Tabs } from "expo-router/tabs";
import { BuyerGate } from "@/gate";

const T = t.buyer.tabs;

export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <BuyerGate>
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
        <Tabs.Screen
          name="index"
          options={{
            title: T.installments,
            tabBarIcon: ({ color }) => <Icon icon={icons.CreditCard} color={String(color)} />,
          }}
        />
        <Tabs.Screen
          name="payments"
          options={{
            title: T.payments,
            tabBarIcon: ({ color }) => <Icon icon={icons.CalendarDays} color={String(color)} />,
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: T.profile,
            tabBarIcon: ({ color }) => <Icon icon={icons.UserRound} color={String(color)} />,
          }}
        />
      </Tabs>
    </BuyerGate>
  );
}
