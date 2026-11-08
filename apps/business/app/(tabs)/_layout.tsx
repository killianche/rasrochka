// Вкладки приложения магазина (E0.7): «Сегодня», «Найти», «Касса», «Ещё» —
// кому какие, решает матрица прав (BUSINESS_TABS в packages/rules). Телефон —
// родные вкладки iOS и Android (NativeTabs); веб-версия демо — _layout.web.tsx.
import { BUSINESS_TABS, canOrg } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { BusinessGate, useMe } from "@/gate";

export default function TabsLayout() {
  return (
    <BusinessGate>
      <Tabs />
    </BusinessGate>
  );
}

function Tabs() {
  const me = useMe();
  const role = me.org?.role ?? null;
  return (
    <NativeTabs>
      {BUSINESS_TABS.filter((tab) => tab.action === null || canOrg(role, tab.action)).map((tab) => (
        <NativeTabs.Trigger key={tab.key} name={tab.key === "today" ? "index" : tab.key}>
          <NativeTabs.Trigger.Icon sf={tab.sf} md={tab.md} />
          <NativeTabs.Trigger.Label>{t.business.tabs[tab.key]}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
