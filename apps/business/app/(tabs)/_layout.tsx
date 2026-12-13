// Нативные вкладки магазина. Доступ к кассе — из обзора и «Ещё».
import { canOrg } from "@rasrochka/rules";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { BusinessGate, useMe } from "@/gate";
import { storeTabs } from "@/workspace-tabs";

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
      {storeTabs
        .filter((tab) => tab.action === null || canOrg(role, tab.action))
        .map((tab) => (
          <NativeTabs.Trigger key={tab.key} name={tab.route}>
            <NativeTabs.Trigger.Icon sf={tab.sf} md={tab.md} />
            <NativeTabs.Trigger.Label>{tab.title}</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
        ))}
    </NativeTabs>
  );
}
