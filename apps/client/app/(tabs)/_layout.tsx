// Вкладки приложения покупателя (D-107): «Главная» (герой и платежи),
// «Рассрочки» (рассрочки и заявки), «Товары» (витрина), «Профиль».
// Телефон — родные вкладки iOS и Android (NativeTabs); веб-версия демо —
// _layout.web.tsx. Без входа и без подтверждения личности — BuyerGate.

import { APP_TAB_ICON } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { BuyerGate } from "@/gate";

const T = t.buyer.tabs;
const TABS = ["home", "installments", "catalog", "profile"] as const;

export default function TabsLayout() {
  return (
    <BuyerGate>
      <NativeTabs>
        {TABS.map((tab) => (
          <NativeTabs.Trigger key={tab} name={tab === "home" ? "index" : tab}>
            <NativeTabs.Trigger.Icon sf={APP_TAB_ICON[tab].sf} md={APP_TAB_ICON[tab].md} />
            <NativeTabs.Trigger.Label>{T[tab]}</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
    </BuyerGate>
  );
}
