// Вкладки приложения магазина (E0.7): «Сегодня», «Найти», «Касса», «Ещё» —
// порядок и кому какие — карта окон (BUSINESS_TABS, packages/rules/src/screens). Телефон —
// родные вкладки iOS и Android (NativeTabs); веб-версия демо — _layout.web.tsx.
import { BUSINESS_SCREENS, BUSINESS_TABS, canOrg } from "@rasrochka/rules";
import { screenTitle } from "@rasrochka/texts";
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
        <NativeTabs.Trigger key={tab.key} name={tab.route}>
          <NativeTabs.Trigger.Icon sf={tab.sf} md={tab.md} />
          <NativeTabs.Trigger.Label>
            {screenTitle(BUSINESS_SCREENS[tab.key])}
          </NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
