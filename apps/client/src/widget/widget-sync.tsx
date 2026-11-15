// Виджет iOS и Live Activity следуют за данными (D-138): изменились
// «Рассрочки» или «Показывать суммы» — новый снимок; сменился бизнес-день
// (вернулись в приложение или оно открыто через полночь) — пересчёт Live
// Activity «Платёж сегодня»; вышли (любой выход, в том числе истёкшая сессия)
// или личность не подтверждена — снимок стёрт, Live Activity закончена.
import { businessToday } from "@rasrochka/rules";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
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

/** Как часто проверяем, не наступил ли новый бизнес-день, пока приложение открыто. */
const DAY_CHECK_MS = 60_000;

/** Данные запроса — только полученные после этого входа (не кеш прошлого человека). */
function fresh<T>(q: { data: T | undefined; dataUpdatedAt: number }, since: number): T | undefined {
  return q.data !== undefined && q.dataUpdatedAt >= since ? q.data : undefined;
}

export function WidgetSync({ bridge = widgetBridge }: { bridge?: WidgetBridge | null }) {
  const signedIn = useSignedIn();
  const on = bridge !== null;
  // Вход внутри этого запуска: кеш react-query мог остаться от прошлого
  // человека (истёкшая сессия без «Выйти») — берём только ответы после входа.
  // Сессия была уже при запуске — кеш её же (since = 0).
  const session = useRef({ signedIn, since: 0 });
  if (session.current.signedIn !== signedIn) {
    session.current = { signedIn, since: signedIn ? Date.now() : 0 };
  }
  const { since } = session.current;
  const identityQ = useQuery({ ...identityQuery(), enabled: on && signedIn });
  const identity = fresh(identityQ, since);
  // Данные покупателя — только после подтверждения личности (D-079); по номеру
  // никого нет — рассрочек нет.
  const verified = signedIn && identity?.verified === true;
  const nobody = signedIn && identity?.found === false;
  const unverified = signedIn && identity?.found === true && !identity.verified;
  const contractsQ = useQuery({ ...contractsQuery(), enabled: on && verified });
  const prefsQ = useQuery({ ...notificationPrefsQuery(), enabled: on && verified });
  const contracts = fresh(contractsQ, since);
  const prefs = fresh(prefsQ, since);
  const [today, setToday] = useState(() => businessToday());
  const syncer = useMemo(() => (bridge ? createWidgetSyncer(bridge) : null), [bridge]);

  useEffect(() => {
    if (!on) return;
    const check = () => setToday(businessToday());
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") check();
    });
    const timer = setInterval(check, DAY_CHECK_MS);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [on]);

  useEffect(() => {
    if (!syncer) return;
    if (!signedIn || unverified) {
      syncer.apply(null, today);
      return;
    }
    const data = nobody ? EMPTY : contracts;
    if (!data) return;
    syncer.apply(buildWidgetSnapshot({ data, prefs, today, now: new Date() }), today);
  }, [syncer, signedIn, unverified, nobody, contracts, prefs, today]);

  return null;
}
