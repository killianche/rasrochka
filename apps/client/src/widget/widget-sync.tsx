// Виджет iOS и Live Activity следуют за данными (D-138): изменились
// «Рассрочки» или «Показывать суммы» — новый снимок; вернулись в приложение —
// пересчёт дня (Live Activity «Платёж сегодня»); вышли (любой выход, в том
// числе истёкшая сессия) — снимок стёрт, Live Activity закончена.
import { businessToday } from "@rasrochka/rules";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";
import { contractsQuery, identityQuery, notificationPrefsQuery } from "@/api/queries";
import { useSignedIn } from "@/auth";
import { type WidgetBridge, widgetBridge } from "./bridge";
import { buildWidgetSnapshot } from "./snapshot";
import { createWidgetSyncer } from "./sync";

const EMPTY = {
  summary: { remainingKop: 0, overdueKop: 0, overdueDays: 0, next: null },
  contracts: [],
};

export function WidgetSync({ bridge = widgetBridge }: { bridge?: WidgetBridge | null }) {
  const signedIn = useSignedIn();
  const on = bridge !== null;
  const identity = useQuery({ ...identityQuery(), enabled: on && signedIn });
  // Данные покупателя — только после подтверждения личности (D-079); по номеру
  // никого нет — рассрочек нет.
  const verified = signedIn && identity.data?.verified === true;
  const nobody = signedIn && identity.data?.found === false;
  const contracts = useQuery({ ...contractsQuery(), enabled: on && verified });
  const prefs = useQuery({ ...notificationPrefsQuery(), enabled: on && verified });
  const [today, setToday] = useState(() => businessToday());
  const syncer = useMemo(() => (bridge ? createWidgetSyncer(bridge) : null), [bridge]);

  useEffect(() => {
    if (!on) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") setToday(businessToday());
    });
    return () => sub.remove();
  }, [on]);

  useEffect(() => {
    if (!syncer) return;
    if (!signedIn) {
      syncer.apply(null, today);
      return;
    }
    const data = nobody ? EMPTY : contracts.data;
    if (!data) return;
    syncer.apply(buildWidgetSnapshot({ data, prefs: prefs.data, today, now: new Date() }), today);
  }, [syncer, signedIn, nobody, contracts.data, prefs.data, today]);

  return null;
}
