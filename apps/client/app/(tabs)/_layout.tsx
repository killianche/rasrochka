// Вкладки приложения покупателя (08 §1.1): «Рассрочки», «Платежи», «Профиль».
// Телефон — родные вкладки iOS и Android (NativeTabs); веб-версия демо —
// _layout.web.tsx. Без входа и без подтверждения личности — BuyerGate.

import { t } from "@rasrochka/texts";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { BuyerGate } from "@/gate";

const T = t.buyer.tabs;

export default function TabsLayout() {
  return (
    <BuyerGate>
      <NativeTabs>
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Icon sf="creditcard" md="credit_card" />
          <NativeTabs.Trigger.Label>{T.installments}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="payments">
          <NativeTabs.Trigger.Icon sf="calendar" md="calendar_month" />
          <NativeTabs.Trigger.Label>{T.payments}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="profile">
          <NativeTabs.Trigger.Icon sf="person.crop.circle" md="account_circle" />
          <NativeTabs.Trigger.Label>{T.profile}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    </BuyerGate>
  );
}
