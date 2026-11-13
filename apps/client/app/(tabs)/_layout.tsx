// Вкладки приложения покупателя (D-107): «Главная» (герой и платежи),
// «Рассрочки» (рассрочки и заявки), «Товары» (витрина), «Профиль». Порядок,
// названия и иконки — карта окон (CLIENT_TABS, packages/rules/src/screens).
// Телефон — родные вкладки iOS и Android (NativeTabs); веб-версия демо —
// _layout.web.tsx. Без входа и без подтверждения личности — BuyerGate.

import { CLIENT_SCREENS, CLIENT_TABS } from "@rasrochka/rules";
import { screenTitle } from "@rasrochka/texts";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { BuyerGate } from "@/gate";

export default function TabsLayout() {
  return (
    <BuyerGate>
      <NativeTabs>
        {CLIENT_TABS.map((tab) => (
          <NativeTabs.Trigger key={tab.key} name={tab.route}>
            <NativeTabs.Trigger.Icon sf={tab.sf} md={tab.md} />
            <NativeTabs.Trigger.Label>
              {screenTitle(CLIENT_SCREENS[tab.key])}
            </NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
    </BuyerGate>
  );
}
